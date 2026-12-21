# POS Es Teh

Aplikasi kasir (Point of Sales) berbasis web untuk usaha es teh rumahan. Bisa dipasang di HP seperti aplikasi biasa (PWA). Proyek ini dikembangkan untuk keperluan pribadi.

Aplikasi ini punya dua peran:

- **Owner**: melihat dashboard penjualan, mengelola produk, mencatat pengeluaran, melihat laporan dan riwayat transaksi, memproses pengajuan koreksi, serta mengelola akun kasir.
- **Kasir**: mencatat penjualan (tunai atau QRIS), mencatat pengeluaran, melihat riwayat transaksinya sendiri, dan mengajukan koreksi ke owner.

## Teknologi

- [React 19](https://react.dev) dan [Vite 8](https://vite.dev)
- [Supabase](https://supabase.com) untuk login (Auth), database (Postgres dengan RLS), penyimpanan gambar (Storage), dan Edge Function
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app) untuk PWA, [Vitest](https://vitest.dev) untuk unit test

## Fitur Utama

- **Manajemen Akses**: Terdiri dari dua peran pengguna (Owner dan Kasir).
- **Verifikasi OTP**: Pengamanan login untuk akun kasir baru menggunakan kode OTP via email.
- **Halaman Kasir**: Sistem pencatatan pesanan (keranjang), checkout (Tunai & QRIS/Transfer), cetak struk transaksi, dan pencatatan pengeluaran harian.
- **Halaman Owner**: Dashboard analitik pendapatan, manajemen produk (tambah/edit/hapus), riwayat transaksi, laporan harian/bulanan yang dapat dicetak menjadi PDF, serta manajemen akun pengguna.

## Menjalankan di Komputer

1. Clone repositori lalu masuk ke foldernya:

   ```bash
   git clone https://github.com/Syaekhul/teh-rumahan-pos.git
   cd teh-rumahan-pos
   ```

2. Pasang dependensi:

   ```bash
   npm install
   ```

3. Salin `.env.example` menjadi `.env`, lalu isi dengan data dari Supabase Dashboard → **Project Settings → API**:

   ```env
   VITE_SUPABASE_URL=https://<project-id>.supabase.co
   VITE_SUPABASE_KEY=<publishable/anon key>
   ```

   Pakai **publishable/anon key**, jangan pernah memakai secret/service_role key di frontend. File `.env` tidak ikut masuk git. Jika variabel ini kosong, aplikasi menampilkan pesan error yang menjelaskannya.

4. Simpan gambar QRIS toko (lihat [Gambar QRIS](#gambar-qris)).

5. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

## Skrip

| Perintah             | Fungsi                                        |
| -------------------- | --------------------------------------------- |
| `npm run dev`        | Menjalankan server pengembangan               |
| `npm run build`      | Membuat build produksi ke folder `dist`       |
| `npm run preview`    | Menjalankan hasil build produksi secara lokal |
| `npm run lint`       | Memeriksa kode dengan ESLint                  |
| `npm test`           | Menjalankan unit test sekali                  |
| `npm run test:watch` | Menjalankan unit test terus-menerus saat kode berubah |

Sebelum deploy, pastikan ketiganya lulus:

```bash
npm run lint
npm test
npm run build
```

## Menyiapkan Supabase

### 1. Migrasi database

Semua migrasi ada di `supabase/migrations/`. Jalankan **manual** lewat Supabase Dashboard → **SQL Editor**: buka file, salin seluruh isinya, tempel, lalu **Run**. Urutannya:

| Urutan | File | Isi |
| ------ | ---- | --- |
| – | `20261221000000_baseline.sql` | **Jangan dijalankan.** Hanya catatan skema awal. |
| 1 | `20261221010000_tahap1_keamanan.sql` | Status aktif akun, RLS diperketat, storage produk |
| 2 | `20261221020000_tahap2_integritas.sql` | Validasi data, indeks, fungsi `create_transaction` |
| 3 | `20261221030000_tahap3_laporan.sql` | Fungsi laporan `get_report` (WIB) |
| 4 | `20261221040000_tahap5_koreksi.sql` | Pengajuan koreksi, audit perubahan, bucket `corrections` |

Semua migrasi aman dijalankan ulang. Cara rollback tertulis di bagian atas tiap file.

### 2. Edge Function `kelola-kasir`

Dipakai halaman **Akun** untuk membuat dan menonaktifkan kasir. Cara deploy ada di [`supabase/functions/kelola-kasir/README.md`](supabase/functions/kelola-kasir/README.md). Biarkan **Verify JWT** tetap aktif, lalu matikan pendaftaran publik: **Authentication → Sign In / Providers →** nonaktifkan **Allow new users to sign up**.

### 3. Akun owner pertama

1. Dashboard → **Authentication → Users → Add user → Create new user**, isi email dan password, centang **Auto Confirm User**.
2. Di SQL Editor, ganti `NAMA OWNER` dan `EMAIL_OWNER`, lalu jalankan:

   ```sql
   insert into public.profiles (id, name, role)
   select id, 'NAMA OWNER', 'owner' from auth.users where email = 'EMAIL_OWNER'
   on conflict (id) do update set role = 'owner', is_active = true;
   ```

3. Login sebagai owner, lalu buat akun kasir dari menu **Akun**.

## Gambar QRIS

Simpan gambar QRIS statis toko dari GoPay Merchant sebagai `public/qris-gopay.png`. Gambar ini tampil di layar kasir saat pelanggan memilih QRIS; jika belum ada, layar kasir menampilkan pengingat.

Perkecil dulu gambarnya (misalnya lebar 800 px, ukuran di bawah 300 KB, bisa lewat [Squoosh](https://squoosh.app)) supaya cepat tampil di HP. Gambar QRIS memang untuk dipindai publik, jadi aman ikut ter-deploy.

## Deploy ke Vercel

1. Upload proyek ke GitHub (file `.env` tidak ikut, itu memang benar).
2. Buka [vercel.com](https://vercel.com) → **Add New → Project** → pilih repository GitHub ini → **Import**.
3. **Framework Preset**: Vite (biasanya terdeteksi otomatis). Build command `npm run build`, output `dist` (sudah diatur di `vercel.json`).
4. Buka **Environment Variables**, tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_KEY` (nilai yang sama dengan `.env`), lalu **Deploy**.
5. Setelah selesai, catat domainnya (misalnya `https://pos-es-teh.vercel.app`).
6. Di Supabase Dashboard → **Authentication → URL Configuration**:
   - **Site URL**: domain Vercel tadi.
   - **Redirect URLs**: tambahkan domain Vercel (misalnya `https://pos-es-teh.vercel.app/**`) dan `http://localhost:5173/**` untuk pengembangan.
7. Buka domainnya, login, lalu coba satu transaksi.

Setiap kali kamu push ke GitHub, Vercel otomatis membangun dan men-deploy ulang. Jika mengubah Environment Variables, lakukan **Redeploy** agar nilainya terpakai.

`vercel.json` sudah berisi:

- Rewrite semua rute ke `index.html` (aplikasi satu halaman).
- Cache panjang untuk `/assets/*` (nama file berisi hash), dan `no-cache` untuk `index.html`, service worker, dan manifest supaya versi baru cepat sampai.
- Header keamanan: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Strict-Transport-Security`, dan `Content-Security-Policy`.

Content-Security-Policy hanya mengizinkan: script dari domain aplikasi sendiri; style dari aplikasi sendiri dan Google Fonts (`fonts.googleapis.com`); font dari `fonts.gstatic.com`; gambar dari aplikasi sendiri, `data:`, `blob:`, dan `*.supabase.co`; koneksi ke `*.supabase.co` (HTTPS dan WebSocket) dan Google Fonts. Jika nanti menambah layanan luar lain (misalnya analitik), domainnya harus ditambahkan ke CSP di `vercel.json` dan `public/_headers`.

### Catatan paket gratis Vercel

Paket **Hobby** (gratis) Vercel ditujukan untuk penggunaan pribadi/non-komersial. Karena aplikasi ini dipakai untuk usaha, pertimbangkan alternatif gratis yang mengizinkan penggunaan komersial:

- **Netlify** (paket Free) atau **Cloudflare Pages**: hubungkan repository GitHub, build command `npm run build`, output `dist`, isi Environment Variables yang sama. File `public/_headers` dan `public/_redirects` sudah disiapkan dengan pengaturan yang setara dengan `vercel.json`.
- Jangan lupa memperbarui **Site URL / Redirect URLs** di Supabase jika domainnya berubah.

## Memasang di HP (PWA)

- **Android (Chrome)**: buka domain aplikasi → menu ⋮ → **Install app / Tambahkan ke layar utama**.
- **iPhone/iPad (Safari)**: buka domain aplikasi → tombol **Bagikan** → **Tambahkan ke Layar Utama**.

Yang disimpan offline hanya tampilan aplikasi (HTML, JS, CSS, ikon). Data transaksi **selalu** diambil langsung dari Supabase dan tidak pernah di-cache, jadi transaksi tetap butuh internet. Saat ada versi baru, muncul pemberitahuan **Versi baru tersedia** dengan tombol **Muat ulang**; aplikasi tidak memuat ulang sendiri supaya transaksi yang sedang berjalan tidak terganggu.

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

## Backup Data

Paket gratis Supabase **tidak** punya Point-in-Time Recovery, dan backup harian otomatis hanya tersedia di paket berbayar. Buat backup sendiri secara rutin (misalnya tiap akhir minggu dan setelah tutup buku bulanan):

- **Cara mudah**: Supabase Dashboard → **Table Editor** → pilih tabel (`transactions`, `transaction_items`, `expenses`, `products`, `profiles`, `correction_requests`, `transaction_edits`) → **Export → CSV**. Simpan di Google Drive atau tempat aman lain.
- **Cara lengkap** (butuh PostgreSQL client terpasang): ambil connection string dari **Project Settings → Database → Connection string**, lalu:

  ```bash
  pg_dump "<connection-string>" --schema=public --no-owner -f backup-YYYY-MM-DD.sql
  ```

  Jangan simpan connection string (berisi password database) di repository.

## Lingkungan Uji (opsional)

Untuk mencoba perubahan tanpa mengganggu data toko, buat **project Supabase kedua** (gratis) sebagai staging. Jalankan migrasi yang sama di sana, isi `.env` lokal (atau Environment Variables Preview di Vercel) dengan URL dan key project staging, dan pakai project utama hanya untuk produksi.
