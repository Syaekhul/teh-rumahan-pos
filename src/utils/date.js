// Helper tanggal dalam zona waktu WIB (Asia/Jakarta, UTC+7, tanpa DST).
export const TZ = "Asia/Jakarta";
const OFFSET = "+07:00";

// en-CA menghasilkan format YYYY-MM-DD
const ymdFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

// Tanggal WIB (YYYY-MM-DD) dari sebuah Date
export const toDateWIB = (date = new Date()) => ymdFormatter.format(date);

export const todayWIB = () => toDateWIB(new Date());

export const monthWIB = () => todayWIB().slice(0, 7);

// Tambah n hari ke string YYYY-MM-DD
export const addDays = (dateStr, n) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

const startOf = (dateStr) => `${dateStr}T00:00:00${OFFSET}`;

// Rentang satu hari WIB: from <= waktu < to
export const dayRangeWIB = (dateStr) => ({
  from: startOf(dateStr),
  to: startOf(addDays(dateStr, 1))
});

// Rentang satu bulan WIB (ym = YYYY-MM)
export const monthRangeWIB = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const next =
    m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: startOf(`${ym}-01`), to: startOf(`${next}-01`) };
};

// n hari terakhir termasuk hari ini (WIB)
export const lastNDaysRangeWIB = (n) => {
  const today = todayWIB();
  return {
    from: startOf(addDays(today, -(n - 1))),
    to: startOf(addDays(today, 1))
  };
};

// Rentang untuk filter "hari" | "minggu" | "bulan"
export const filterRangeWIB = (filter) => {
  if (filter === "minggu") return lastNDaysRangeWIB(7);
  if (filter === "bulan") return monthRangeWIB(monthWIB());
  return dayRangeWIB(todayWIB());
};

// Nama hari singkat (Sen, Sel, ...) untuk tanggal YYYY-MM-DD
export const weekdayShort = (dateStr) =>
  new Date(`${dateStr}T12:00:00${OFFSET}`).toLocaleDateString("id-ID", {
    weekday: "short",
    timeZone: TZ
  });

// Format panjang untuk tanggal YYYY-MM-DD, contoh "Senin, 21 Desember 2026"
export const fmtLongDate = (dateStr, options) =>
  new Date(`${dateStr}T12:00:00${OFFSET}`).toLocaleDateString("id-ID", {
    timeZone: TZ,
    ...(options || {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    })
  });
