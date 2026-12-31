import type { Transaction } from "../lib/data";
import { rupiah, totals } from "../lib/ledger.mjs";

export function CashChart({ rows, label }: { rows: Transaction[]; label: string }) {
  const weeks = [1, 2, 3, 4, 5].map(week => totals(rows.filter(r => Math.ceil(Number(r.date.slice(-2)) / 7) === week)));
  const max = Math.max(...weeks.flatMap(w => [w.income, w.expense]), 1);
  return <section className="panel chart-panel">
    <div className="panel-heading"><div><h2>Arus kas desa</h2><p>Pemasukan dan pengeluaran setiap minggu</p></div><span className="subtle-tag">{label}</span></div>
    <div className="chart-legend"><span><i className="green-dot" />Pemasukan</span><span><i className="orange-dot" />Pengeluaran</span></div>
    <div className="chart" role="img" aria-label={weeks.map((w, i) => `Minggu ${i + 1}: pemasukan ${rupiah(w.income)}, pengeluaran ${rupiah(w.expense)}`).join(". ")}>
      <div className="chart-axis"><span>{Math.ceil(max / 1000000)} jt</span><span>{Math.ceil(max / 2000000)} jt</span><span>0</span></div>
      <div className="plot">{weeks.map((w, i) => <div className="bar-group" key={i}><div className="bars"><div className="bar income-bar" style={{ height: `${w.income / max * 100}%` }} /><div className="bar expense-bar" style={{ height: `${w.expense / max * 100}%` }} /></div><span>Minggu {i + 1}</span></div>)}</div>
    </div>
  </section>;
}
