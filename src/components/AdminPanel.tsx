"use client";
import { useState } from "react";
import type { AppState, Mutation } from "../lib/data";
import { localDate } from "../lib/data";

export function AdminPanel({ data, mutate }: { data: AppState; mutate: Mutation }) {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent<HTMLFormElement>, path: string) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values: Record<string, unknown> = Object.fromEntries(new FormData(form));
    if (path === "obligations") for (const key of ["userId", "categoryId", "amount"]) values[key] = Number(values[key]);
    setBusy(path); setMessage(""); setError("");
    try { await mutate(path, values); form.reset(); setMessage(path === "users" ? "Akun warga berhasil dibuat. Sampaikan kredensial langsung kepada warga." : "Tagihan berhasil dibuat."); }
    catch (e) { setError(e instanceof Error ? e.message : "Gagal menyimpan."); }
    finally { setBusy(""); }
  };
  return <>
    {message && <p role="status" className="success-message">{message}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="admin-grid">
      <section className="panel admin-form"><h2>Daftarkan warga</h2><p>Akun baru hanya memiliki akses warga.</p><form onSubmit={e => submit(e, "users")}>
        <label>Nama lengkap<input name="name" required minLength={2} maxLength={100} /></label>
        <label>Nama pengguna<input name="username" required minLength={3} maxLength={40} pattern="[a-z0-9._\-]+" autoCapitalize="none" autoComplete="off" /></label>
        <label>Kata sandi awal<input name="password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label>
        <button className="button primary" disabled={!!busy}>{busy === "users" ? "Menyimpan..." : "Buat akun warga"}</button>
      </form></section>
      <section className="panel admin-form"><h2>Buat tagihan warga</h2><p>Satu tagihan per warga, kategori, dan periode.</p><form onSubmit={e => submit(e, "obligations")}>
        <label>Warga<select name="userId" required defaultValue=""><option value="" disabled>Pilih warga</option>{data.users.filter(u => u.role === "Warga").map(u => <option key={u.id} value={u.id}>{u.name} (@{u.username})</option>)}</select></label>
        <label>Kategori<select name="categoryId" required>{data.categories.filter(c => c.type === "Pemasukan").map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="form-grid"><label>Periode<input name="period" type="month" defaultValue={localDate().slice(0, 7)} min="2000-01" max="2100-12" required /></label><label>Nominal (Rp)<input name="amount" type="number" min="1" max="100000000000" step="1" required /></label></div>
        <button className="button primary" disabled={!!busy}>{busy === "obligations" ? "Menyimpan..." : "Buat tagihan"}</button>
      </form></section>
    </div>
    <section className="panel residents-panel"><div className="panel-heading"><div><h2>Akun terdaftar</h2><p>{data.users.length} akun tersimpan.</p></div></div><div className="table-scroll"><table><thead><tr><th>Nama</th><th>Nama pengguna</th><th>Peran</th></tr></thead><tbody>{data.users.map(user => <tr key={user.id}><td>{user.name}</td><td>{user.username}</td><td>{user.role}</td></tr>)}</tbody></table></div></section>
  </>;
}
