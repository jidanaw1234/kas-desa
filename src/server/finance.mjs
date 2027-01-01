import { randomUUID } from "node:crypto";
import { atomic, audit } from "./database.mjs";
import { ApiError, date, integer, text, today } from "./validation.mjs";
import { treasurer } from "./auth.mjs";
import { totals } from "../lib/ledger.mjs";
import { merchant } from "./midtrans.mjs";

export function state(db, user) {
  const rows = db.prepare(`SELECT e.id, e.name, e.date, c.name category, c.id categoryId,
    c.type, e.amount, e.status, e.method, e.user_id userId, e.period, e.paid_at paidAt
    FROM entries e JOIN categories c ON c.id = e.category_id ORDER BY e.date, e.id`).all();
  return {
    user, rows, totals: totals(rows),
    categories: db.prepare("SELECT id, name, type FROM categories ORDER BY id").all(),
    users: user.role === "Bendahara" ? db.prepare("SELECT id, username, name, role FROM users ORDER BY name").all() : [],
    audit: user.role === "Bendahara" ? db.prepare(`SELECT a.id, u.name actor, a.action,
      a.entry_id entryId, a.details, a.created_at createdAt FROM audit a
      JOIN users u ON u.id = a.actor_id ORDER BY a.id DESC LIMIT 100`).all() : [],
    onlinePayments: Boolean(merchant()),
  };
}

function category(db, id) {
  const item = db.prepare("SELECT * FROM categories WHERE id = ?").get(integer(id, "Kategori"));
  if (!item) throw new ApiError(422, "Kategori tidak ditemukan.");
  return item;
}

function entry(db, id) {
  const item = db.prepare("SELECT * FROM entries WHERE id = ?").get(integer(id, "Transaksi"));
  if (!item) throw new ApiError(404, "Transaksi tidak ditemukan.");
  return item;
}

export function createEntry(db, user, input) {
  treasurer(user);
  const c = category(db, input.categoryId);
  const values = {
    name: text(input.name, "Nama / keterangan"), date: date(input.date),
    categoryId: c.id, amount: integer(input.amount, "Nominal"), method: input.method,
  };
  if (!["Tunai", "Transfer", "Bendahara"].includes(values.method)) throw new ApiError(422, "Metode pembayaran tidak valid.");
  const key = text(input.requestId, "ID permintaan", 36, 36);
  if (!/^[a-f0-9-]{36}$/.test(key)) throw new ApiError(422, "ID permintaan tidak valid.");
  const payload = JSON.stringify(values);
  return atomic(db, () => {
    const existing = db.prepare("SELECT id, request_payload FROM entries WHERE created_by = ? AND request_id = ?").get(user.id, key);
    if (existing) {
      if (existing.request_payload !== payload) throw new ApiError(409, "ID permintaan sudah dipakai untuk transaksi berbeda.");
      return { id: existing.id };
    }
    const result = db.prepare(`INSERT INTO entries
      (name, date, category_id, amount, status, method, created_by, request_id, request_payload, paid_at)
      VALUES (?, ?, ?, ?, 'Lunas', ?, ?, ?, ?, ?)`).run(values.name, values.date, c.id, values.amount, values.method, user.id, key, payload, new Date().toISOString());
    const id = Number(result.lastInsertRowid);
    audit(db, user.id, "transaction.create", id, values);
    return { id };
  });
}

export function createObligation(db, user, input) {
  treasurer(user);
  const c = category(db, input.categoryId);
  if (c.type !== "Pemasukan") throw new ApiError(422, "Tagihan harus memakai kategori pemasukan.");
  const resident = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'Warga'").get(integer(input.userId, "Warga"));
  if (!resident) throw new ApiError(422, "Warga tidak ditemukan.");
  const period = text(input.period, "Periode", 7, 7);
  date(`${period}-01`);
  const amount = integer(input.amount, "Nominal");
  return atomic(db, () => {
    if (db.prepare("SELECT id FROM entries WHERE user_id = ? AND category_id = ? AND period = ? AND status != 'Dibatalkan'").get(resident.id, c.id, period)) {
      throw new ApiError(409, "Tagihan warga untuk kategori dan periode ini sudah ada.");
    }
    const result = db.prepare(`INSERT INTO entries
      (name, date, category_id, amount, status, method, user_id, period, created_by, request_id, request_payload)
      VALUES (?, ?, ?, ?, 'Belum bayar', '—', ?, ?, ?, ?, ?)`)
      .run(resident.name, `${period}-01`, c.id, amount, resident.id, period, user.id, randomUUID(), "{}");
    const id = Number(result.lastInsertRowid);
    audit(db, user.id, "obligation.create", id, { resident: resident.id, period, amount, categoryId: c.id });
    return { id };
  });
}

export function requestPayment(db, user, input) {
  return atomic(db, () => {
    const row = entry(db, input.id);
    if (row.user_id !== user.id) throw new ApiError(403, "Anda hanya boleh membayar tagihan sendiri.");
    if (row.method === "Midtrans") throw new ApiError(409, "Pembayaran dikelola Midtrans.");
    if (input.method !== "Bendahara") throw new ApiError(503, "Pembayaran online belum dikonfigurasi. Silakan bayar melalui bendahara.");
    if (row.status === "Menunggu" || row.status === "Lunas") return { id: row.id };
    if (row.status !== "Belum bayar") throw new ApiError(409, "Tagihan sudah dibatalkan.");
    db.prepare("UPDATE entries SET status = 'Menunggu', method = 'Bendahara' WHERE id = ?").run(row.id);
    audit(db, user.id, "payment.request", row.id, { amount: row.amount });
    return { id: row.id };
  });
}

export function transition(db, user, id, action, input) {
  treasurer(user);
  return atomic(db, () => {
    const row = entry(db, id);
    if (row.method === "Midtrans") throw new ApiError(409, "Pembayaran dikelola Midtrans.");
    if (action === "confirm") {
      if (row.status === "Lunas") return { id };
      if (!row.user_id || !["Belum bayar", "Menunggu"].includes(row.status)) throw new ApiError(409, "Transaksi tidak dapat dikonfirmasi.");
      const paidAt = new Date().toISOString();
      db.prepare("UPDATE entries SET status = 'Lunas', method = 'Bendahara', date = ?, paid_at = ? WHERE id = ?").run(today(), paidAt, id);
      audit(db, user.id, "payment.confirm", id, { before: row.status, amount: row.amount, paidAt });
    } else if (action === "reject") {
      const reason = text(input.reason, "Alasan", 5, 500);
      if (row.status !== "Menunggu") throw new ApiError(409, "Hanya pembayaran menunggu yang dapat ditolak.");
      db.prepare("UPDATE entries SET status = 'Belum bayar', method = '—' WHERE id = ?").run(id);
      audit(db, user.id, "payment.reject", id, { reason });
    } else if (action === "reverse") {
      const reason = text(input.reason, "Alasan koreksi", 5, 500);
      if (row.status === "Dibatalkan") return { id };
      db.prepare("UPDATE entries SET status = 'Dibatalkan' WHERE id = ?").run(id);
      audit(db, user.id, "transaction.reverse", id, { before: row.status, amount: row.amount, reason });
    } else throw new ApiError(404, "Aksi tidak ditemukan.");
    return { id };
  });
}
