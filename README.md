# KasDesa

Proyek portofolio pengelolaan kas desa dengan web Next.js dan aplikasi Android native (Kotlin, Jetpack Compose). Keduanya memakai API dan database SQLite yang sama.

**Alur demo:** warga mengajukan pembayaran ke bendahara. Tagihan berstatus **Menunggu** sampai bendahara mengonfirmasi penerimaan. Warga kemudian melihat status **Lunas** dan saldo kas diperbarui. Pembayaran online tidak tersedia.

[Unduh APK demo Android 8.0+](https://github.com/jidanaw1234/kas-desa/releases/tag/android-v1.0) · [Panduan menghubungkan APK ke backend lokal](android/README.md). Jalankan backend dengan data contoh sebelum masuk ke aplikasi.

## Menjalankan lokal

Memerlukan Node.js **22.13 atau lebih baru** dengan `node:sqlite`. Proyek ini diuji memakai Node.js 26.

```sh
npm ci
```

Salin `.env.example` ke `.env.local`, lalu:

```sh
npm run db:setup
npm run dev
```

Buka **http://localhost:3000**. `APP_ORIGIN` harus sama persis dengan alamat browser, tanpa garis miring penutup.
Untuk pengujian di ponsel melalui LAN, ubah `APP_ORIGIN` ke alamat LAN server, lalu gunakan alamat itu di semua browser.

### Akun awal

`db:setup` membuat satu bendahara (`bendahara`), dua warga contoh (`warga`, `warga2`), serta tagihan contoh Rp50.000.
Setiap akun mendapat kata sandi acak. Lihat **`.local/accounts.json`** pada komputer server.
File kredensial dan database diabaikan Git dan tidak disajikan ke browser.
Perintah setup tidak menimpa database yang sudah memiliki pengguna.

Data awal adalah data latihan, bukan catatan kas resmi. Jangan membagikan akun bendahara kepada warga.
Uji penerimaan pertama dapat meninggalkan transaksi yang dibatalkan beserta riwayat audit; transaksi tersebut tidak masuk saldo.

## Fitur terhubung

- Login dan logout dengan cookie HttpOnly, SameSite Strict, masa sesi 8 jam.
- Kata sandi di-hash memakai `node:crypto` scrypt. Database hanya menyimpan hash token sesi.
- Akses bendahara diperiksa server pada setiap mutasi, bukan berdasarkan tombol di frontend.
- Warga dapat melihat nama, nominal, kategori, tanggal, dan status pembayaran warga lain.
- Warga hanya dapat mengajukan pembayaran untuk tagihan milik akun sendiri.
- Bendahara mendaftarkan warga, menambah kategori, dan membuat tagihan per periode.
- Pembayaran melalui bendahara: pengajuan warga, konfirmasi penerimaan dana, atau penolakan dengan alasan.
- Bendahara dapat melunasi tagihan langsung jika warga datang tanpa pengajuan di aplikasi.
- Pencatatan pemasukan/pengeluaran lain, filter periode, grafik, serta ekspor CSV.
- Saldo hanya menghitung transaksi lunas; saldo dashboard mencakup semua periode.
- Koreksi melalui pembatalan beralasan. Nilai awal dan jejak audit tidak dihapus.
- Permintaan transaksi berulang dengan ID yang sama tidak menggandakan saldo.
- Tagihan aktif unik untuk kombinasi warga, kategori, dan periode.
- Database tetap tersimpan setelah refresh atau server dimulai ulang.

### Pembayaran online

**QRIS, transfer otomatis, dan e-wallet belum terintegrasi.** API menolak metode online dengan HTTP 503.
Frontend menampilkan pembayaran melalui bendahara, bukan QR palsu atau simulasi lunas.
Transfer yang sudah diterima di luar aplikasi dapat dicatat manual oleh bendahara.
Aktivasi online membutuhkan pilihan penyedia, akun merchant, kredensial server, dan implementasi webhook terverifikasi.

## API

Semua POST menggunakan JSON dan memerlukan header `Origin` yang cocok dengan `APP_ORIGIN`.
Selain login, semua endpoint membutuhkan cookie sesi.

| Metode | Endpoint | Akses / fungsi |
| --- | --- | --- |
| POST | `/api/auth/login` | Nama pengguna dan kata sandi |
| POST | `/api/auth/logout` | Mencabut sesi saat ini |
| GET | `/api/state` | Data transparansi; akun warga/audit lengkap hanya untuk bendahara |
| POST | `/api/users` | Bendahara: daftar akun warga |
| POST | `/api/categories` | Bendahara: tambah kategori |
| POST | `/api/obligations` | Bendahara: buat tagihan |
| POST | `/api/payments` | Warga: ajukan pembayaran tagihan sendiri |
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
