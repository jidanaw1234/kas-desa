"use client";
import { useState } from "react";
import { Tags } from "lucide-react";
import type { Category, Mutation, Transaction } from "../lib/data";
import { rupiah } from "../lib/ledger.mjs";

export function CategoryPanel({ categories, rows, isTreasurer, mutate }: { categories: Category[]; rows: Transaction[]; isTreasurer: boolean; mutate: Mutation }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <>
    {isTreasurer && <section className="panel category-form"><h2>Tambah kategori</h2><form onSubmit={async e => {
      e.preventDefault(); if (busy) return;
      const form = e.currentTarget;
      const input = Object.fromEntries(new FormData(form));
      setBusy(true); setError("");
      try { await mutate("categories", input); form.reset(); }
      catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan."); }
      finally { setBusy(false); }
    }}><label>Nama kategori<input name="name" required minLength={2} maxLength={60} /></label><label>Jenis<select name="type"><option>Pemasukan</option><option>Pengeluaran</option></select></label><button className="button primary" disabled={busy}>{busy ? "Menyimpan..." : "Tambah kategori"}</button></form>{error && <p className="form-error" role="alert">{error}</p>}</section>}
    <div className="category-grid">{(["Pemasukan", "Pengeluaran"] as const).map(type => <section className="panel" key={type}><div className="panel-heading"><div><h2>Kategori {type.toLowerCase()}</h2><p>Jumlah transaksi lunas dalam periode terpilih.</p></div><Tags size={20} /></div>{categories.filter(c => c.type === type).map(c => <div className="category-row" key={c.id}><span>{c.name}</span><strong>{rupiah(rows.filter(r => r.categoryId === c.id && r.status === "Lunas").reduce((a, r) => a + r.amount, 0))}</strong></div>)}</section>)}</div>
  </>;
}
