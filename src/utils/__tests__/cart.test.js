import { describe, it, expect } from "vitest";
import {
  addItem,
  changeQty,
  removeItem,
  cartTotal,
  cartCount,
  parseCash,
  paidAmount,
  isCashEnough,
  changeDue
} from "../cart";

const tehManis = { id: "a", name: "Es Teh Manis", price: 5000 };
const lemonTea = { id: "b", name: "Lemon Tea", price: 8000 };

describe("keranjang", () => {
  it("menambah produk baru dan menaikkan jumlah produk yang sama", () => {
    let cart = addItem([], tehManis);
    cart = addItem(cart, lemonTea);
    cart = addItem(cart, tehManis);
    expect(cart).toEqual([
      { ...tehManis, qty: 2 },
      { ...lemonTea, qty: 1 }
    ]);
  });

  it("tidak mengubah array asli", () => {
    const cart = [{ ...tehManis, qty: 1 }];
    addItem(cart, tehManis);
    expect(cart[0].qty).toBe(1);
  });

  it("jumlah tidak bisa di bawah 1", () => {
    const cart = [{ ...tehManis, qty: 1 }];
    expect(changeQty(cart, "a", -1)[0].qty).toBe(1);
    expect(changeQty(cart, "a", 2)[0].qty).toBe(3);
    expect(changeQty(cart, "x", 5)).toEqual(cart);
  });

  it("menghapus item", () => {
    const cart = [
      { ...tehManis, qty: 1 },
      { ...lemonTea, qty: 2 }
    ];
    expect(removeItem(cart, "a")).toEqual([{ ...lemonTea, qty: 2 }]);
  });

  it("total dan jumlah item", () => {
    const cart = [
      { ...tehManis, qty: 3 },
      { ...lemonTea, qty: 2 }
    ];
    expect(cartTotal(cart)).toBe(31000);
    expect(cartCount(cart)).toBe(5);
    expect(cartTotal([])).toBe(0);
  });
});

describe("pembayaran", () => {
  it("membaca input uang tunai", () => {
    expect(parseCash("20000")).toBe(20000);
    expect(parseCash("20.000")).toBe(20000);
    expect(parseCash("")).toBe(0);
    expect(parseCash(null)).toBe(0);
    expect(parseCash("abc")).toBe(0);
  });

  it("tunai: cukup atau kurang, dan kembalian", () => {
    expect(isCashEnough("tunai", "10000", 10000)).toBe(true);
    expect(isCashEnough("tunai", "9999", 10000)).toBe(false);
    expect(isCashEnough("tunai", "", 10000)).toBe(false);
    expect(paidAmount("tunai", "50000", 31000)).toBe(50000);
    expect(changeDue("tunai", "50000", 31000)).toBe(19000);
    expect(changeDue("tunai", "1000", 31000)).toBe(0);
  });

  it("QRIS selalu pas dengan total", () => {
    expect(isCashEnough("qris", "", 31000)).toBe(true);
    expect(paidAmount("qris", "999999", 31000)).toBe(31000);
    expect(changeDue("qris", "999999", 31000)).toBe(0);
  });
});
