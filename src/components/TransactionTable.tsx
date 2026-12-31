import { ArrowDownLeft, ArrowUpRight, Search } from "lucide-react";
import { rupiah } from "../lib/ledger.mjs";
import type { Transaction } from "../lib/data";

export function TransactionTable({ rows, query, setQuery, status, setStatus }: {
  rows: Transaction[]; query: string; setQuery: (value: string) => void;
  status: string; setStatus: (value: string) => void;
}) {
  return <>
    <div className="table-tools">
      <label className="search"><Search size={17} /><input aria-label="Cari nama atau kategori" placeholder="Cari nama atau kategori..." value={query} onChange={e => setQuery(e.target.value)} /></label>
      <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">Semua status</option><option>Lunas</option><option>Menunggu</option><option>Belum bayar</option><option>Dibatalkan</option>
      </select>
    </div>
    <div className="table-scroll"><table>
      <thead><tr><th>Nama / keterangan</th><th>Kategori</th><th>Tanggal</th><th>Nominal</th><th>Status</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td><div className="person"><span className={`transaction-icon ${row.type === "Pengeluaran" ? "out" : ""}`}>{row.type === "Pemasukan" ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</span><div><strong>{row.name}</strong><small>{row.method} · #{String(row.id).padStart(4, "0")}</small></div></div></td>
        <td>{row.category}</td><td>{new Date(row.date + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}</td>
        <td className={`amount ${row.type === "Pengeluaran" ? "expense-text" : ""}`}>{row.type === "Pengeluaran" ? "− " : ""}{rupiah(row.amount)}</td>
        <td><span className={`badge ${row.status === "Lunas" ? "paid" : row.status === "Menunggu" ? "pending" : "unpaid"}`}><span />{row.status}</span></td>
      </tr>)}</tbody>
    </table></div>
    {rows.length === 0 && <div className="empty">Tidak ada transaksi yang sesuai. Coba ubah pencarian atau filter.</div>}
    <div className="table-footer">Menampilkan {rows.length} transaksi <span>Data tersimpan di server</span></div>
  </>;
}
