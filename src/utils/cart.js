// Perhitungan keranjang kasir (fungsi murni, tidak mengubah array asli).
// Item keranjang: { ...product, qty }

export const addItem = (cart, product) => {
  const exists = cart.find((item) => item.id === product.id);
  if (exists) {
    return cart.map((item) =>
      item.id === product.id ? { ...item, qty: item.qty + 1 } : item
    );
  }
  return [...cart, { ...product, qty: 1 }];
};

// Jumlah tidak bisa turun di bawah 1 (pakai removeItem untuk menghapus)
export const changeQty = (cart, id, delta) =>
  cart.map((item) => {
    if (item.id === id) {
      const newQty = item.qty + delta;
      return newQty > 0 ? { ...item, qty: newQty } : item;
    }
    return item;
  });

export const removeItem = (cart, id) => cart.filter((item) => item.id !== id);

export const cartTotal = (cart) =>
  cart.reduce((sum, item) => sum + item.price * item.qty, 0);

export const cartCount = (cart) => cart.reduce((sum, item) => sum + item.qty, 0);

// Ubah input uang tunai (boleh ada titik/spasi) menjadi angka; kosong = 0
export const parseCash = (value) =>
  parseInt(String(value ?? "").replace(/\D/g, ""), 10) || 0;

// Uang yang dibayar: tunai sesuai input, QRIS selalu pas dengan total
export const paidAmount = (method, cashInput, total) =>
  method === "tunai" ? parseCash(cashInput) : total;

export const isCashEnough = (method, cashInput, total) =>
  method !== "tunai" || parseCash(cashInput) >= total;

export const changeDue = (method, cashInput, total) =>
  method === "tunai" ? Math.max(0, parseCash(cashInput) - total) : 0;
