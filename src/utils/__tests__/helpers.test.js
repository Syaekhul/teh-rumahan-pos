import { describe, it, expect } from "vitest";
import { fmt, fmtCurrency, fmtTime, fmtDate } from "../helpers";

describe("fmt dan fmtCurrency", () => {
  it("pemisah ribuan titik", () => {
    expect(fmt(1500000)).toBe("1.500.000");
    expect(fmtCurrency(10000)).toBe("Rp 10.000");
  });

  it("nilai kosong menjadi 0", () => {
    expect(fmt(null)).toBe("0");
    expect(fmt(undefined)).toBe("0");
    expect(fmtCurrency(0)).toBe("Rp 0");
  });

  it("angka negatif tetap tampil", () => {
    expect(fmtCurrency(-2500)).toBe("Rp -2.500");
  });
});

describe("fmtTime dan fmtDate", () => {
  it("jam dan tanggal dalam WIB", () => {
    // 17:30 UTC = 00:30 WIB tanggal 22
    const iso = "2026-12-21T17:30:00Z";
    expect(fmtTime(iso)).toBe("00.30");
    expect(fmtDate(iso)).toBe("22 Des 2026");
  });
});
