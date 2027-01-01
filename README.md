# KasDesa

Proyek portofolio pengelolaan kas desa dengan web Next.js dan aplikasi Android native (Kotlin, Jetpack Compose). Keduanya memakai API dan database SQLite yang sama.

**Alur demo:** warga mengajukan pembayaran ke bendahara. Tagihan berstatus **Menunggu** sampai bendahara mengonfirmasi penerimaan. Warga kemudian melihat status **Lunas** dan saldo kas diperbarui. Midtrans Snap bersifat opsional dan nonaktif secara default.

[Unduh APK Android 1.1 (prarilis)](https://github.com/jidanaw1234/kas-desa/releases/tag/android-v1.1-preview) · [Panduan menghubungkan APK ke backend lokal](android/README.md). Jalankan backend dengan data contoh sebelum masuk ke aplikasi.

## Menjalankan lokal

### Pembayaran online opsional (Midtrans Snap)

Tanpa konfigurasi, warga membayar melalui bendahara. Untuk mencoba checkout tanpa uang sungguhan:

1. Siapkan akun **Midtrans Sandbox** dan backend uji dengan URL HTTPS publik. Atur `APP_ORIGIN` ke origin tersebut.
2. Di `.env.local` server, atur `MIDTRANS_MODE=sandbox` dan `MIDTRANS_SERVER_KEY` ke **Server Key sandbox**. Mulai ulang backend. Jangan masukkan kunci ke GitHub, browser, atau APK.
3. Atur **Payment Notification URL** merchant ke `https://DOMAIN-ANDA/api/payments/midtrans/notification`. Gunakan URL backend yang sama di pengaturan Server Android (versi 1.1 atau lebih baru).
4. Masuk sebagai warga, buka tagihan **Belum bayar**, pilih **Bayar online**, dan bayar dengan simulator sandbox. Pastikan status menjadi **Lunas**, saldo bertambah sekali, dan tidak ada konfirmasi tunai untuk tagihan tersebut.

Opsi produksi memerlukan approval merchant, backend HTTPS, dan Server Key produksi. Gunakan database terpisah untuk sandbox dan produksi. Jangan ganti mode/kunci saat masih ada pesanan terbuka. Biaya merchant dan pencairan ke bank tidak direkonsiliasi oleh aplikasi; saldo kas mencatat nominal bruto.

Jika checkout terputus, pilih **Lanjutkan pembayaran** untuk memeriksa status dengan nomor pesanan yang sama. Jangan buat tagihan pengganti. Jika status masih tidak jelas, cocokkan nomor pesanan pada audit dengan dashboard merchant dan kirim ulang notifikasi. Status **Lunas** tidak berasal dari redirect browser. Pengembalian dana terverifikasi dibukukan sebagai pengeluaran tersendiri; tindakan refund dilakukan di Midtrans.

### Backend lokal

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

Pada checkout Snap, kanal pembayaran mengikuti pengaturan merchant. KasDesa tidak menyimpan detail alat pembayaran.
Transfer yang sudah diterima di luar aplikasi dapat dicatat manual oleh bendahara.
Alur provider diuji menggunakan respons simulasi dalam tes otomatis. Uji sandbox merchant diperlukan sebelum penggunaan nyata.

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
