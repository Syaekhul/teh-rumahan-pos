# Edge Function `kelola-kasir`

Fungsi ini dipakai halaman **Akun** (owner) untuk:

- **Membuat akun kasir** (`action: "create"`): membuat akun login yang langsung terverifikasi beserta profil kasirnya.
- **Mengaktifkan / menonaktifkan kasir** (`action: "set_active"`): mengubah `profiles.is_active` dan memblokir/membuka akses login kasir tersebut.

Hanya owner yang aktif yang boleh memanggil fungsi ini. Pembuatan akun dipindah ke sini karena pendaftaran publik (sign up) di Supabase akan dimatikan.

## Cara deploy

### Lewat Dashboard (tanpa install apa pun)

1. Buka Supabase Dashboard → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Isi nama fungsi: `kelola-kasir`.
3. Hapus isi contoh, lalu tempel seluruh isi file `index.ts`.
4. Klik **Deploy function**.
5. Biarkan pengaturan **Verify JWT** tetap **aktif**. Aplikasi memanggil fungsi ini lewat `supabase.functions.invoke` saat owner sudah login, jadi token login owner ikut terkirim dan lolos pemeriksaan.

### Lewat CLI

```bash
npx supabase login
npx supabase functions deploy kelola-kasir --project-ref vqpxyqkvkbvssvqkycoy
```

## Kunci admin

Fungsi ini butuh kunci admin agar bisa membuat akun. Kunci diambil otomatis dari secret bawaan Supabase, dengan urutan:

1. `SUPABASE_SECRET_KEYS` (secret key baru, format `sb_secret_...`), disediakan otomatis.
2. `SUPABASE_SECRET_KEY`, jika kamu menambahkannya sendiri di **Edge Functions → Secrets**.
3. `SUPABASE_SERVICE_ROLE_KEY` (kunci lama/legacy), disediakan otomatis.

Biasanya kamu **tidak perlu** mengatur apa pun. Jangan pernah menaruh kunci admin di file `.env` aplikasi atau di kode frontend.

## Setelah deploy

Matikan pendaftaran publik: Dashboard → **Authentication** → **Sign In / Providers** → nonaktifkan **Allow new users to sign up**. Akun kasir baru tetap bisa dibuat dari halaman Akun lewat fungsi ini.
