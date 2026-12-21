-- =====================================================================
-- Tahap 1: menutup celah keamanan RLS, storage, dan role
-- ---------------------------------------------------------------------
-- Jalankan sekali lewat Supabase Dashboard > SQL Editor. Aman dijalankan
-- ulang (memakai IF EXISTS / IF NOT EXISTS / CREATE OR REPLACE).
--
-- Yang diubah file ini:
-- 1. profiles: kolom baru is_active (default true).
-- 2. get_my_role(): search_path dikunci, hanya mengembalikan role untuk
--    profil yang aktif, tidak bisa dipanggil oleh anon.
-- 3. profiles: policy insert dihapus (akun kasir dibuat lewat Edge
--    Function kelola-kasir). Trigger baru mencegah pengguna biasa
--    mengubah id, role, dan is_active.
-- 4. transactions, transaction_items, expenses: pencatat/kasir tidak bisa
--    dipalsukan; item hanya bisa dibaca/ditambah pada transaksi milik
--    sendiri (owner bisa membaca semua).
-- 5. Semua policy hanya berlaku untuk role authenticated, dan akun tanpa
--    profil aktif tidak bisa melihat data apa pun.
-- 6. Storage: 4 policy "Bebas Upload" dihapus; hanya owner yang bisa
--    mengelola file di bucket products. Bucket dibatasi 2 MB dan hanya
--    PNG/JPEG/WebP.
--
-- Rollback: kondisi sebelum file ini tercatat lengkap di
-- 20261221000000_baseline.sql. Untuk kembali, hapus policy dan trigger
-- yang dibuat di sini, lalu buat ulang policy, fungsi get_my_role, dan
-- policy storage persis seperti di baseline. Kolom is_active boleh
-- dibiarkan (tidak mengganggu kode lama).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Kolom status aktif (harus ada sebelum get_my_role memakainya)
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_active boolean not null default true;

-- ---------------------------------------------------------------------
-- 2. get_my_role(): role pengguna yang sedang login (hanya jika aktif)
-- ---------------------------------------------------------------------
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles
  where id = (select auth.uid()) and is_active
$$;

revoke execute on function public.get_my_role() from public, anon;
grant execute on function public.get_my_role() to authenticated;

-- ---------------------------------------------------------------------
-- 3. profiles
-- ---------------------------------------------------------------------
drop policy if exists profiles_insert on public.profiles;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id or public.get_my_role() = 'owner');

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id or public.get_my_role() = 'owner')
  with check ((select auth.uid()) = id or public.get_my_role() = 'owner');

drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles
  for delete to authenticated
  using (public.get_my_role() = 'owner' and id <> (select auth.uid()));

-- Kolom id, role, dan is_active hanya boleh diubah lewat service role
-- (Edge Function) atau SQL Editor, bukan dari aplikasi.
-- Sengaja SECURITY INVOKER: current_user harus role pemanggil
-- (authenticated/anon), bukan pemilik fungsi.
create or replace function public.profiles_protect_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id <> old.id then
      raise exception 'ID profil tidak boleh diubah.';
    end if;
    if new.role is distinct from old.role then
      raise exception 'Role tidak boleh diubah dari aplikasi.';
    end if;
    if new.is_active is distinct from old.is_active then
      raise exception 'Status aktif hanya bisa diubah lewat menu kelola kasir.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.profiles_protect_columns();

-- ---------------------------------------------------------------------
-- 4. products
-- ---------------------------------------------------------------------
drop policy if exists products_select on public.products;
create policy products_select on public.products
  for select to authenticated
  using (public.get_my_role() is not null);

drop policy if exists products_insert on public.products;
create policy products_insert on public.products
  for insert to authenticated
  with check (public.get_my_role() = 'owner');

drop policy if exists products_update on public.products;
create policy products_update on public.products
  for update to authenticated
  using (public.get_my_role() = 'owner')
  with check (public.get_my_role() = 'owner');

drop policy if exists products_delete on public.products;
create policy products_delete on public.products
  for delete to authenticated
  using (public.get_my_role() = 'owner');

-- ---------------------------------------------------------------------
-- 5. transactions
-- ---------------------------------------------------------------------
drop policy if exists transactions_select on public.transactions;
create policy transactions_select on public.transactions
  for select to authenticated
  using (
    (cashier_id = (select auth.uid()) and public.get_my_role() is not null)
    or public.get_my_role() = 'owner'
  );

drop policy if exists transactions_insert on public.transactions;
create policy transactions_insert on public.transactions
  for insert to authenticated
  with check (
    cashier_id = (select auth.uid())
    and public.get_my_role() in ('owner', 'kasir')
  );

drop policy if exists transactions_update on public.transactions;
create policy transactions_update on public.transactions
  for update to authenticated
  using (public.get_my_role() = 'owner')
  with check (public.get_my_role() = 'owner');

-- ---------------------------------------------------------------------
-- 6. transaction_items
-- ---------------------------------------------------------------------
drop policy if exists tx_items_select on public.transaction_items;
create policy tx_items_select on public.transaction_items
  for select to authenticated
  using (
    exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and (
          (t.cashier_id = (select auth.uid()) and public.get_my_role() is not null)
          or public.get_my_role() = 'owner'
        )
    )
  );

drop policy if exists tx_items_insert on public.transaction_items;
create policy tx_items_insert on public.transaction_items
  for insert to authenticated
  with check (
    public.get_my_role() in ('owner', 'kasir')
    and exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and t.cashier_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------
-- 7. expenses
-- ---------------------------------------------------------------------
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses
  for select to authenticated
  using (public.get_my_role() is not null);

drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (
    noted_by = (select auth.uid())
    and public.get_my_role() in ('owner', 'kasir')
  );

drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses
  for delete to authenticated
  using (public.get_my_role() = 'owner');

-- ---------------------------------------------------------------------
-- 8. Storage: gambar produk hanya dikelola owner
-- ---------------------------------------------------------------------
drop policy if exists "Bebas Upload 1ifhysk_0" on storage.objects;
drop policy if exists "Bebas Upload 1ifhysk_1" on storage.objects;
drop policy if exists "Bebas Upload 1ifhysk_2" on storage.objects;
drop policy if exists "Bebas Upload 1ifhysk_3" on storage.objects;

drop policy if exists products_owner_select on storage.objects;
create policy products_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'products' and public.get_my_role() = 'owner');

drop policy if exists products_owner_insert on storage.objects;
create policy products_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'products' and public.get_my_role() = 'owner');

drop policy if exists products_owner_update on storage.objects;
create policy products_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'products' and public.get_my_role() = 'owner')
  with check (bucket_id = 'products' and public.get_my_role() = 'owner');

drop policy if exists products_owner_delete on storage.objects;
create policy products_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'products' and public.get_my_role() = 'owner');

-- Bucket tetap publik agar gambar bisa tampil lewat URL publik.
update storage.buckets
set file_size_limit = 2097152,
    allowed_mime_types = '{image/png,image/jpeg,image/webp}'
where id = 'products';

commit;

-- =====================================================================
-- TEMPLATE (tidak dijalankan): membuat akun owner pertama
-- ---------------------------------------------------------------------
-- 1. Dashboard > Authentication > Users > Add user > Create new user,
--    isi email dan password, centang "Auto Confirm User".
-- 2. Ganti NAMA OWNER dan EMAIL_OWNER di bawah, lalu jalankan di SQL Editor:
--
-- insert into public.profiles (id, name, role)
-- select id, 'NAMA OWNER', 'owner' from auth.users where email = 'EMAIL_OWNER'
-- on conflict (id) do update set role = 'owner', is_active = true;
-- =====================================================================
