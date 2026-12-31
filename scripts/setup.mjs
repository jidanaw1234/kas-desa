import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { openDatabase } from "../src/server/database.mjs";
import { createUser } from "../src/server/auth.mjs";
import { createObligation } from "../src/server/finance.mjs";
import { today } from "../src/server/validation.mjs";

const db = openDatabase();
try {
  if (db.prepare("SELECT count(*) n FROM users").get().n) {
    console.log("Database sudah memiliki akun. Tidak ada data yang diubah.");
  } else {
    const accounts = [];
    for (const [username, name, role] of [
      ["bendahara", "Bendahara Desa", "Bendahara"],
      ["warga", "Budi Santoso", "Warga"],
      ["warga2", "Siti Aminah", "Warga"],
    ]) {
      const password = randomBytes(15).toString("base64url");
      const user = await createUser(db, { username, name, role, password });
      accounts.push({ ...user, password });
    }
    const c = db.prepare("SELECT id FROM categories WHERE name = 'Iuran kebersihan'").get();
    for (const resident of accounts.filter(a => a.role === "Warga")) {
      createObligation(db, accounts[0], { userId: resident.id, categoryId: Number(c.id), period: today().slice(0, 7), amount: 50000 });
    }
    mkdirSync(".local", { recursive: true });
    writeFileSync(".local/accounts.json", JSON.stringify(accounts, null, 2), { mode: 0o600, flag: "wx" });
    console.log("Database dibuat dengan 1 bendahara, 2 warga contoh, dan tagihan Rp50.000 per warga.");
    console.log("Kredensial acak disimpan di .local/accounts.json. File ini diabaikan Git; jangan dipublikasikan.");
  }
} finally { db.close(); }
