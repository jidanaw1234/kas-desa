"use client";
import { useState } from "react";
import { Building2, ShieldCheck, ArrowRight } from "lucide-react";

export function LoginForm({ login }: { login: (username: string, password: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <main className="login-page">
    <section className="login-intro"><div className="brand"><span className="brand-symbol"><Building2 size={24} /></span>kas<span>desa</span>.</div><div><span className="eyebrow">TRANSPARAN BERSAMA</span><h1>Kas desa terbuka.<br />Kepercayaan terjaga.</h1><p>Lihat kontribusi warga, pantau penggunaan dana, dan kelola kas desa dalam satu tempat.</p></div><span><ShieldCheck size={18} />Akses sesuai akun warga dan bendahara.</span></section>
    <section className="login-card"><h2>Masuk ke KasDesa</h2><p>Gunakan akun yang diberikan oleh bendahara desa.</p>
      <form onSubmit={async e => {
        e.preventDefault();
        if (busy) return;
        const form = new FormData(e.currentTarget);
        setBusy(true); setError("");
        try { await login(String(form.get("username")), String(form.get("password"))); }
        catch (err) { setError(err instanceof Error ? err.message : "Gagal masuk."); }
        finally { setBusy(false); }
      }}>
        <label>Nama pengguna<input name="username" autoComplete="username" required minLength={3} maxLength={40} autoCapitalize="none" placeholder="Nama pengguna Anda" /></label>
        <label>Kata sandi<input name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Masukkan kata sandi" /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? "Memeriksa akun..." : "Masuk"}<ArrowRight size={16} /></button>
      </form>
      <p className="login-help">Belum punya akun? Hubungi bendahara desa. Peran ditentukan oleh akun, bukan pilihan di halaman.</p>
    </section>
  </main>;
}
