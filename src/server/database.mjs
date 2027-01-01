import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function openDatabase(filename = process.env.DATABASE_PATH || resolve("data/kasdesa.sqlite")) {
  if (filename !== ":memory:") mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Warga', 'Bendahara')),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('Pemasukan', 'Pengeluaran')),
      UNIQUE(name, type)
    );
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, date TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      amount INTEGER NOT NULL CHECK(amount > 0 AND amount <= 100000000000),
      status TEXT NOT NULL CHECK(status IN ('Belum bayar', 'Menunggu', 'Lunas', 'Dibatalkan')),
      method TEXT NOT NULL, user_id INTEGER REFERENCES users(id), period TEXT,
      created_by INTEGER NOT NULL REFERENCES users(id),
      request_id TEXT NOT NULL, request_payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      paid_at TEXT,
      UNIQUE(created_by, request_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS unique_obligation ON entries(user_id, category_id, period)
      WHERE user_id IS NOT NULL AND status != 'Dibatalkan';
    CREATE TABLE IF NOT EXISTS snap_orders (
      order_id TEXT PRIMARY KEY, entry_id INTEGER NOT NULL REFERENCES entries(id),
      mode TEXT NOT NULL, amount INTEGER NOT NULL, url TEXT,
      state TEXT NOT NULL CHECK(state IN ('active','paid','closed'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_snap_order ON snap_orders(entry_id) WHERE state='active';
    CREATE TABLE IF NOT EXISTS snap_checkout_cache (
      order_id TEXT PRIMARY KEY REFERENCES snap_orders(order_id), lease_until INTEGER NOT NULL,
      created_at INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS snap_adjustments (
      order_id TEXT PRIMARY KEY REFERENCES snap_orders(order_id), refunded INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES users(id),
      action TEXT NOT NULL, entry_id INTEGER REFERENCES entries(id),
      details TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE TRIGGER IF NOT EXISTS no_entry_delete BEFORE DELETE ON entries
      BEGIN SELECT RAISE(ABORT, 'Financial records cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS no_audit_update BEFORE UPDATE ON audit
      BEGIN SELECT RAISE(ABORT, 'Audit is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS no_audit_delete BEFORE DELETE ON audit
      BEGIN SELECT RAISE(ABORT, 'Audit is append-only'); END;
  `);
  const insert = db.prepare("INSERT OR IGNORE INTO categories (name, type) VALUES (?, ?)");
  for (const name of ["Iuran kebersihan", "Iuran keamanan", "Dana desa", "Donasi", "Usaha desa"]) insert.run(name, "Pemasukan");
  for (const name of ["Infrastruktur", "Kebersihan", "Keamanan", "Bantuan warga", "Operasional"]) insert.run(name, "Pengeluaran");
  return db;
}

export function atomic(db, run) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function audit(db, actor, action, entryId, details) {
  db.prepare("INSERT INTO audit (actor_id, action, entry_id, details) VALUES (?, ?, ?, ?)")
    .run(actor, action, entryId, JSON.stringify(details));
}
