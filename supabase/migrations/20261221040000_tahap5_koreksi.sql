-- =====================================================================
-- Tahap 5: pengajuan koreksi transaksi dan audit perubahan
-- ---------------------------------------------------------------------
-- Jalankan sekali lewat Supabase Dashboard > SQL Editor, SETELAH
-- migrasi Tahap 3. Aman dijalankan ulang.
--
-- Yang diubah file ini:
-- 1. transactions: kolom baru edited_at dan edit_count.
-- 2. Tabel baru correction_requests: kasir mengajukan koreksi atas
--    transaksinya sendiri (alasan, total yang benar, foto opsional).
-- 3. Tabel baru transaction_edits: catatan (audit) setiap perubahan dan
--    pembatalan transaksi, berisi data sebelum dan sesudah.
-- 4. Update langsung ke transactions dan update/delete ke
--    transaction_items dari aplikasi ditutup. Semua perubahan lewat RPC:
--    owner_edit_transaction, owner_cancel_transaction,
--    owner_reject_correction (hanya owner).
-- 5. Bucket storage privat "corrections" untuk foto bukti koreksi.
--
-- Rollback (urutan terbalik):
--   drop function if exists public.owner_reject_correction(uuid, text);
--   drop function if exists public.owner_cancel_transaction(uuid, text, uuid);
--   drop function if exists public.owner_edit_transaction(uuid, jsonb, text, integer, text, uuid);
--   drop table if exists public.transaction_edits;
--   drop table if exists public.correction_requests;
--   drop function if exists public.correction_requests_set_name();
--   hapus policy corrections_* di storage.objects dan bucket corrections;
--   buat ulang policy transactions_update persis seperti di Tahap 1 dan
--   grant update on public.transactions to authenticated;
--   grant update, delete on public.transaction_items to authenticated;
--   alter table public.transactions drop column edited_at, drop column edit_count;
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Kolom penanda transaksi yang sudah dikoreksi
-- ---------------------------------------------------------------------
alter table public.transactions
  add column if not exists edited_at timestamptz,
  add column if not exists edit_count integer not null default 0;

-- ---------------------------------------------------------------------
-- 2. Pengajuan koreksi
-- ---------------------------------------------------------------------
create table if not exists public.correction_requests (
  id                uuid        primary key default gen_random_uuid(),
  transaction_id    uuid        not null references public.transactions(id) on delete cascade,
  requested_by      uuid        not null default auth.uid() references public.profiles(id),
  requested_by_name text        not null,
  reason            text        not null
                    check (char_length(btrim(reason)) between 5 and 500),
  proposed_total    integer     check (proposed_total >= 0),
  photo_path        text,
  status            text        not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  owner_note        text,
  resolved_by       uuid        references public.profiles(id),
  resolved_at       timestamptz,
  created_at        timestamptz not null default now()
);

-- Hanya satu pengajuan "pending" per transaksi
create unique index if not exists uq_correction_pending_per_tx
  on public.correction_requests (transaction_id)
  where status = 'pending';
create index if not exists idx_correction_status_created
  on public.correction_requests (status, created_at desc);
create index if not exists idx_correction_requested_by_created
  on public.correction_requests (requested_by, created_at desc);

-- Nama pengaju selalu diambil dari profil, bukan dari aplikasi
create or replace function public.correction_requests_set_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select p.name into new.requested_by_name
  from public.profiles p
  where p.id = new.requested_by;
  if new.requested_by_name is null then
    raise exception 'Profil pengaju tidak ditemukan.';
  end if;
  return new;
end;
$$;

drop trigger if exists correction_requests_set_name on public.correction_requests;
create trigger correction_requests_set_name
  before insert on public.correction_requests
  for each row execute function public.correction_requests_set_name();

alter table public.correction_requests enable row level security;

drop policy if exists correction_select on public.correction_requests;
create policy correction_select on public.correction_requests
  for select to authenticated
  using (
    (requested_by = (select auth.uid()) and public.get_my_role() is not null)
    or public.get_my_role() = 'owner'
  );

drop policy if exists correction_insert on public.correction_requests;
create policy correction_insert on public.correction_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and public.get_my_role() in ('kasir', 'owner')
    and status = 'pending'
    and owner_note is null
    and resolved_by is null
    and resolved_at is null
    and (photo_path is null or photo_path like (select auth.uid())::text || '/%')
    and exists (
      select 1 from public.transactions t
      where t.id = transaction_id
        and t.cashier_id = (select auth.uid())
        and t.status = 'completed'
    )
  );

revoke all on public.correction_requests from anon;
revoke update, delete, truncate on public.correction_requests from authenticated;
grant select, insert on public.correction_requests to authenticated;

-- ---------------------------------------------------------------------
-- 3. Audit perubahan transaksi
-- ---------------------------------------------------------------------
create table if not exists public.transaction_edits (
  id                    uuid        primary key default gen_random_uuid(),
  transaction_id        uuid        not null references public.transactions(id) on delete cascade,
  correction_request_id uuid        references public.correction_requests(id) on delete set null,
  action                text        not null check (action in ('edit', 'cancel')),
  edited_by             uuid        not null references public.profiles(id),
  edited_by_name        text        not null,
  old_data              jsonb       not null,
  new_data              jsonb       not null,
  note                  text        not null,
  created_at            timestamptz not null default now()
);

create index if not exists idx_transaction_edits_tx_created
  on public.transaction_edits (transaction_id, created_at desc);

alter table public.transaction_edits enable row level security;

drop policy if exists transaction_edits_select on public.transaction_edits;
create policy transaction_edits_select on public.transaction_edits
  for select to authenticated
  using (public.get_my_role() = 'owner');

revoke all on public.transaction_edits from anon;
revoke insert, update, delete, truncate on public.transaction_edits from authenticated;
grant select on public.transaction_edits to authenticated;

-- ---------------------------------------------------------------------
-- 4. Tutup perubahan langsung pada transaksi
-- ---------------------------------------------------------------------
drop policy if exists transactions_update on public.transactions;
revoke update, delete on public.transactions from anon, authenticated;
revoke update, delete on public.transaction_items from anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. RPC: owner mengedit transaksi
-- ---------------------------------------------------------------------
-- p_items: [{"product_id": "<uuid>", "quantity": <int>, "product_price": <int, opsional>}]
-- Jika product_price tidak diisi, dipakai harga produk saat ini.
create or replace function public.owner_edit_transaction(
  p_transaction_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_amount_paid integer,
  p_note text,
  p_correction_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner_name text;
  v_tx public.transactions%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_elem jsonb;
  v_pid uuid;
  v_qty integer;
  v_price integer;
  v_merged jsonb := '{}'::jsonb;
  v_key text;
  v_entry jsonb;
  v_product record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_total integer;
  v_amount_paid integer;
  v_change integer;
begin
  if public.get_my_role() is distinct from 'owner' then
    raise exception 'Hanya owner yang bisa mengedit transaksi.';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 5 then
    raise exception 'Catatan perubahan wajib diisi (minimal 5 karakter).';
  end if;
  if p_payment_method is null or p_payment_method not in ('tunai', 'qris') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  select * into v_tx from public.transactions
  where id = p_transaction_id
  for update;
  if not found then
    raise exception 'Transaksi tidak ditemukan.';
  end if;
  if v_tx.status <> 'completed' then
    raise exception 'Hanya transaksi yang selesai yang bisa diedit.';
  end if;

  -- Validasi item
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Transaksi harus berisi minimal satu item.';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Maksimal 100 baris item per transaksi.';
  end if;

  for v_elem in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_elem) <> 'object' then
      raise exception 'Format item tidak valid.';
    end if;
    if jsonb_typeof(v_elem -> 'quantity') is distinct from 'number' then
      raise exception 'Jumlah item harus berupa angka.';
    end if;
    if (v_elem ->> 'quantity')::numeric <> trunc((v_elem ->> 'quantity')::numeric)
       or (v_elem ->> 'quantity')::numeric < 1
       or (v_elem ->> 'quantity')::numeric > 999 then
      raise exception 'Jumlah item harus bilangan bulat antara 1 dan 999.';
    end if;
    v_qty := (v_elem ->> 'quantity')::numeric::integer;

    begin
      v_pid := (v_elem ->> 'product_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'ID produk tidak valid: %', v_elem ->> 'product_id';
    end;
    if v_pid is null then
      raise exception 'ID produk wajib diisi.';
    end if;

    v_price := null;
    if v_elem ? 'product_price' and jsonb_typeof(v_elem -> 'product_price') <> 'null' then
      if jsonb_typeof(v_elem -> 'product_price') <> 'number' then
        raise exception 'Harga item harus berupa angka.';
      end if;
      if (v_elem ->> 'product_price')::numeric <> trunc((v_elem ->> 'product_price')::numeric)
         or (v_elem ->> 'product_price')::numeric < 0
         or (v_elem ->> 'product_price')::numeric > 100000000 then
        raise exception 'Harga item harus bilangan bulat 0 atau lebih.';
      end if;
      v_price := (v_elem ->> 'product_price')::numeric::integer;
    end if;

    -- Gabungkan produk yang sama (harga harus sama)
    v_entry := v_merged -> v_pid::text;
    if v_entry is null then
      v_merged := v_merged || jsonb_build_object(
        v_pid::text, jsonb_build_object('qty', v_qty, 'price', v_price)
      );
    else
      -- ->> menghasilkan NULL untuk JSON null, jadi bisa dibandingkan langsung
      if (v_entry ->> 'price') is distinct from v_price::text then
        raise exception 'Produk yang sama muncul lebih dari sekali dengan harga berbeda.';
      end if;
      if (v_entry ->> 'qty')::integer + v_qty > 999 then
        raise exception 'Jumlah item harus bilangan bulat antara 1 dan 999.';
      end if;
      v_merged := v_merged || jsonb_build_object(
        v_pid::text,
        jsonb_build_object('qty', (v_entry ->> 'qty')::integer + v_qty, 'price', v_price)
      );
    end if;
  end loop;

  -- Bangun baris item (produk nonaktif boleh, karena ini koreksi)
  for v_key, v_entry in select key, value from jsonb_each(v_merged)
  loop
    select id, name, price into v_product
    from public.products
    where id = v_key::uuid;
    if not found then
      raise exception 'Produk tidak ditemukan (id %).', v_key;
    end if;

    v_qty := (v_entry ->> 'qty')::integer;
    v_price := coalesce((v_entry ->> 'price')::integer, v_product.price);
    v_subtotal := v_subtotal + (v_qty::bigint * v_price);
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'product_price', v_price,
      'quantity', v_qty,
      'subtotal', v_qty * v_price
    );
  end loop;

  if v_subtotal > 2147483647 then
    raise exception 'Total transaksi terlalu besar.';
  end if;
  v_total := v_subtotal::integer;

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

  -- Validasi pengajuan koreksi (jika ada)
  if p_correction_id is not null then
    perform 1 from public.correction_requests c
    where c.id = p_correction_id
      and c.transaction_id = p_transaction_id
      and c.status = 'pending'
    for update;
    if not found then
      raise exception 'Pengajuan koreksi tidak ditemukan atau sudah diproses.';
    end if;
  end if;

  -- Snapshot sebelum
  v_old := to_jsonb(v_tx) || jsonb_build_object(
    'transaction_items',
    (select coalesce(jsonb_agg(to_jsonb(ti) order by ti.product_name), '[]'::jsonb)
     from public.transaction_items ti where ti.transaction_id = p_transaction_id)
  );

  -- Simpan perubahan
  delete from public.transaction_items where transaction_id = p_transaction_id;

  insert into public.transaction_items (
    transaction_id, product_id, product_name, product_price, quantity, subtotal
  )
  select
    p_transaction_id,
    (l ->> 'product_id')::uuid,
    l ->> 'product_name',
    (l ->> 'product_price')::integer,
    (l ->> 'quantity')::integer,
    (l ->> 'subtotal')::integer
  from jsonb_array_elements(v_lines) as l;

  update public.transactions
  set subtotal = v_total,
      total = v_total,
      payment_method = p_payment_method,
      amount_paid = v_amount_paid,
      change_amount = v_change,
      edited_at = now(),
      edit_count = edit_count + 1
  where id = p_transaction_id
  returning * into v_tx;

  -- Snapshot sesudah
  v_new := to_jsonb(v_tx) || jsonb_build_object(
    'transaction_items',
    (select coalesce(jsonb_agg(to_jsonb(ti) order by ti.product_name), '[]'::jsonb)
     from public.transaction_items ti where ti.transaction_id = p_transaction_id)
  );

  select name into v_owner_name from public.profiles where id = v_uid;

  insert into public.transaction_edits (
    transaction_id, correction_request_id, action, edited_by, edited_by_name,
    old_data, new_data, note
  ) values (
    p_transaction_id, p_correction_id, 'edit', v_uid, coalesce(v_owner_name, '-'),
    v_old, v_new, btrim(p_note)
  );

  if p_correction_id is not null then
    update public.correction_requests
    set status = 'approved',
        owner_note = btrim(p_note),
        resolved_by = v_uid,
        resolved_at = now()
    where id = p_correction_id;
  end if;

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. RPC: owner membatalkan transaksi
-- ---------------------------------------------------------------------
create or replace function public.owner_cancel_transaction(
  p_transaction_id uuid,
  p_note text,
  p_correction_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner_name text;
  v_tx public.transactions%rowtype;
  v_old jsonb;
  v_new jsonb;
  v_items jsonb;
begin
  if public.get_my_role() is distinct from 'owner' then
    raise exception 'Hanya owner yang bisa membatalkan transaksi.';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 5 then
    raise exception 'Alasan pembatalan wajib diisi (minimal 5 karakter).';
  end if;

  select * into v_tx from public.transactions
  where id = p_transaction_id
  for update;
  if not found then
    raise exception 'Transaksi tidak ditemukan.';
  end if;
  if v_tx.status <> 'completed' then
    raise exception 'Transaksi ini sudah dibatalkan.';
  end if;

  if p_correction_id is not null then
    perform 1 from public.correction_requests c
    where c.id = p_correction_id
      and c.transaction_id = p_transaction_id
      and c.status = 'pending'
    for update;
    if not found then
      raise exception 'Pengajuan koreksi tidak ditemukan atau sudah diproses.';
    end if;
  end if;

  select coalesce(jsonb_agg(to_jsonb(ti) order by ti.product_name), '[]'::jsonb)
  into v_items
  from public.transaction_items ti
  where ti.transaction_id = p_transaction_id;

  v_old := to_jsonb(v_tx) || jsonb_build_object('transaction_items', v_items);

  update public.transactions
  set status = 'cancelled',
      edited_at = now(),
      edit_count = edit_count + 1
  where id = p_transaction_id
  returning * into v_tx;

  v_new := to_jsonb(v_tx) || jsonb_build_object('transaction_items', v_items);

  select name into v_owner_name from public.profiles where id = v_uid;

  insert into public.transaction_edits (
    transaction_id, correction_request_id, action, edited_by, edited_by_name,
    old_data, new_data, note
  ) values (
    p_transaction_id, p_correction_id, 'cancel', v_uid, coalesce(v_owner_name, '-'),
    v_old, v_new, btrim(p_note)
  );

  if p_correction_id is not null then
    update public.correction_requests
    set status = 'approved',
        owner_note = btrim(p_note),
        resolved_by = v_uid,
        resolved_at = now()
    where id = p_correction_id;
  end if;

  return v_new;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. RPC: owner menolak pengajuan koreksi
-- ---------------------------------------------------------------------
create or replace function public.owner_reject_correction(
  p_correction_id uuid,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.correction_requests%rowtype;
begin
  if public.get_my_role() is distinct from 'owner' then
    raise exception 'Hanya owner yang bisa menolak pengajuan koreksi.';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 5 then
    raise exception 'Alasan penolakan wajib diisi (minimal 5 karakter).';
  end if;

  update public.correction_requests
  set status = 'rejected',
      owner_note = btrim(p_note),
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_correction_id and status = 'pending'
  returning * into v_row;

  if not found then
    raise exception 'Pengajuan koreksi tidak ditemukan atau sudah diproses.';
  end if;

  return to_jsonb(v_row);
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Hak eksekusi RPC
-- ---------------------------------------------------------------------
revoke execute on function public.owner_edit_transaction(uuid, jsonb, text, integer, text, uuid) from public, anon;
revoke execute on function public.owner_cancel_transaction(uuid, text, uuid) from public, anon;
revoke execute on function public.owner_reject_correction(uuid, text) from public, anon;
revoke execute on function public.correction_requests_set_name() from public, anon, authenticated;
grant execute on function public.owner_edit_transaction(uuid, jsonb, text, integer, text, uuid) to authenticated;
grant execute on function public.owner_cancel_transaction(uuid, text, uuid) to authenticated;
grant execute on function public.owner_reject_correction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 9. Storage: foto bukti koreksi (bucket privat)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('corrections', 'corrections', false, 5242880, '{image/png,image/jpeg,image/webp}')
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists corrections_insert on storage.objects;
create policy corrections_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'corrections'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.get_my_role() is not null
  );

drop policy if exists corrections_select on storage.objects;
create policy corrections_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'corrections'
    and (
      ((storage.foldername(name))[1] = (select auth.uid())::text
        and public.get_my_role() is not null)
      or public.get_my_role() = 'owner'
    )
  );

-- Owner boleh menghapus semua. Kasir hanya boleh menghapus file di
-- foldernya sendiri yang BELUM dipakai pengajuan (membersihkan unggahan
-- yang gagal disimpan), sehingga bukti yang sudah dikirim tidak bisa dihapus.
drop policy if exists corrections_delete on storage.objects;
create policy corrections_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'corrections'
    and (
      public.get_my_role() = 'owner'
      or (
        (storage.foldername(name))[1] = (select auth.uid())::text
        and public.get_my_role() is not null
        and not exists (
          select 1 from public.correction_requests c
          where c.photo_path = storage.objects.name
        )
      )
    )
  );

commit;
