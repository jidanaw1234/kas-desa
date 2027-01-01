import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { atomic, audit } from "./database.mjs";
import { ApiError, date, integer, today } from "./validation.mjs";

export function merchant() {
  const mode = process.env.MIDTRANS_MODE, key = process.env.MIDTRANS_SERVER_KEY;
  if (!["sandbox", "production"].includes(mode) || !key?.trim()) return null;
  if (mode === "production" && !process.env.APP_ORIGIN?.startsWith("https://")) return null;
  return { mode, key };
}

function host(config, service) {
  return `${service}${config.mode === "sandbox" ? ".sandbox" : ""}.midtrans.com`;
}

async function provider(config, service, path, body, send) {
  const response = await send(`https://${host(config, service)}${path}`, {
    method: body ? "POST" : "GET", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Basic ${Buffer.from(config.key + ":").toString("base64")}`, "Content-Type": "application/json", Accept: "application/json" },
    ...(body && { body: JSON.stringify(body) }),
  }).catch(() => { throw new ApiError(503, "Midtrans belum merespons. Coba lagi dengan tagihan yang sama."); });
  if (response.status === 404 && service === "api") {
    const missing = await response.json();
    if (String(missing.status_code) === "404") return null;
  }
  if (!response.ok) throw new ApiError(502, "Midtrans belum memproses pesanan. Periksa status pesanan sebelum mencoba lagi.");
  return response.json();
}

export async function checkout(db, user, id, config = merchant(), send = fetch) {
  if (!config) throw new ApiError(503, "Pembayaran online tidak aktif.");
  const order = atomic(db, () => {
    const bill = db.prepare("SELECT * FROM entries WHERE id=?").get(integer(id, "Tagihan"));
    if (!bill || user.role !== "Warga" || bill.user_id !== user.id) throw new ApiError(403, "Gunakan tagihan sendiri.");
    const existing = db.prepare("SELECT * FROM snap_orders WHERE entry_id=? AND state='active'").get(id);
    if (existing && existing.mode === config.mode) return existing;
    if (bill.status !== "Belum bayar" || existing) throw new ApiError(409, "Tagihan tidak tersedia untuk checkout.");
    const orderId = `kd-${randomUUID()}`;
    db.prepare("INSERT INTO snap_orders(order_id,entry_id,amount,mode,state) VALUES(?,?,?,?,'active')").run(orderId,id,bill.amount,config.mode);
    db.prepare("UPDATE entries SET status='Menunggu', method='Midtrans' WHERE id=?").run(id);
    audit(db,user.id,"midtrans.checkout",id,{orderId});
    return {order_id:orderId,amount:bill.amount};
  });
  const idOfOrder = order.order_id;
  if (order.entry_id) {
    const status = await getStatus(config,idOfOrder,send);
    if (status && String(status.status_code) !== "404") {
      reconcile(db,order,status);
      const current = db.prepare("SELECT state FROM snap_orders WHERE order_id=?").get(idOfOrder);
      if (current.state !== "active") return {refresh:true};
      if (order.url) return {url:order.url};
      throw new ApiError(409,"Pembayaran sedang diproses. Tunggu notifikasi dari Midtrans.");
    }
    const cache = db.prepare("SELECT created_at FROM snap_checkout_cache WHERE order_id=?").get(idOfOrder);
    if (order.url && cache?.created_at > Date.now() - 300000) return {url:order.url};
  }
  const now = Date.now();
  const lease = db.prepare(`INSERT INTO snap_checkout_cache(order_id,lease_until) VALUES(?,?)
    ON CONFLICT(order_id) DO UPDATE SET lease_until=excluded.lease_until WHERE lease_until<=?`).run(idOfOrder,now+60000,now);
  if (!lease.changes) throw new ApiError(409,"Checkout sedang disiapkan. Coba lagi sebentar.");
  const result = await provider(config,"app","/snap/v1/transactions", {
    transaction_details:{order_id:order.order_id,gross_amount:order.amount},
  },send);
  const url = new URL(result.redirect_url);
  if (url.origin !== `https://${host(config,"app")}` || url.username || url.password || !url.pathname.startsWith("/snap/")) {
    throw new ApiError(502,"Alamat checkout tidak valid.");
  }
  atomic(db, () => {
    const held = db.prepare("UPDATE snap_checkout_cache SET lease_until=0,created_at=? WHERE order_id=? AND lease_until=?").run(Date.now(),idOfOrder,now+60000);
    const saved = db.prepare("UPDATE snap_orders SET url=? WHERE order_id=? AND state='active'").run(url.href,idOfOrder);
    if (!held.changes || !saved.changes) throw new ApiError(409,"Status tagihan berubah. Perbarui data.");
  });
  return {url:url.href};
}

export async function notify(db, input, config = merchant(), send = fetch) {
  if (!config) throw new ApiError(503,"Midtrans tidak aktif.");
  const {order_id:id, status_code:code, gross_amount:amount, signature_key:signature} = input;
  if (![id,code,amount,signature].every(v => typeof v === "string") || !/^[0-9a-f]{128}$/i.test(signature)) {
    throw new ApiError(403,"Notifikasi tidak valid.");
  }
  const expected = createHash("sha512").update(id+code+amount+config.key).digest();
  if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) throw new ApiError(403,"Notifikasi tidak valid.");
  const order = db.prepare("SELECT * FROM snap_orders WHERE order_id=? AND mode=?").get(id,config.mode);
  if (!order) throw new ApiError(404,"Pesanan tidak ditemukan.");
  const status = await getStatus(config,id,send);
  if (!status) throw new ApiError(503,"Status pesanan belum tersedia.");
  reconcile(db,order,status);
  return {ok:true};
}

function getStatus(config,id,send) {
  return provider(config,"api",`/v2/${encodeURIComponent(id)}/status`,null,send);
}

function reconcile(db, order, status) {
  const id = order.order_id;
  if (status.order_id !== id || status.currency !== "IDR" ||
      ![String(order.amount),`${order.amount}.00`].includes(status.gross_amount)) {
    throw new ApiError(409,"Data pesanan Midtrans tidak cocok.");
  }
  const paid = status.transaction_status === "settlement" && (!status.fraud_status || status.fraud_status === "accept");
  const refunded = ["refund","chargeback","partial_refund","partial_chargeback"].includes(status.transaction_status);
  // A denied payment method can still be retried within the same Snap checkout.
  if (!paid && !refunded && !["expire","cancel","deny"].includes(status.transaction_status)) return;
  atomic(db, () => {
    const bill = db.prepare("SELECT * FROM entries WHERE id=?").get(order.entry_id);
    const current = db.prepare("SELECT state FROM snap_orders WHERE order_id=?").get(id).state;
    if (current === "closed") return;
    if (current === "active") {
      if (status.transaction_status === "deny") return;
      if (bill.status !== "Menunggu" || bill.method !== "Midtrans" || bill.amount !== order.amount) throw new ApiError(409,"Periksa tagihan.");
      if (paid || refunded) {
        const time = status.settlement_time || status.transaction_time;
        if (!/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(time)) throw new ApiError(502,"Waktu pembayaran tidak valid.");
        db.prepare("UPDATE entries SET status='Lunas', date=?, paid_at=? WHERE id=?").run(date(time.slice(0,10)),new Date(time.replace(" ","T")+"+07:00").toISOString(),bill.id);
      } else {
        db.prepare("UPDATE entries SET status='Belum bayar', method='—' WHERE id=?").run(bill.id);
      }
      db.prepare("UPDATE snap_orders SET state=? WHERE order_id=?").run(paid || refunded ? "paid":"closed",id);
      audit(db,bill.user_id,paid || refunded?"midtrans.settlement":"midtrans.closed",bill.id,{orderId:id,source:"Midtrans",status:status.transaction_status});
    }
    if (refunded || (current === "paid" && ["deny","cancel"].includes(status.transaction_status))) {
      const total = status.transaction_status.startsWith("partial_")
        ? status.refunds?.reduce((sum, item) => sum + Number(item.refund_amount), 0) : order.amount;
      if (!Number.isSafeInteger(total) || total < 1 || total > order.amount) throw new ApiError(409,"Periksa nominal pengembalian Midtrans.");
      const previous = db.prepare("SELECT refunded FROM snap_adjustments WHERE order_id=?").get(id)?.refunded ?? 0;
      if (total <= previous) return;
      db.prepare("INSERT OR IGNORE INTO categories(name,type) VALUES('Pengembalian Midtrans','Pengeluaran')").run();
      const category = db.prepare("SELECT id FROM categories WHERE name='Pengembalian Midtrans' AND type='Pengeluaran'").get();
      const adjustment = db.prepare(`INSERT INTO entries(name,date,category_id,amount,status,method,created_by,request_id,request_payload,paid_at)
        VALUES(?,?,?,?,'Lunas','Midtrans',?,?,?,?)`).run(`Pengembalian tagihan #${bill.id}`,today(),category.id,total-previous,bill.user_id,randomUUID(),JSON.stringify({orderId:id}),new Date().toISOString());
      db.prepare("INSERT OR REPLACE INTO snap_adjustments(order_id,refunded) VALUES(?,?)").run(id,total);
      audit(db,bill.user_id,"midtrans.adjustment",Number(adjustment.lastInsertRowid),{orderId:id,total});
    }
  });
}
