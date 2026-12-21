-- =====================================================================
-- Baseline: snapshot skema database produksi pada 2026-12-21
-- ---------------------------------------------------------------------
-- Dibuat dari hasil query katalog Postgres (information_schema,
-- pg_constraint, pg_indexes, pg_get_functiondef, pg_trigger, pg_policies,
-- storage.buckets) yang diekspor ke CSV. File ini HANYA mencatat kondisi
-- skema saat ini apa adanya, termasuk celah keamanannya. Belum ada yang
-- diperbaiki di sini; perbaikan menyusul di migrasi berikutnya.
--
-- BELUM PERNAH DIJALANKAN. Database produksi sudah berisi skema ini,
-- jadi jangan jalankan file ini ke database produksi.
--
-- Catatan keterbatasan snapshot:
-- * Role target (TO ...) pada policy tabel public tidak ikut diekspor;
--   di sini diasumsikan default (public).
-- * Trigger internal Supabase (realtime.subscription.tr_check_filters)
--   tidak dimasukkan karena dikelola Supabase.
-- =====================================================================

create extension if not exists "uuid-ossp" with schema extensions;

-- ---------------------------------------------------------------------
-- Fungsi
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

-- ---------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------

create table public.profiles (
  id          uuid        not null,
  name        text        not null,
  role        text        not null,
  created_at  timestamptz          default now(),
  constraint profiles_pkey primary key (id),
  constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade,
  constraint profiles_role_check check ((role = any (array['owner'::text, 'kasir'::text])))
);

create table public.products (
  id          uuid        not null default uuid_generate_v4(),
  name        text        not null,
  price       integer     not null,
  category    text                 default 'Minuman'::text,
  is_active   boolean              default true,
  image_url   text,
  created_at  timestamptz          default now(),
  updated_at  timestamptz          default now(),
  constraint products_pkey primary key (id)
);

create table public.transactions (
  id                  uuid        not null default uuid_generate_v4(),
  transaction_number  text        not null,
  cashier_id          uuid,
  cashier_name        text        not null,
  subtotal            integer     not null,
  total               integer     not null,
  payment_method      text        not null,
  amount_paid         integer,
  change_amount       integer              default 0,
  status              text                 default 'completed'::text,
  notes               text,
  created_at          timestamptz          default now(),
  constraint transactions_pkey primary key (id),
  constraint transactions_transaction_number_key unique (transaction_number),
  constraint transactions_cashier_id_fkey foreign key (cashier_id) references public.profiles(id),
  constraint transactions_payment_method_check check ((payment_method = any (array['tunai'::text, 'qris'::text]))),
  constraint transactions_status_check check ((status = any (array['completed'::text, 'cancelled'::text])))
);

create table public.transaction_items (
  id              uuid     not null default uuid_generate_v4(),
  transaction_id  uuid,
  product_id      uuid,
  product_name    text     not null,
  product_price   integer  not null,
  quantity        integer  not null,
  subtotal        integer  not null,
  constraint transaction_items_pkey primary key (id),
  constraint transaction_items_transaction_id_fkey foreign key (transaction_id) references public.transactions(id) on delete cascade,
  constraint transaction_items_product_id_fkey foreign key (product_id) references public.products(id)
);

create table public.expenses (
  id             uuid        not null default uuid_generate_v4(),
  name           text        not null,
  amount         integer     not null,
  category       text        not null default 'Lainnya'::text,
  noted_by       uuid,
  noted_by_name  text        not null,
  created_at     timestamptz          default now(),
  constraint expenses_pkey primary key (id),
  constraint expenses_noted_by_fkey foreign key (noted_by) references public.profiles(id)
);

-- Index: hanya index bawaan dari primary key dan unique constraint di atas
-- (expenses_pkey, products_pkey, profiles_pkey, transaction_items_pkey,
-- transactions_pkey, transactions_transaction_number_key). Tidak ada index lain.

-- ---------------------------------------------------------------------
-- Fungsi yang bergantung pada tabel
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_my_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  select role from public.profiles where id = auth.uid()
$function$;

-- ---------------------------------------------------------------------
-- Trigger
-- ---------------------------------------------------------------------

CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.products          enable row level security;
alter table public.transactions      enable row level security;
alter table public.transaction_items enable row level security;
alter table public.expenses          enable row level security;

-- profiles
create policy profiles_select on public.profiles for select
  using (((auth.uid() = id) or (get_my_role() = 'owner'::text)));
create policy profiles_insert on public.profiles for insert
  with check (((auth.uid() = id) or (get_my_role() = 'owner'::text)));
create policy profiles_update on public.profiles for update
  using (((auth.uid() = id) or (get_my_role() = 'owner'::text)));
create policy profiles_delete on public.profiles for delete
  using (((get_my_role() = 'owner'::text) and (id <> auth.uid())));

-- products
create policy products_select on public.products for select
  using ((auth.uid() is not null));
create policy products_insert on public.products for insert
  with check ((get_my_role() = 'owner'::text));
create policy products_update on public.products for update
  using ((get_my_role() = 'owner'::text));
create policy products_delete on public.products for delete
  using ((get_my_role() = 'owner'::text));

-- transactions
create policy transactions_select on public.transactions for select
  using (((cashier_id = auth.uid()) or (get_my_role() = 'owner'::text)));
create policy transactions_insert on public.transactions for insert
  with check ((auth.uid() is not null));
create policy transactions_update on public.transactions for update
  using ((get_my_role() = 'owner'::text));

-- transaction_items
create policy tx_items_select on public.transaction_items for select
  using ((auth.uid() is not null));
create policy tx_items_insert on public.transaction_items for insert
  with check ((auth.uid() is not null));

-- expenses
create policy expenses_select on public.expenses for select
  using ((auth.uid() is not null));
create policy expenses_insert on public.expenses for insert
  with check ((auth.uid() is not null));
create policy expenses_delete on public.expenses for delete
  using ((get_my_role() = 'owner'::text));

-- ---------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------

-- Bucket publik untuk gambar produk (tanpa batas ukuran / tipe file)
insert into storage.buckets (id, name, public)
values ('products', 'products', true)
on conflict (id) do nothing;

-- Policy storage.objects. Dalam ekspor tidak ada filter bucket_id, jadi policy
-- ini berlaku untuk semua bucket: setiap pengguna login bebas membaca,
-- mengunggah, mengubah, dan menghapus file apa pun.
create policy "Bebas Upload 1ifhysk_0" on storage.objects for select
  to authenticated using (true);
create policy "Bebas Upload 1ifhysk_1" on storage.objects for insert
  to authenticated with check (true);
create policy "Bebas Upload 1ifhysk_2" on storage.objects for update
  to authenticated using (true);
create policy "Bebas Upload 1ifhysk_3" on storage.objects for delete
  to authenticated using (true);
