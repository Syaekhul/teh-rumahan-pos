// Pengaturan umum aplikasi
export const STORE_NAME = "Es Teh Jumbo";

// Gambar QRIS statis toko (GoPay Merchant). Simpan file-nya di
// public/qris-gopay.png agar bisa diakses di /qris-gopay.png.
export const QRIS_IMAGE = "/qris-gopay.png";

// Harus sama dengan constraint chk_products_category di database
export const PRODUCT_CATEGORIES = ["Minuman", "Makanan", "Lainnya"];

export const EXPENSE_CATEGORIES = [
  "Es batu",
  "Cup / wadah",
  "Plastik",
  "Teh / bahan baku",
  "Lainnya"
];

// Bucket storage privat untuk foto bukti koreksi
export const CORRECTION_BUCKET = "corrections";

export const CORRECTION_STATUS = {
  pending: { label: "Menunggu", badge: "badge-amber" },
  approved: { label: "Disetujui", badge: "badge-green" },
  rejected: { label: "Ditolak", badge: "badge-red" }
};
