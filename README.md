# POS Es Teh

Aplikasi kasir (Point of Sales) berbasis web untuk usaha es teh rumahan.

Aplikasi ini punya dua peran:

- **Owner**: melihat dashboard penjualan, mengelola produk, mencatat pengeluaran, melihat laporan dan riwayat transaksi, serta mengelola akun kasir.
- **Kasir**: mencatat penjualan (tunai atau QRIS) dan mencatat pengeluaran.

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

3. Jalankan server pengembangan:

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
