# KasDesa

KasDesa adalah proyek portofolio untuk transparansi kas dan tagihan warga. Proyek mencakup web Next.js dan aplikasi Android native Kotlin/Jetpack Compose. Kedua klien memakai API dan database SQLite yang sama.

Warga dapat melihat transaksi, mengajukan pembayaran, dan melihat status tagihan. Bendahara mengelola warga dan tagihan, mencatat transaksi, serta mengonfirmasi pembayaran. Midtrans Snap opsional dan nonaktif secara default. Pembayaran online hanya dianggap lunas setelah server memverifikasi status Midtrans; pembayaran tunai tetap tersedia.

> **Demo portofolio, bukan layanan kas resmi.** Integrasi Midtrans sudah memiliki tes otomatis dengan provider simulasi, tetapi belum diuji dengan akun merchant sandbox atau pembayaran sungguhan.

[Unduh APK Android 1.1 (prarilis)](https://github.com/jidanaw1234/kas-desa/releases/tag/android-v1.1-preview) · [Panduan Android](android/README.md)

## Fitur

- Web dan Android native berbagi API dan SQLite.
- Login warga/bendahara; pemeriksaan peran dan kepemilikan dilakukan server.
- Tagihan per periode, pembayaran bendahara, kategori pemasukan/pengeluaran, dan audit.
- Filter transaksi, ringkasan saldo, grafik web, dan ekspor CSV.
- Midtrans Snap opsional: checkout terhosting, verifikasi status sisi server, serta pencegahan pelunasan ganda.

## Menjalankan lokal

Memerlukan Node.js **22.13 atau lebih baru** dengan `node:sqlite`.

```sh
npm ci
cp .env.example .env.local
npm run db:setup
npm run dev
```

Buka `http://localhost:3000`. `APP_ORIGIN` harus sama persis dengan alamat browser, tanpa garis miring penutup.
Perintah setup tidak menimpa database yang sudah memiliki pengguna.

### Akun demo

Setup membuat akun bendahara `bendahara`, akun warga `warga` dan `warga2`, serta tagihan Rp50.000 untuk setiap warga. Setiap akun mendapat kata sandi acak; lihat `.local/accounts.json` di komputer server.

Kredensial dan database diabaikan Git. Data ini hanya untuk latihan, bukan catatan kas resmi. Jangan bagikan akun bendahara.

### APK Android

APK 1.1 berstatus prarilis. Jalankan backend dahulu. Untuk uji USB, hubungkan perangkat dengan ADB lalu jalankan `adb reverse tcp:3000 tcp:3000`. Lihat [panduan Android](android/README.md). Akses tanpa USB membutuhkan backend HTTPS yang dapat dijangkau perangkat.

## Pembayaran online opsional (Midtrans Snap)

Tanpa konfigurasi, warga membayar melalui bendahara. Untuk uji sandbox tanpa uang sungguhan:

1. Siapkan akun Midtrans Sandbox dan backend uji yang dapat dijangkau melalui HTTPS publik. Set `APP_ORIGIN` ke origin backend tersebut.
2. Di `.env.local` server, set `MIDTRANS_MODE=sandbox` dan `MIDTRANS_SERVER_KEY` ke Server Key sandbox. Mulai ulang backend. Jangan commit kunci atau memasukkannya ke browser dan APK.
3. Atur **Payment Notification URL** merchant ke `https://DOMAIN-ANDA/api/payments/midtrans/notification`. Masukkan origin backend HTTPS yang sama di pengaturan Server Android.
4. Masuk sebagai warga, pilih **Bayar online**, dan selesaikan pembayaran di sandbox. Kembali ke aplikasi dan periksa status serta saldo.

Checkout menggunakan Server Key di backend. Redirect browser tidak menandai tagihan lunas; server memeriksa pesanan, nominal, mata uang, dan status Midtrans. Tagihan online yang menunggu tidak dapat dilunasi lewat jalur tunai. Checkout yang sama bisa dilanjutkan setelah aplikasi kembali aktif.

Setelan produksi memerlukan persetujuan merchant, backend HTTPS, dan Server Key produksi. Pisahkan database sandbox dan produksi. Jangan mengganti mode atau kunci saat pesanan masih terbuka. Refund dilakukan di Midtrans dan refund terverifikasi dicatat sebagai pengeluaran. Saldo mencatat nominal bruto; biaya merchant dan pencairan bank tidak direkonsiliasi aplikasi.

## API

Endpoint aplikasi menerima JSON. POST aplikasi memakai header `Origin` yang cocok dengan `APP_ORIGIN` dan membutuhkan sesi selain login. Notifikasi Midtrans tidak memakai sesi browser; backend memvalidasi signature lalu memeriksa status pesanan melalui API Midtrans.

| Metode | Endpoint | Akses / fungsi |
| --- | --- | --- |
| POST | `/api/auth/login` | Nama pengguna dan kata sandi |
| POST | `/api/auth/logout` | Mencabut sesi saat ini |
| GET | `/api/state` | Data transparansi; akun warga/audit lengkap hanya untuk bendahara |
| POST | `/api/users` | Bendahara: daftar akun warga |
| POST | `/api/categories` | Bendahara: tambah kategori |
| POST | `/api/obligations` | Bendahara: buat tagihan |
| POST | `/api/payments` | Warga: ajukan pembayaran tagihan sendiri |
| POST | `/api/payments/checkout` | Warga: buat atau lanjutkan checkout Midtrans jika aktif |
| POST | `/api/payments/midtrans/notification` | Midtrans: verifikasi dan rekonsiliasi notifikasi |
| POST | `/api/transactions` | Bendahara: catat dana diterima/dikeluarkan |
| POST | `/api/transactions/:id/confirm` | Bendahara: konfirmasi penerimaan |
| POST | `/api/transactions/:id/reject` | Bendahara: tolak pengajuan dengan alasan |
| POST | `/api/transactions/:id/reverse` | Bendahara: batalkan dengan alasan |

Tidak ada endpoint penghapusan transaksi atau endpoint publik untuk menjadi bendahara.
Nominal pembayaran warga selalu dibaca dari database, bukan dipercaya dari browser.

## Pemeriksaan

```sh
npm test
npm run build
npm run typecheck
npm audit --omit=dev
```

Tes backend memakai database terisolasi dan mencakup otorisasi, kepemilikan tagihan, validasi,
pencegahan duplikasi, saldo, pembatalan, audit, persistensi, sesi, pembatasan login, serta CSRF.
Tes Midtrans memakai provider simulasi, bukan koneksi ke akun merchant sandbox.

## Penyimpanan dan deployment

- `data/kasdesa.sqlite`: data utama; SQLite menggunakan WAL.
- `.local/accounts.json`: kredensial awal untuk pengujian lokal. Simpan secara privat.
- `.env.local`: konfigurasi komputer, tidak masuk Git.
- Jalankan satu aplikasi Node.js pada server dengan disk persisten. Database ini **bukan** untuk filesystem sementara/serverless.
- Untuk deployment beberapa instance, migrasikan penyimpanan dan rate limit ke database bersama, misalnya PostgreSQL.
- Di produksi, isi `APP_ORIGIN=https://alamat-desa.example` dan `COOKIE_SECURE=true`; gunakan HTTPS.
- Atur HTTPS/HSTS pada reverse proxy, batasi akses file database dan kredensial ke akun server.
- Backup: hentikan aplikasi, lalu salin direktori `data` beserta file SQLite/WAL/SHM yang ada. Jangan menyalin database aktif secara sembarang.
- Uji pemulihan backup sebelum menyimpan data keuangan resmi.
- Data awal, nama desa, dan akun contoh perlu disesuaikan sebelum digunakan secara operasional.
- Pembaruan data terjadi setelah aksi, saat tab kembali aktif, atau melalui tombol perbarui; bukan push real-time.

Font Google opsional; browser memakai font sistem bila font eksternal tidak tersedia.
