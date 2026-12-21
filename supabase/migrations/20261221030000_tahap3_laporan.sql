-- =====================================================================
-- Tahap 3: fungsi laporan get_report
-- ---------------------------------------------------------------------
-- Jalankan sekali lewat Supabase Dashboard > SQL Editor, SETELAH
-- migrasi Tahap 2. Aman dijalankan ulang.
--
-- Yang diubah file ini:
-- * Fungsi baru public.get_report(p_from, p_to): menghitung ringkasan
--   laporan di database (total pemasukan, pengeluaran, laba, tunai/QRIS,
--   jumlah transaksi dan yang dibatalkan, rincian per hari dalam WIB,
--   10 produk terlaris, dan pengeluaran per kategori).
--   Rentang waktu: p_from <= created_at < p_to.
--   Hanya transaksi berstatus 'completed' yang dihitung sebagai pemasukan.
--   Fungsi berjalan sebagai SECURITY INVOKER, jadi RLS tetap berlaku,
--   dan hanya owner yang boleh memanggilnya.
--
-- Tidak ada tabel atau data yang diubah.
--
-- Rollback:
--   drop function if exists public.get_report(timestamptz, timestamptz);
-- =====================================================================

begin;

create or replace function public.get_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_pemasukan bigint;
  v_jumlah bigint;
  v_tunai bigint;
  v_qris bigint;
  v_batal bigint;
  v_pengeluaran bigint;
  v_harian jsonb;
  v_terlaris jsonb;
  v_kategori jsonb;
begin
  if public.get_my_role() is distinct from 'owner' then
    raise exception 'Hanya owner yang bisa melihat laporan.';
  end if;
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'Rentang tanggal laporan tidak valid.';
  end if;
  if p_to - p_from > interval '400 days' then
    raise exception 'Rentang laporan maksimal 400 hari.';
  end if;

  -- Ringkasan transaksi
  select
    coalesce(sum(t.total) filter (where t.status = 'completed'), 0),
    count(*) filter (where t.status = 'completed'),
    coalesce(sum(t.total) filter (where t.status = 'completed' and t.payment_method = 'tunai'), 0),
    coalesce(sum(t.total) filter (where t.status = 'completed' and t.payment_method = 'qris'), 0),
    count(*) filter (where t.status = 'cancelled')
  into v_pemasukan, v_jumlah, v_tunai, v_qris, v_batal
  from public.transactions t
  where t.created_at >= p_from and t.created_at < p_to;

  -- Total pengeluaran
  select coalesce(sum(e.amount), 0)
  into v_pengeluaran
  from public.expenses e
  where e.created_at >= p_from and e.created_at < p_to;

  -- Rincian per hari (WIB), termasuk hari tanpa transaksi
  with days as (
    select g::date as tanggal
    from generate_series(
      (p_from at time zone 'Asia/Jakarta')::date::timestamp,
      ((p_to - interval '1 microsecond') at time zone 'Asia/Jakarta')::date::timestamp,
      interval '1 day'
    ) as g
  ),
  tx as (
    select (t.created_at at time zone 'Asia/Jakarta')::date as tanggal,
           sum(t.total)::bigint as total,
           count(*) as jumlah
    from public.transactions t
    where t.status = 'completed'
      and t.created_at >= p_from and t.created_at < p_to
    group by 1
  ),
  ex as (
    select (e.created_at at time zone 'Asia/Jakarta')::date as tanggal,
           sum(e.amount)::bigint as total
    from public.expenses e
    where e.created_at >= p_from and e.created_at < p_to
    group by 1
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'tanggal', to_char(d.tanggal, 'YYYY-MM-DD'),
             'pemasukan', coalesce(tx.total, 0),
             'pengeluaran', coalesce(ex.total, 0),
             'laba', coalesce(tx.total, 0) - coalesce(ex.total, 0),
             'jumlah', coalesce(tx.jumlah, 0)
           ) order by d.tanggal
         ), '[]'::jsonb)
  into v_harian
  from days d
  left join tx on tx.tanggal = d.tanggal
  left join ex on ex.tanggal = d.tanggal;

  -- 10 produk terlaris
  select coalesce(jsonb_agg(
           jsonb_build_object('product_name', p.product_name, 'qty', p.qty, 'total', p.total)
           order by p.qty desc, p.total desc
         ), '[]'::jsonb)
  into v_terlaris
  from (
    select ti.product_name,
           sum(ti.quantity)::bigint as qty,
           sum(ti.subtotal)::bigint as total
    from public.transaction_items ti
    join public.transactions t on t.id = ti.transaction_id
    where t.status = 'completed'
      and t.created_at >= p_from and t.created_at < p_to
    group by ti.product_name
    order by qty desc, total desc
    limit 10
  ) as p;

  -- Pengeluaran per kategori
  select coalesce(jsonb_agg(
           jsonb_build_object('category', k.category, 'total', k.total, 'count', k.jumlah)
           order by k.total desc
         ), '[]'::jsonb)
  into v_kategori
  from (
    select e.category,
           sum(e.amount)::bigint as total,
           count(*) as jumlah
    from public.expenses e
    where e.created_at >= p_from and e.created_at < p_to
    group by e.category
  ) as k;

  return jsonb_build_object(
    'total_pemasukan', v_pemasukan,
    'total_pengeluaran', v_pengeluaran,
    'laba_bersih', v_pemasukan - v_pengeluaran,
    'jumlah_transaksi', v_jumlah,
    'tunai', v_tunai,
    'qris', v_qris,
    'jumlah_dibatalkan', v_batal,
    'harian', v_harian,
    'produk_terlaris', v_terlaris,
    'pengeluaran_per_kategori', v_kategori
  );
end;
$$;

revoke execute on function public.get_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_report(timestamptz, timestamptz) to authenticated;

commit;
