"use client";
import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ArrowRight, Building2, Check, ChevronDown, Download, Eye, FileText, LayoutDashboard, ListFilter, Menu, Plus, RefreshCw, ShieldCheck, Tags, Users, Wallet, X, LogOut, Settings, History } from "lucide-react";
import { localDate, periodLabel, type Transaction } from "../lib/data";
import { csv, rupiah, totals } from "../lib/ledger.mjs";
import { openCheckout, useKas } from "../lib/useKas";
import { TransactionTable } from "../components/TransactionTable";
import { EntryDialog } from "../components/EntryDialog";
import { CashChart } from "../components/CashChart";
import { LoginForm } from "../components/LoginForm";
import { AdminPanel } from "../components/AdminPanel";
import { CategoryPanel } from "../components/CategoryPanel";
import { ActionDialog, type FinancialAction } from "../components/ActionDialog";

const navigation = [
  { name: "Ringkasan", icon: LayoutDashboard }, { name: "Transaksi", icon: Wallet },
  { name: "Pembayaran warga", icon: Users }, { name: "Kategori", icon: Tags }, { name: "Laporan", icon: FileText },
];

export default function Home() {
  const { data, loading, error, refresh, login, logout, mutate } = useKas();
  const [page, setPage] = useState("Ringkasan");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [period, setPeriod] = useState(localDate().slice(0, 7));
  const [dialog, setDialog] = useState<"entry" | Transaction | null>(null);
  const [action, setAction] = useState<FinancialAction | null>(null);
  const [mobile, setMobile] = useState(false);
  const [toast, setToast] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [opening, setOpening] = useState(false);
  async function payOnline(id: number) {
    setOpening(true);
    try { await openCheckout(id); await refresh(); }
    catch (e) { setToast(e instanceof Error ? e.message : "Checkout gagal dibuka."); await refresh(); }
    finally { setOpening(false); }
  }
  if (loading) return <div className="loading-screen" role="status"><Building2 size={32} /><h1>Memuat KasDesa...</h1><p>Menghubungkan ke server.</p></div>;
  if (!data) return <>{error && <div className="connection-error" role="alert">{error}<button className="button secondary" onClick={() => void refresh()}>Coba lagi</button></div>}<LoginForm login={async (username, password) => { setPage("Ringkasan"); setDialog(null); setAction(null); setToast(""); await login(username, password); }} /></>;
  const { user, rows, categories } = data;
  const isTreasurer = user.role === "Bendahara";
  const nav = isTreasurer ? [...navigation, { name: "Kelola desa", icon: Settings }, { name: "Riwayat audit", icon: History }] : navigation;
  const label = periodLabel(period);
  const periodRows = rows.filter(r => r.date.startsWith(period));
  const sum = totals(periodRows);
  const warga = rows.filter(r => r.userId !== null && r.period === period && r.status !== "Dibatalkan");
  const paid = warga.filter(r => r.status === "Lunas").length;
  const percentage = warga.length ? Math.round(paid / warga.length * 100) : 0;
  const mine = rows.filter(r => r.userId === user.id && r.period === period && r.status !== "Dibatalkan");
  const filtered = [...(page === "Pembayaran warga" ? rows.filter(r => r.userId !== null && r.period === period) : periodRows)].reverse().filter(r =>
    (!kind || r.type === kind) && (!status || r.status === status) &&
    `${r.name} ${r.category}`.toLowerCase().includes(query.toLowerCase())
  );
  const navigate = (name: string) => { setPage(name); setQuery(""); setStatus(""); setKind(""); setMobile(false); };
  const exportRows = () => {
    const url = URL.createObjectURL(new Blob([csv(filtered)], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `kas-desa-${period}.csv`; anchor.click(); URL.revokeObjectURL(url);
    setToast("Laporan CSV berhasil diunduh.");
  };
  const save: typeof mutate = async (path, input) => { await mutate(path, input); setToast("Perubahan berhasil disimpan di server."); };
  const pending = rows.filter(r => r.method !== "Midtrans" && r.userId !== null && ["Belum bayar", "Menunggu"].includes(r.status));
  return <div className="app">
    <a href="#main" className="skip-link">Lewati ke konten</a>
    {mobile && <button className="sidebar-backdrop" aria-label="Tutup navigasi" onClick={() => setMobile(false)} />}
    <aside className={`sidebar ${mobile ? "open" : ""}`}>
      <a className="brand" href="#" onClick={e => { e.preventDefault(); navigate("Ringkasan"); }}><span className="brand-symbol"><Building2 size={24} /></span>kas<span>desa</span><span className="brand-period">.</span></a>
      <div className="village"><span className="village-icon"><Building2 size={21} /></span><div><strong>Desa Sukamaju</strong><small>Ruang keuangan bersama</small></div><ChevronDown size={15} /></div>
      <p className="nav-caption">MENU UTAMA</p>
      <nav aria-label="Navigasi utama">{nav.map(item => <button key={item.name} aria-current={page === item.name ? "page" : undefined} className={`nav-item ${page === item.name ? "active" : ""}`} onClick={() => navigate(item.name)}><item.icon size={19} />{item.name}{item.name === "Pembayaran warga" && <span className="nav-count">{warga.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="transparency-card"><ShieldCheck size={24} /><strong>Terbuka untuk semua.</strong><p>Kas yang transparan, warga yang saling percaya.</p><span>Bersama membangun desa <ArrowUpRight size={14} /></span></div><div className="sidebar-footer"><span className="status-dot" />Terhubung ke database<small>v0.2</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-toggle" aria-label="Buka navigasi" onClick={() => setMobile(true)}><Menu size={21} /></button><span>Ruang {isTreasurer ? "bendahara" : "warga"}</span><span className="slash">/</span><strong>{page}</strong></div>
        <div className="topbar-actions"><button className="icon-button" aria-label="Perbarui data" disabled={refreshing} onClick={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }}><RefreshCw size={18} /></button><div className="profile-avatar">{user.name.split(" ").slice(0, 2).map(n => n[0]).join("")}</div><div className="role-select"><span>{user.name}</span><small>{user.role}</small></div><button className="icon-button" aria-label="Keluar" onClick={async () => { try { await logout(); setDialog(null); setAction(null); setToast(""); } catch (e) { setToast(e instanceof Error ? e.message : "Gagal keluar."); } }}><LogOut size={18} /></button></div>
      </header>
      <main id="main">
        {error && <div className="form-error" role="alert">{error} Data yang tampil mungkin belum diperbarui.</div>}
        <div className="page-heading"><div><div className="eyebrow">KEUANGAN DESA, MILIK BERSAMA</div><h1>{page === "Ringkasan" ? "Ringkasan kas desa" : page}</h1><p>Pantau kas, lihat kontribusi, bangun kepercayaan.</p></div><div className="heading-actions"><label className="date-chip">Periode<input aria-label="Periode laporan" type="month" min="2000-01" max="2100-12" value={period} onChange={e => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) setPeriod(e.target.value); }} /></label><button className="button secondary" onClick={exportRows}><Download size={16} />Unduh laporan</button></div></div>
        <div className="transparency-banner"><div><span className="banner-icon"><Eye size={19} /></span><p><strong>Transparansi dimulai dari sini.</strong> Setiap pemasukan dan pengeluaran dapat dilihat seluruh warga terdaftar.</p></div><span><ShieldCheck size={15} />Terbuka & tercatat</span></div>
        {page === "Ringkasan" && <>
          <section className="stats" aria-label="Ringkasan keuangan">
            <article className="stat balance"><div><span>Total saldo kas</span><Wallet size={21} /></div><strong>{rupiah(data.totals.balance)}</strong><footer><span className="light-dot" />Semua periode · transaksi lunas<ArrowUpRight size={17} /></footer></article>
            <article className="stat"><div><span>Pemasukan periode ini</span><span className="stat-icon green"><ArrowDownLeft size={20} /></span></div><strong>{rupiah(sum.income)}</strong><footer><span className="green-text">Dana masuk</span><span>{label}</span></footer></article>
            <article className="stat"><div><span>Pengeluaran periode ini</span><span className="stat-icon orange"><ArrowUpRight size={20} /></span></div><strong>{rupiah(sum.expense)}</strong><footer><span className="expense-text">Dana digunakan</span><span>{label}</span></footer></article>
            <article className="stat"><div><span>Pembayaran tagihan</span><span className="stat-icon blue"><Users size={20} /></span></div><strong>{paid}<small> / {warga.length} tagihan</small></strong><footer><span className="green-text">{percentage}% sudah bayar</span><span>Periode ini</span></footer></article>
          </section>
          <div className="overview-grid"><CashChart rows={periodRows} label={label} /><section className="panel contribution"><div className="panel-heading"><div><h2>Kontribusi warga</h2><p>Sedikit dari kita, berarti untuk desa.</p></div><Users size={19} /></div><div className="progress-ring" style={{ background: `conic-gradient(var(--green) ${percentage * 3.6}deg, #edf2ef 0deg)` }}><div><strong>{percentage}<small>%</small></strong><span>Tagihan sudah dibayar</span></div></div><div className="contribution-summary"><span><i className="green-dot" />Sudah bayar<strong>{paid} tagihan</strong></span><span><i className="gray-dot" />Belum lunas<strong>{warga.length - paid} tagihan</strong></span></div><button className="text-button" onClick={() => navigate("Pembayaran warga")}>Lihat pembayaran warga <ArrowRight size={16} /></button></section></div>
        </>}
        {page === "Kategori" ? <CategoryPanel categories={categories} rows={periodRows} isTreasurer={isTreasurer} mutate={save} /> :
          page === "Kelola desa" && isTreasurer ? <AdminPanel data={data} mutate={save} /> :
          page === "Riwayat audit" && isTreasurer ? <section className="panel"><div className="panel-heading"><div><h2>Riwayat perubahan</h2><p>100 aktivitas terakhir. Riwayat lengkap tersimpan di database.</p></div></div><div className="table-scroll"><table><thead><tr><th>Waktu</th><th>Pelaku</th><th>Aksi</th><th>Transaksi</th><th>Rincian</th></tr></thead><tbody>{data.audit.map(a => <tr key={a.id}><td>{new Date(a.createdAt).toLocaleString("id-ID")}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.entryId ? `#${a.entryId}` : "—"}</td><td className="audit-details">{a.details}</td></tr>)}</tbody></table></div>{!data.audit.length && <p className="empty">Belum ada perubahan tercatat.</p>}</section> : <>
            {page === "Pembayaran warga" && !isTreasurer && <section className="my-bills">
              <h2>Tagihan Anda · {label}</h2>
              {mine.map(row => <div className="payment-callout" key={row.id}>
                <div><h2>{row.category}</h2><p>{rupiah(row.amount)} · {row.status}</p></div>
                {row.status === "Belum bayar" && <button className="button secondary" disabled={opening} onClick={() => setDialog(row)}>Bayar ke bendahara</button>}
                {data.onlinePayments && (row.status === "Belum bayar" || (row.status === "Menunggu" && row.method === "Midtrans")) &&
                  <button className="button primary" disabled={opening} onClick={() => void payOnline(row.id)}>
                    {row.status === "Menunggu" ? "Lanjutkan pembayaran" : "Bayar online"}
                  </button>}
              </div>)}
              {!mine.length && <p className="empty">Tidak ada tagihan untuk Anda pada periode ini.</p>}
              {!data.onlinePayments && <p className="muted">Pembayaran online tidak aktif.</p>}
            </section>}
            {page === "Laporan" && <div className="report-summary"><span>Pemasukan <strong>{rupiah(sum.income)}</strong></span><span>Pengeluaran <strong>{rupiah(sum.expense)}</strong></span><span>Selisih periode <strong>{rupiah(sum.balance)}</strong></span></div>}
            <section className="panel transactions"><div className="panel-heading"><div><h2>{page === "Pembayaran warga" ? "Daftar pembayaran warga" : page === "Laporan" ? "Rincian laporan" : "Aktivitas transaksi"}</h2><p>Setiap rupiah tercatat, setiap kontribusi berarti.</p></div>{isTreasurer ? <button className="button primary" onClick={() => setDialog("entry")}><Plus size={16} />Catat transaksi</button> : <span className="subtle-tag"><Eye size={14} />Akses transparansi</span>}</div>
              <div className="type-tabs" aria-label="Filter jenis transaksi">{["", "Pemasukan", "Pengeluaran"].map(value => <button key={value} className={kind === value ? "selected" : ""} aria-pressed={kind === value} onClick={() => setKind(value)}>{value || "Semua transaksi"}</button>)}<ListFilter size={17} /></div>
              <TransactionTable rows={filtered} query={query} setQuery={setQuery} status={status} setStatus={setStatus} />
            </section>
            {isTreasurer && pending.length > 0 && <section className="panel approval"><h2>Konfirmasi pembayaran warga</h2><p>Semua periode. Konfirmasi hanya setelah dana diterima. Warga juga dapat membayar langsung tanpa pengajuan.</p>{pending.map(r => <div className="approval-row" key={r.id}><span><strong>{r.name}</strong><small>{r.category} · {r.period} · {rupiah(r.amount)} · {r.status}</small></span><div className="row-actions">{r.status === "Menunggu" && <button className="button secondary" onClick={() => setAction({ row: r, action: "reject" })}>Tolak</button>}<button className="button secondary" onClick={() => setAction({ row: r, action: "confirm" })}><Check size={16} />Dana diterima</button></div></div>)}</section>}
            {isTreasurer && page === "Transaksi" && <section className="panel approval"><h2>Koreksi transaksi</h2><p>Pembatalan memerlukan alasan. Nilai awal dan riwayat tetap tersimpan; catat pengganti bila perlu.</p>{filtered.filter(r => r.status !== "Dibatalkan").map(r => <div className="approval-row" key={r.id}><span><strong>#{r.id} · {r.name}</strong><small>{r.category} · {rupiah(r.amount)}</small></span><button className="button secondary" onClick={() => setAction({ row: r, action: "reverse" })}>Batalkan dengan alasan</button></div>)}</section>}
          </>}
        <footer className="main-footer"><span><Building2 size={14} />KasDesa · Dikelola bersama, dipercaya bersama.</span><span>Data tersimpan di server. Perbarui untuk melihat perubahan terbaru.</span></footer>
      </main>
    </div>
    {dialog && <EntryDialog categories={categories} obligation={dialog === "entry" ? undefined : dialog} close={() => setDialog(null)} mutate={save} />}
    {action && <ActionDialog target={action} mutate={save} close={() => setAction(null)} />}
    {toast && <div className="toast" role="status"><Check size={18} /><span>{toast}</span><button className="icon-button" aria-label="Tutup pemberitahuan" onClick={() => setToast("")}><X size={16} /></button></div>}
  </div>;
}
