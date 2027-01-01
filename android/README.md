# KasDesa Android

Project Android native berbasis Kotlin dan Jetpack Compose.
Package aplikasi: `id.desa.kasdesa`; minimum Android 8.0 (API 26).

## Pengembangan

Buka folder `android` di Android Studio dan gunakan Android SDK lokal.
Build debug membutuhkan koneksi internet untuk mengunduh dependensi Gradle.

Backend KasDesa pada komputer dipakai untuk pengujian lokal. Jalankan backend
di `127.0.0.1:3000`, hubungkan perangkat melalui USB debugging, lalu jalankan:

```sh
adb reverse tcp:3000 tcp:3000
```

Gunakan hanya data dan akun contoh. HTTP lokal bukan untuk data keuangan nyata.
APK publik membutuhkan backend HTTPS dan pengujian keamanan sebelum digunakan.
Pada layar masuk, ketuk **Server** untuk mengganti koneksi USB dengan origin
HTTPS milik desa. Nilainya harus cocok dengan `APP_ORIGIN` pada backend.
HTTP hanya diizinkan untuk localhost melalui USB, bukan untuk Wi-Fi.
Sejak versi 1.1, tombol **Bayar online** muncul bila backend mengaktifkan Midtrans. Lihat [panduan sandbox](../README.md#pembayaran-online-opsional-midtrans-snap). Server Key tidak diperlukan di Android.
