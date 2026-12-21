-- =====================================================================
-- Tahap 2: checkout atomik lewat RPC, aturan data, dan index
-- ---------------------------------------------------------------------
-- Jalankan sekali lewat Supabase Dashboard > SQL Editor, SETELAH
-- migrasi Tahap 1. Aman dijalankan ulang.
--
-- Yang diubah file ini:
-- 1. CHECK constraint: harga, jumlah, subtotal, nominal bayar, dan
--    pengeluaran tidak boleh negatif/nol; kategori produk dibatasi;
--    subtotal item harus = jumlah x harga.
-- 2. NOT NULL pada kolom yang wajib terisi (transaction_id item,
--    cashier_id, status, created_at).
-- 3. Index untuk laporan, riwayat, dan dashboard.
-- 4. Fungsi create_transaction(): satu-satunya cara membuat transaksi.
--    Harga dan nama produk diambil dari tabel products, nomor transaksi
--    dibuat di server, transaksi dan item disimpan sekaligus (atomik).
-- 5. Insert langsung ke transactions dan transaction_items dari aplikasi
--    ditutup (policy insert dihapus, hak INSERT dicabut).
--
-- PENTING: jika ada data lama yang melanggar aturan baru, migrasi ini
-- akan gagal dan TIDAK ada yang berubah (semua di dalam satu transaksi).
-- Jalankan dulu query pengecekan di bawah; semuanya harus 0 baris.
--
--   select 'products.price' as cek, count(*) from public.products where price <= 0
--   union all select 'products.category', count(*) from public.products
--     where category is not null and category not in ('Minuman','Makanan','Lainnya')
--   union all select 'items.quantity', count(*) from public.transaction_items where quantity <= 0
--   union all select 'items.product_price', count(*) from public.transaction_items where product_price < 0
--   union all select 'items.subtotal', count(*) from public.transaction_items where subtotal <> quantity * product_price
--   union all select 'items.transaction_id null', count(*) from public.transaction_items where transaction_id is null
--   union all select 'tx.angka negatif', count(*) from public.transactions
--     where subtotal < 0 or total < 0 or coalesce(amount_paid,0) < 0 or coalesce(change_amount,0) < 0
--   union all select 'tx.kolom null', count(*) from public.transactions
--     where cashier_id is null or status is null or created_at is null
--   union all select 'expenses.amount', count(*) from public.expenses where amount <= 0
--   union all select 'expenses.created_at null', count(*) from public.expenses where created_at is null;
--
-- Rollback: hapus constraint chk_* dan index idx_* yang dibuat di sini,
-- kembalikan kolom ke nullable (alter column ... drop not null), hapus
-- fungsi create_transaction, lalu buat ulang policy transactions_insert
-- dan tx_items_insert persis seperti di migrasi Tahap 1 dan berikan lagi
-- hak insert: grant insert on public.transactions,
-- public.transaction_items to authenticated;
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. CHECK constraint
-- ---------------------------------------------------------------------
alter table public.products drop constraint if exists chk_products_price_positive;
alter table public.products add constraint chk_products_price_positive
  check (price > 0);

alter table public.products drop constraint if exists chk_products_category;
alter table public.products add constraint chk_products_category
  check (category in ('Minuman', 'Makanan', 'Lainnya'));

alter table public.transaction_items drop constraint if exists chk_items_quantity_positive;
alter table public.transaction_items add constraint chk_items_quantity_positive
  check (quantity > 0);

alter table public.transaction_items drop constraint if exists chk_items_price_nonnegative;
alter table public.transaction_items add constraint chk_items_price_nonnegative
  check (product_price >= 0);

alter table public.transaction_items drop constraint if exists chk_items_subtotal;
alter table public.transaction_items add constraint chk_items_subtotal
  check (subtotal = quantity * product_price);

alter table public.transactions drop constraint if exists chk_tx_amounts_nonnegative;
alter table public.transactions add constraint chk_tx_amounts_nonnegative
  check (
    subtotal >= 0
    and total >= 0
    and coalesce(amount_paid, 0) >= 0
    and coalesce(change_amount, 0) >= 0
  );

alter table public.expenses drop constraint if exists chk_expenses_amount_positive;
alter table public.expenses add constraint chk_expenses_amount_positive
  check (amount > 0);

-- ---------------------------------------------------------------------
-- 2. NOT NULL
-- ---------------------------------------------------------------------
alter table public.transaction_items alter column transaction_id set not null;
alter table public.transactions alter column cashier_id set not null;
alter table public.transactions alter column status set not null;
alter table public.transactions alter column created_at set not null;
alter table public.expenses alter column created_at set not null;

-- ---------------------------------------------------------------------
-- 3. Index
-- ---------------------------------------------------------------------
create index if not exists idx_transactions_created_at
  on public.transactions (created_at desc);
create index if not exists idx_transactions_cashier_created_at
  on public.transactions (cashier_id, created_at desc);
create index if not exists idx_transaction_items_transaction_id
  on public.transaction_items (transaction_id);
create index if not exists idx_transaction_items_product_id
  on public.transaction_items (product_id);
create index if not exists idx_expenses_created_at
  on public.expenses (created_at desc);
create index if not exists idx_expenses_noted_by
  on public.expenses (noted_by);

-- FK transaction_items.product_id -> products(id) sengaja dibiarkan
-- tanpa ON DELETE (NO ACTION): produk yang sudah pernah terjual tidak
-- bisa dihapus (error 23503). Nonaktifkan produk tersebut sebagai gantinya.
comment on constraint transaction_items_product_id_fkey on public.transaction_items is
  'NO ACTION: produk yang sudah terjual tidak bisa dihapus, cukup dinonaktifkan.';

-- ---------------------------------------------------------------------
-- 4. Fungsi create_transaction
-- ---------------------------------------------------------------------
-- p_items: array JSON berisi {"product_id": "<uuid>", "quantity": <int>}
-- Mengembalikan baris transaksi + array transaction_items.
create or replace function public.create_transaction(
  p_items jsonb,
  p_payment_method text,
  p_amount_paid integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text := public.get_my_role();
  v_cashier_name text;
  v_elem jsonb;
  v_pid uuid;
  v_qty integer;
  v_merged jsonb := '{}'::jsonb;
  v_key text;
  v_val text;
  v_product record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_total integer;
  v_amount_paid integer;
  v_change integer;
  v_number text;
  v_attempt integer := 0;
  v_tx public.transactions%rowtype;
  v_items jsonb;
begin
  -- Hak akses
  if v_uid is null or v_role is null or v_role not in ('owner', 'kasir') then
    raise exception 'Akun tidak diizinkan membuat transaksi.';
  end if;

  -- Metode pembayaran
  if p_payment_method is null or p_payment_method not in ('tunai', 'qris') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  -- Validasi daftar item
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang masih kosong.';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Maksimal 100 baris item per transaksi.';
  end if;

  for v_elem in select value from jsonb_array_elements(p_items)
  loop
    -- Dicek bertahap agar cast ke numeric hanya terjadi pada angka
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'Format item tidak valid.';
    end if;
    if jsonb_typeof(v_elem -> 'quantity') is distinct from 'number' then
      raise exception 'Jumlah item harus berupa angka.';
    end if;
    if (v_elem ->> 'quantity')::numeric <> trunc((v_elem ->> 'quantity')::numeric) then
      raise exception 'Jumlah item harus bilangan bulat.';
    end if;

    begin
      v_pid := (v_elem ->> 'product_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'ID produk tidak valid: %', v_elem ->> 'product_id';
    end;
    if v_pid is null then
      raise exception 'ID produk wajib diisi.';
    end if;

    if (v_elem ->> 'quantity')::numeric < 1 or (v_elem ->> 'quantity')::numeric > 999 then
      raise exception 'Jumlah item harus antara 1 dan 999.';
    end if;
    v_qty := (v_elem ->> 'quantity')::numeric::integer;

    -- Gabungkan produk yang sama
    v_merged := jsonb_set(
      v_merged,
      array[v_pid::text],
      to_jsonb(coalesce((v_merged ->> v_pid::text)::integer, 0) + v_qty)
    );
  end loop;

  -- Ambil harga dan nama dari database
  for v_key, v_val in select key, value from jsonb_each_text(v_merged)
  loop
    v_qty := v_val::integer;
    if v_qty > 999 then
      raise exception 'Jumlah item harus antara 1 dan 999.';
    end if;

    select id, name, price, is_active into v_product
    from public.products
    where id = v_key::uuid
    for share;

    if not found then
      raise exception 'Produk tidak ditemukan (id %).', v_key;
    end if;
    if not coalesce(v_product.is_active, false) then
      raise exception 'Produk "%" sedang nonaktif dan tidak bisa dijual.', v_product.name;
    end if;

    v_subtotal := v_subtotal + (v_qty::bigint * v_product.price);
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'product_price', v_product.price,
      'quantity', v_qty,
      'subtotal', v_qty * v_product.price
    );
  end loop;

  if v_subtotal > 2147483647 then
    raise exception 'Total transaksi terlalu besar.';
  end if;
  v_total := v_subtotal::integer;

  -- Pembayaran
  if p_payment_method = 'tunai' then
    if p_amount_paid is null then
      raise exception 'Nominal uang tunai wajib diisi.';
    end if;
    if p_amount_paid < v_total then
      raise exception 'Uang tunai kurang dari total tagihan.';
    end if;
    v_amount_paid := p_amount_paid;
    v_change := p_amount_paid - v_total;
  else
    v_amount_paid := v_total;
    v_change := 0;
  end if;

  select name into v_cashier_name from public.profiles where id = v_uid;

  -- Simpan transaksi (nomor dibuat di server, ulangi jika bentrok)
  loop
    v_number := 'TRX'
      || to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDDHH24MISS')
      || upper(substr(md5(random()::text), 1, 4));
    begin
      insert into public.transactions (
        transaction_number, cashier_id, cashier_name, subtotal, total,
        payment_method, amount_paid, change_amount, status
      ) values (
        v_number, v_uid, v_cashier_name, v_total, v_total,
        p_payment_method, v_amount_paid, v_change, 'completed'
      )
      returning * into v_tx;
      exit;
    exception when unique_violation then
      v_attempt := v_attempt + 1;
      if v_attempt >= 5 then
        raise exception 'Gagal membuat nomor transaksi. Silakan coba lagi.';
      end if;
    end;
  end loop;

  insert into public.transaction_items (
    transaction_id, product_id, product_name, product_price, quantity, subtotal
  )
  select
    v_tx.id,
    (l ->> 'product_id')::uuid,
    l ->> 'product_name',
    (l ->> 'product_price')::integer,
    (l ->> 'quantity')::integer,
    (l ->> 'subtotal')::integer
  from jsonb_array_elements(v_lines) as l;

  select coalesce(jsonb_agg(to_jsonb(ti) order by ti.product_name), '[]'::jsonb)
  into v_items
  from public.transaction_items ti
  where ti.transaction_id = v_tx.id;

  return to_jsonb(v_tx) || jsonb_build_object('transaction_items', v_items);
end;
$$;

revoke execute on function public.create_transaction(jsonb, text, integer) from public, anon;
grant execute on function public.create_transaction(jsonb, text, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Tutup insert langsung: transaksi hanya lewat create_transaction
-- ---------------------------------------------------------------------
drop policy if exists transactions_insert on public.transactions;
drop policy if exists tx_items_insert on public.transaction_items;
revoke insert on public.transactions, public.transaction_items from anon, authenticated;

commit;
