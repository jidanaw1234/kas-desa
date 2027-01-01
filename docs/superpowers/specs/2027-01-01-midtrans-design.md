# Pembayaran opsional dengan Midtrans Snap

KasDesa tetap dapat dijalankan tanpa merchant. Instansi yang mengaktifkan Snap memakai akun dan rekening sendiri. Web dan Android membuka checkout yang sama; hanya backend menyimpan Server Key. Demo memakai sandbox tanpa uang sungguhan.

## Pilihan integrasi

Gunakan checkout Snap yang dihosting Midtrans. Kerangka tanpa penyedia masih mengharuskan instansi menulis kode; checkout khusus per platform menambah dua implementasi. Pembayaran tunai tetap tersedia untuk tagihan yang belum memiliki proses pembayaran aktif.

## Kriteria penerimaan

Konfigurasi server mengendalikan ketersediaan fitur. Nominal dan pemilik tagihan berasal dari database. Kembali dari checkout tidak mengubah saldo. Hanya konfirmasi server yang cocok dengan pesanan, nominal, mata uang, dan status sukses yang melunasi tagihan. Notifikasi berulang tidak menggandakan saldo atau audit. Checkout yang belum pasti hasilnya tidak boleh membuka jalur penagihan kedua.
