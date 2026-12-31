export const rupiah = (value) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0,
}).format(value);

export function totals(rows) {
  return rows.reduce((sum, row) => {
    if (row.status !== "Lunas") return sum;
    if (row.type === "Pemasukan") sum.income += row.amount;
    else sum.expense += row.amount;
    sum.balance = sum.income - sum.expense;
    return sum;
  }, { income: 0, expense: 0, balance: 0 });
}

export function csv(rows) {
  const cell = (value) => `"${String(value).replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""')}"`;
  return "\uFEFF" + [
    ["Nama", "Tanggal", "Kategori", "Jenis", "Nominal", "Status"],
    ...rows.map(r => [r.name, r.date, r.category, r.type, r.amount, r.status]),
  ].map(row => row.map(cell).join(",")).join("\r\n");
}
