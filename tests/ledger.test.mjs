import test from "node:test";
import assert from "node:assert/strict";
import { totals, csv } from "../src/lib/ledger.mjs";

test("saldo hanya menghitung pembayaran lunas dan mengurangi pengeluaran", () => {
  assert.deepEqual(totals([
    { type: "Pemasukan", status: "Lunas", amount: 100000 },
    { type: "Pengeluaran", status: "Lunas", amount: 30000 },
    { type: "Pemasukan", status: "Menunggu", amount: 50000 },
    { type: "Pemasukan", status: "Belum bayar", amount: 50000 },
  ]), { income: 100000, expense: 30000, balance: 70000 });
});
test("ekspor CSV melindungi formula dan escape tanda kutip", () => {
  const result = csv([{ name: '=SUM("A1")', amount: 1 }]);
  assert.ok(result.includes(`"'=SUM(""A1"")"`));
});
