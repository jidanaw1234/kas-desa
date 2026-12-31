"use client";
import { useEffect, useRef, useState } from "react";
import { X, ShieldCheck } from "lucide-react";
import { localDate, periodLabel, type Category, type Transaction, type Mutation } from "../lib/data";
import { rupiah } from "../lib/ledger.mjs";

export function EntryDialog({ categories, obligation, close, mutate }: {
  categories: Category[]; obligation?: Transaction; close: () => void; mutate: Mutation;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const requestId = useRef("");
  const [type, setType] = useState<"Pemasukan" | "Pengeluaran">("Pemasukan");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { requestId.current = crypto.randomUUID(); ref.current?.showModal(); }, []);
  return <dialog ref={ref} onCancel={e => { if (busy) e.preventDefault(); else close(); }} aria-labelledby="dialog-title">
    <div className="dialog-head"><div><span className="eyebrow">KAS DESA</span><h2 id="dialog-title">{obligation ? "Bayar melalui bendahara" : "Catat transaksi baru"}</h2></div><button disabled={busy} className="icon-button" aria-label="Tutup" onClick={close}><X size={20} /></button></div>
    <form onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      const data = new FormData(e.currentTarget);
      setBusy(true); setError("");
      try {
        if (obligation) await mutate("payments", { id: obligation.id, method: "Bendahara" });
        else await mutate("transactions", {
          name: String(data.get("name")).trim(), date: data.get("date"),
          categoryId: Number(data.get("categoryId")), amount: Number(data.get("amount")),
          method: data.get("method"), requestId: requestId.current,
        });
        close();
      } catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan."); }
      finally { setBusy(false); }
    }}>
      {obligation ? <>
        <div className="payment-summary"><span>{obligation.category} · {periodLabel(obligation.period!)}</span><strong>{rupiah(obligation.amount)}</strong><small>Atas nama {obligation.name}</small></div>
        <div className="notice"><ShieldCheck size={20} /><span>Serahkan pembayaran ke bendahara. Status berubah menjadi menunggu, lalu lunas setelah bendahara mengonfirmasi penerimaan dana.</span></div>
        <p className="muted payment-note">QRIS, transfer otomatis, dan e-wallet belum tersedia. Nominal tagihan ditentukan server.</p>
      </> : <>
        <div className="form-grid"><label>Jenis transaksi<select value={type} onChange={e => setType(e.target.value as typeof type)}><option>Pemasukan</option><option>Pengeluaran</option></select></label>
          <label>Kategori<select name="categoryId" key={type} required>{categories.filter(c => c.type === type).map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label></div>
        <label>Nama / keterangan<input name="name" required maxLength={100} pattern=".*\S.*" placeholder="Contoh: Donasi pembangunan balai desa" /></label>
        <div className="form-grid"><label>Nominal (Rp)<input name="amount" type="number" min="1" max="100000000000" step="1" required placeholder="50000" /></label><label>Tanggal<input name="date" type="date" min="2000-01-01" max="2100-12-31" required defaultValue={localDate()} /></label></div>
        <label>Metode<select name="method"><option>Tunai</option><option>Transfer</option><option>Bendahara</option></select></label>
        <p className="muted">Catat hanya dana yang sudah diterima atau dikeluarkan. Untuk melunasi tagihan warga, gunakan konfirmasi tagihan agar tidak tercatat dua kali.</p>
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button disabled={busy} type="button" className="button secondary" onClick={close}>Batal</button><button disabled={busy} className="button primary" type="submit">{busy ? "Menyimpan..." : obligation ? "Ajukan pembayaran" : "Simpan transaksi"}</button></div>
    </form>
  </dialog>;
}
