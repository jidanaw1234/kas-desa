"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Mutation, Transaction } from "../lib/data";
import { rupiah } from "../lib/ledger.mjs";

export type FinancialAction = { row: Transaction; action: "confirm" | "reject" | "reverse" };
export function ActionDialog({ target, mutate, close }: { target: FinancialAction; mutate: Mutation; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  const title = { confirm: "Konfirmasi penerimaan dana", reject: "Tolak pengajuan pembayaran", reverse: "Batalkan transaksi" }[target.action];
  return <dialog ref={ref} aria-labelledby="action-title" onCancel={e => { if (busy) e.preventDefault(); else close(); }}>
    <div className="dialog-head"><h2 id="action-title">{title}</h2><button className="icon-button" disabled={busy} onClick={close} aria-label="Tutup"><X size={20} /></button></div>
    <div className="payment-summary"><span>{target.row.name} · {target.row.category}</span><strong>{rupiah(target.row.amount)}</strong></div>
    <form onSubmit={async e => {
      e.preventDefault(); if (busy) return;
      const data = new FormData(e.currentTarget); setBusy(true); setError("");
      try { await mutate(`transactions/${target.row.id}/${target.action}`, { reason: data.get("reason") }); close(); }
      catch (e) { setError(e instanceof Error ? e.message : "Aksi gagal."); }
      finally { setBusy(false); }
    }}>
      {target.action === "confirm" ? <label className="checkbox-label"><input type="checkbox" required />Saya sudah menerima dana sesuai nominal tagihan.</label> : <>
        <p className="muted">{target.action === "reverse" ? "Transaksi tetap tersimpan dalam riwayat, tetapi tidak lagi masuk saldo. Catat transaksi pengganti jika diperlukan." : "Status tagihan kembali menjadi belum bayar. Warga dapat mengajukan ulang."}</p>
        <label>Alasan<textarea name="reason" minLength={5} maxLength={500} required rows={3} /></label>
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" disabled={busy} onClick={close}>Kembali</button><button className="button primary" disabled={busy}>{busy ? "Menyimpan..." : title}</button></div>
    </form>
  </dialog>;
}
