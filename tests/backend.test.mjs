import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../src/server/database.mjs";
import { createUser } from "../src/server/auth.mjs";
import { createHandler } from "../src/server/api.mjs";

async function fixture(path = ":memory:") {
  const db = openDatabase(path);
  await createUser(db, { username: "bendahara", name: "Bendahara", password: "Treasurer-test-2027!", role: "Bendahara" });
  await createUser(db, { username: "warga", name: "Budi", password: "Resident-test-2027!", role: "Warga" });
  await createUser(db, { username: "tetangga", name: "Siti", password: "Neighbor-test-2027!", role: "Warga" });
  const handle = createHandler(db);
  const call = async (path, body, cookie, origin = "http://localhost:3000") => {
    const response = await handle(new Request(`http://localhost:3000/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }));
    return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie") };
  };
  const login = async (username, password) => (await call("auth/login", { username, password })).cookie.split(";")[0];
  const treasurer = await login("bendahara", "Treasurer-test-2027!");
  const resident = await login("warga", "Resident-test-2027!");
  const other = await login("tetangga", "Neighbor-test-2027!");
  const category = Number(db.prepare("SELECT id FROM categories WHERE name = 'Iuran kebersihan'").get().id);
  return { db, call, treasurer, resident, other, category };
}

test("anonymous access and resident privilege escalation are denied", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.call("state")).status, 401);
    assert.equal((await f.call("transactions", { role: "Bendahara" }, f.resident)).status, 403);
    assert.equal((await f.call("users", { role: "Bendahara" }, f.resident)).status, 403);
    assert.equal((await f.call("categories", { name: "Fake", type: "Pemasukan" }, f.resident)).status, 403);
    assert.equal((await f.call("categories", { name: "Fake", type: "Pemasukan" }, f.treasurer, "https://evil.example")).status, 403);
    const state = await f.call("state", undefined, f.resident);
    assert.equal(state.body.user.role, "Warga");
    assert.equal(state.body.users.length, 0);
    assert.equal(JSON.stringify(state.body).includes("password"), false);
    const loggedOut = await f.call("auth/logout", {}, f.resident);
    assert.equal(loggedOut.status, 200);
    assert.equal((await f.call("state", undefined, f.resident)).status, 401);
  } finally { f.db.close(); }
});

test("payment ownership, server amount, pending balance, confirmation and duplicate protection", async () => {
  const f = await fixture();
  try {
    const obligation = await f.call("obligations", {
      userId: 2, categoryId: f.category, period: "2027-01", amount: 50000,
    }, f.treasurer);
    assert.equal(obligation.status, 201);
    const id = obligation.body.id;
    assert.equal((await f.call("payments", { id, method: "Bendahara" }, f.other)).status, 403);
    assert.equal((await f.call("payments", { id, method: "QRIS" }, f.resident)).status, 503);
    assert.equal((await f.call("payments", { id, method: "Bendahara", amount: 1, status: "Lunas" }, f.resident)).status, 200);
    assert.equal((await f.call("payments", { id, method: "Bendahara" }, f.resident)).status, 200);
    let state = (await f.call("state", undefined, f.resident)).body;
    assert.equal(state.rows[0].amount, 50000);
    assert.equal(state.rows[0].status, "Menunggu");
    assert.equal(state.totals.balance, 0);
    assert.equal((await f.call(`transactions/${id}/confirm`, {}, f.resident)).status, 403);
    assert.equal((await f.call(`transactions/${id}/confirm`, {}, f.treasurer)).status, 200);
    assert.equal((await f.call(`transactions/${id}/confirm`, {}, f.treasurer)).status, 200);
    state = (await f.call("state", undefined, f.resident)).body;
    assert.equal(state.totals.balance, 50000);
    assert.equal(state.rows.length, 1);
    assert.equal(f.db.prepare("SELECT count(*) n FROM audit WHERE action = 'payment.confirm'").get().n, 1);
  } finally { f.db.close(); }
});

test("validation, duplicate entries, expense totals, reversal and audit preserve financial history", async () => {
  const f = await fixture();
  try {
    const input = { name: "Donasi warga", date: "2027-01-01", categoryId: f.category, amount: 100000, method: "Tunai", requestId: crypto.randomUUID() };
    assert.equal((await f.call("transactions", { ...input, amount: -1 }, f.treasurer)).status, 422);
    assert.equal((await f.call("transactions", { ...input, amount: 1.5 }, f.treasurer)).status, 422);
    assert.equal((await f.call("transactions", { ...input, date: "2027-02-30" }, f.treasurer)).status, 422);
    assert.equal((await f.call("transactions", { ...input, categoryId: 999 }, f.treasurer)).status, 422);
    const first = await f.call("transactions", input, f.treasurer);
    assert.equal(first.status, 201);
    const duplicate = await f.call("transactions", input, f.treasurer);
    assert.equal(duplicate.body.id, first.body.id);
    assert.equal((await f.call("transactions", { ...input, amount: 200000 }, f.treasurer)).status, 409);
    const expenseCategory = Number(f.db.prepare("SELECT id FROM categories WHERE type = 'Pengeluaran'").get().id);
    await f.call("transactions", { ...input, categoryId: expenseCategory, amount: 30000, requestId: crypto.randomUUID() }, f.treasurer);
    assert.equal((await f.call("state", undefined, f.resident)).body.totals.balance, 70000);
    assert.equal((await f.call(`transactions/${first.body.id}/reverse`, { reason: "" }, f.treasurer)).status, 422);
    assert.equal((await f.call(`transactions/${first.body.id}/reverse`, { reason: "Salah nominal, akan dicatat ulang" }, f.treasurer)).status, 200);
    const state = (await f.call("state", undefined, f.treasurer)).body;
    assert.equal(state.totals.balance, -30000);
    assert.equal(state.rows.length, 2);
    assert.equal(state.rows.find(r => r.id === first.body.id).amount, 100000);
    assert.ok(state.audit.some(a => a.action === "transaction.reverse"));
  } finally { f.db.close(); }
});

test("data survives database restart and session expiry is enforced", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kasdesa-test-"));
  let db;
  try {
    const f = await fixture(join(dir, "test.sqlite"));
    db = f.db;
    await f.call("obligations", { userId: 2, categoryId: f.category, period: "2027-01", amount: 50000 }, f.treasurer);
    db.close();
    db = openDatabase(join(dir, "test.sqlite"));
    assert.equal(db.prepare("SELECT count(*) n FROM entries").get().n, 1);
    db.prepare("UPDATE sessions SET expires_at = 0").run();
    const result = await createHandler(db)(new Request("http://localhost:3000/api/state", { headers: { cookie: f.resident } }));
    assert.equal(result.status, 401);
  } finally { db?.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("login rejects bad credentials and rate limits repeated attempts", async () => {
  const f = await fixture();
  try {
    for (let i = 0; i < 10; i++) assert.equal((await f.call("auth/login", { username: "missing", password: "wrong-password!" })).status, 401);
    assert.equal((await f.call("auth/login", { username: "missing", password: "wrong-password!" })).status, 429);
  } finally { f.db.close(); }
});

test("resident enrollment cannot assign treasurer and duplicate obligations are rejected", async () => {
  const f = await fixture();
  try {
    const created = await f.call("users", {
      username: "warga_baru", name: "Warga Baru", password: "Resident-new-2027!", role: "Bendahara",
    }, f.treasurer);
    assert.equal(created.status, 201);
    assert.equal(f.db.prepare("SELECT role FROM users WHERE id = ?").get(created.body.id).role, "Warga");
    const bill = { userId: created.body.id, categoryId: f.category, period: "2027-01", amount: 50000 };
    assert.equal((await f.call("obligations", bill, f.treasurer)).status, 201);
    assert.equal((await f.call("obligations", bill, f.treasurer)).status, 409);
    const createdCategory = await f.call("categories", { name: "Sumbangan acara", type: "Pemasukan" }, f.treasurer);
    assert.equal(createdCategory.status, 201);
    assert.equal((await f.call("categories", { name: "Sumbangan acara", type: "Pemasukan" }, f.treasurer)).status, 409);
    assert.throws(() => f.db.prepare("DELETE FROM entries").run(), /cannot be deleted/);
    assert.throws(() => f.db.prepare("UPDATE audit SET details = '{}'").run(), /append-only/);
  } finally { f.db.close(); }
});

test("session cookie flags, request size and origin checks are enforced", async () => {
  const f = await fixture();
  try {
    const result = await f.call("auth/login", { username: "warga", password: "Resident-test-2027!" });
    assert.match(result.cookie, /HttpOnly/);
    assert.match(result.cookie, /SameSite=Strict/);
    assert.match(result.cookie, /Max-Age=28800/);
    const handle = createHandler(f.db);
    assert.equal((await handle(new Request("http://localhost:3000/api/auth/login", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    }))).status, 403);
    assert.equal((await handle(new Request("http://localhost:3000/api/auth/login", {
      method: "POST", headers: { origin: "http://localhost:3000", "content-type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(17000) }),
    }))).status, 413);
  } finally { f.db.close(); }
});
