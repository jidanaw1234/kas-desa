import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { openDatabase } from "../src/server/database.mjs";
import { checkout, notify } from "../src/server/midtrans.mjs";
import { requestPayment, transition, state } from "../src/server/finance.mjs";

test("Snap reserves once, excludes cash and settles once from verified provider status", async t => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  db.exec(`INSERT INTO users(id,username,name,role,password_hash) VALUES
    (1,'w','Warga','Warga','unused'),(2,'b','Bendahara','Bendahara','unused');
    INSERT INTO entries(id,name,date,category_id,amount,status,method,user_id,created_by,request_id,request_payload)
    VALUES (1,'Warga','2027-01-01',1,50000,'Belum bayar','-',1,2,'test','{}')`);
  const resident = {id:1,role:"Warga"}, treasurer = {id:2,role:"Bendahara"};
  const config = {mode:"sandbox",key:"test-key"};
  const url = "https://app.sandbox.midtrans.com/snap/v4/redirection/test";
  let calls = 0, order;
  const create = async (_, options) => {
    calls++;
    const details = JSON.parse(options.body).transaction_details;
    assert.equal(details.gross_amount, 50000);
    order = details.order_id;
    return Response.json({redirect_url:url}, {status:201});
  };
  await assert.rejects(checkout(db,resident,1,null,create));
  await assert.rejects(checkout(db,treasurer,1,config,create));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const concurrent = checkout(db,resident,1,config,async (...args) => { await gate; return create(...args); });
  const missing = async () => Response.json({status_code:"404"},{status:404});
  await assert.rejects(checkout(db,resident,1,config,missing), /sedang disiapkan/);
  release();
  assert.deepEqual(await concurrent, {url});
  assert.deepEqual(await checkout(db,resident,1,config,missing), {url});
  assert.equal(calls,1);
  db.prepare("UPDATE snap_checkout_cache SET created_at=0").run();
  const originalOrder = order;
  await checkout(db,resident,1,config,async (endpoint,options) => options.method==="GET" ? missing() : create(endpoint,options));
  assert.equal(order,originalOrder);
  assert.equal(calls,2);
  assert.throws(() => requestPayment(db,resident,{id:1,method:"Bendahara"}));
  for (const action of ["confirm","reject","reverse"]) assert.throws(() => transition(db,treasurer,1,action,{}));
  const payload = {order_id:order,status_code:"200",gross_amount:"50000.00"};
  const verified = { ...payload, currency:"IDR", transaction_status:"settlement", settlement_time:"2027-01-31 23:59:00" };
  await assert.rejects(notify(db,payload,config,async () => Response.json(verified)));
  payload.signature_key = createHash("sha512").update(order+"20050000.00"+config.key).digest("hex");
  for (const mismatch of [{currency:"USD"},{gross_amount:"4.00"},{order_id:"other"}]) {
    await assert.rejects(notify(db,payload,config,async () => Response.json({...verified,...mismatch})));
  }
  assert.equal(state(db,resident).totals.balance,0);
  const expired = {...verified,transaction_status:"expire"};
  assert.deepEqual(await checkout(db,resident,1,config,async () => Response.json(expired)),{refresh:true});
  assert.equal(state(db,resident).rows[0].status,"Belum bayar");
  await assert.rejects(checkout(db,resident,1,config,async () => { throw new Error("timeout"); }));
  assert.throws(() => transition(db,treasurer,1,"confirm",{}));
  db.prepare("UPDATE snap_checkout_cache SET lease_until=0").run();
  await checkout(db,resident,1,config,async (endpoint,options) => options.method === "GET" ? missing() : create(endpoint,options));
  assert.notEqual(order,originalOrder);
  payload.order_id = verified.order_id = order;
  payload.signature_key = createHash("sha512").update(order+"20050000.00"+config.key).digest("hex");
  for(let i=0;i<2;i++) await notify(db,payload,config,async () => Response.json(verified));
  assert.equal(state(db,resident).totals.balance,50000);
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE action='midtrans.settlement'").get().n,1);
  assert.equal(state(db,resident).rows[0].date,"2027-01-31");
  for (const status of ["partial_refund","refund","refund","settlement"]) {
    await notify(db,payload,config,async () => Response.json({...verified,transaction_status:status,refunds:[{refund_amount:"1000.00"}]}));
  }
  assert.equal(state(db,resident).totals.balance,0);
});
