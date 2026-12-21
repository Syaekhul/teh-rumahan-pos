# POS Es Teh

Aplikasi kasir (Point of Sales) berbasis web untuk usaha es teh rumahan.

Aplikasi ini punya dua peran:

- **Owner**: melihat dashboard penjualan, mengelola produk, mencatat pengeluaran, melihat laporan dan riwayat transaksi, serta mengelola akun kasir.
- **Kasir**: mencatat penjualan (tunai atau QRIS), mencatat pengeluaran, melihat riwayat transaksinya sendiri, dan mengajukan koreksi ke owner.

## Teknologi

- [React 19](https://react.dev)
- [Vite 8](https://vite.dev)
- [Supabase](https://supabase.com) untuk login (Auth), database (Postgres dengan RLS), dan penyimpanan gambar produk (Storage)

## Cara Menjalankan

1. Pasang dependensi:

   ```bash
   npm install
   ```

2. Buat file `.env` di root proyek, lalu isi dengan data dari dashboard Supabase (Project Settings → API):

   ```env
   VITE_SUPABASE_URL=https://<project-id>.supabase.co
   VITE_SUPABASE_KEY=<publishable/anon key>
   ```

   Pakai **publishable/anon key**, jangan pernah memakai secret/service_role key di frontend. File `.env` tidak ikut masuk git.

3. Simpan gambar QRIS toko (QRIS statis dari GoPay Merchant) sebagai `public/qris-gopay.png`. Gambar ini tampil di layar kasir saat pelanggan memilih QRIS. Jika file belum ada, layar kasir menampilkan pengingat untuk menaruhnya.

4. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

## Skrip

| Perintah          | Fungsi                                           |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Menjalankan server pengembangan                  |
| `npm run build`   | Membuat build produksi ke folder `dist`          |
| `npm run lint`    | Memeriksa kode dengan ESLint                     |
| `npm run preview` | Menjalankan hasil build produksi secara lokal    |

## Database

Migrasi ada di `supabase/migrations/` dan dijalankan manual lewat Supabase Dashboard → SQL Editor, berurutan sesuai nama file. File `..._baseline.sql` hanya catatan skema awal, tidak perlu dijalankan.

## Pembayaran QRIS (statis)

1. Kasir memilih **QRIS**; layar menampilkan gambar QRIS toko dan nominal yang harus dibayar.
2. Pelanggan memindai dan memasukkan nominal tersebut.
3. Kasir mengecek notifikasi pembayaran masuk di aplikasi GoPay Merchant, lalu menekan **Sudah dibayar**.

## Alur Koreksi Transaksi

Kasir tidak bisa mengubah transaksi. Jika ada salah input:

1. Kasir membuka menu **Riwayat**, memilih transaksinya, lalu menekan **Ajukan koreksi**: isi alasan (5–500 karakter), total yang benar (opsional), dan foto bukti (opsional, PNG/JPG/WebP maks 5 MB; foto besar diperkecil otomatis).
2. Owner melihat pengajuan di **Riwayat → Pengajuan Koreksi** (titik merah di menu Riwayat menandakan ada pengajuan yang menunggu).
3. Owner bisa **Edit transaksi** (ubah item, jumlah, harga, metode bayar), **Batalkan transaksi**, atau **Tolak** pengajuan. Setiap pilihan wajib diberi catatan.
4. Kasir melihat status pengajuannya (Menunggu / Disetujui / Ditolak) beserta catatan owner di menu Riwayat.

Owner juga bisa mengedit atau membatalkan transaksi langsung dari tab **Transaksi**. Setiap perubahan tercatat di tabel `transaction_edits` (siapa, kapan, data sebelum dan sesudah, catatan) dan bisa dilihat lewat **Riwayat perubahan** di transaksi yang bertanda **Dikoreksi**. Dashboard dan Laporan otomatis memakai angka yang sudah dikoreksi.
