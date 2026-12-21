import { describe, it, expect, vi, afterEach } from "vitest";
import {
  toDateWIB,
  todayWIB,
  monthWIB,
  addDays,
  dayRangeWIB,
  monthRangeWIB,
  lastNDaysRangeWIB,
  filterRangeWIB,
  fmtLongDate
} from "../date";

afterEach(() => {
  vi.useRealTimers();
});

describe("toDateWIB", () => {
  it("memakai tanggal WIB, bukan UTC", () => {
    // 16:59 UTC = 23:59 WIB (masih tanggal yang sama)
    expect(toDateWIB(new Date("2026-12-21T16:59:59Z"))).toBe("2026-12-21");
    // 17:00 UTC = 00:00 WIB hari berikutnya
    expect(toDateWIB(new Date("2026-12-21T17:00:00Z"))).toBe("2026-12-22");
  });

  it("pergantian tahun mengikuti WIB", () => {
    expect(toDateWIB(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
    expect(toDateWIB(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
  });
});

describe("todayWIB dan monthWIB", () => {
  it("mengikuti jam sistem dalam WIB", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T17:30:00Z")); // 1 Des 00:30 WIB
    expect(todayWIB()).toBe("2026-12-01");
    expect(monthWIB()).toBe("2026-12");
  });
});

describe("addDays", () => {
  it("melewati akhir bulan, Februari, dan akhir tahun", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // tahun kabisat
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-12-21", -6)).toBe("2026-12-15");
  });
});

describe("dayRangeWIB", () => {
  it("rentang [00:00 WIB, 00:00 WIB besok)", () => {
    expect(dayRangeWIB("2026-12-21")).toEqual({
      from: "2026-12-21T00:00:00+07:00",
      to: "2026-12-22T00:00:00+07:00"
    });
    expect(dayRangeWIB("2026-12-31").to).toBe("2027-01-01T00:00:00+07:00");
  });

  it("sama dengan 17:00 UTC hari sebelumnya", () => {
    const { from } = dayRangeWIB("2026-12-21");
    expect(new Date(from).toISOString()).toBe("2026-12-20T17:00:00.000Z");
  });
});

describe("monthRangeWIB", () => {
  it("bulan biasa", () => {
    expect(monthRangeWIB("2026-12")).toEqual({
      from: "2026-12-01T00:00:00+07:00",
      to: "2027-01-01T00:00:00+07:00"
    });
  });

  it("Februari berakhir di 1 Maret", () => {
    expect(monthRangeWIB("2026-02")).toEqual({
      from: "2026-02-01T00:00:00+07:00",
      to: "2026-03-01T00:00:00+07:00"
    });
    expect(monthRangeWIB("2028-02").to).toBe("2028-03-01T00:00:00+07:00");
  });

  it("September ke Oktober (angka dua digit)", () => {
    expect(monthRangeWIB("2026-09").to).toBe("2026-10-01T00:00:00+07:00");
  });
});

describe("lastNDaysRangeWIB dan filterRangeWIB", () => {
  it("7 hari terakhir termasuk hari ini", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T18:00:00Z")); // 22 Des 01:00 WIB
    expect(lastNDaysRangeWIB(7)).toEqual({
      from: "2026-12-16T00:00:00+07:00",
      to: "2026-12-23T00:00:00+07:00"
    });
    expect(filterRangeWIB("minggu")).toEqual(lastNDaysRangeWIB(7));
    expect(filterRangeWIB("hari")).toEqual(dayRangeWIB("2026-12-22"));
    expect(filterRangeWIB("bulan")).toEqual(monthRangeWIB("2026-12"));
  });
});

describe("fmtLongDate", () => {
  it("format panjang bahasa Indonesia", () => {
    expect(fmtLongDate("2026-12-21")).toBe("Senin, 21 Desember 2026");
  });
});
