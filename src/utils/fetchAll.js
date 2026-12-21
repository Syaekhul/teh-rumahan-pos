// Ambil semua baris dari query Supabase per halaman (default 1000 baris),
// karena Supabase membatasi jumlah baris per permintaan.
// buildQuery: fungsi yang mengembalikan query builder BARU setiap dipanggil,
// dan sebaiknya sudah diurutkan (order) agar halaman tidak tumpang tindih.
export async function fetchAll(buildQuery, pageSize = 1000) {
  const rows = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await buildQuery().range(
      start,
      start + pageSize - 1
    );
    if (error) return { data: rows, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return { data: rows, error: null };
  }
}
