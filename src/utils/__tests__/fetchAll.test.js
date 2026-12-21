import { describe, it, expect, vi } from "vitest";
import { fetchAll } from "../fetchAll";

// Tiruan query builder Supabase: hanya mendukung .range(from, to)
const makeBuilder = (rows, { failAt } = {}) => {
  const calls = [];
  const build = vi.fn(() => ({
    range: async (from, to) => {
      calls.push([from, to]);
      if (failAt !== undefined && from === failAt) {
        return { data: null, error: { message: "gagal" } };
      }
      return { data: rows.slice(from, to + 1), error: null };
    }
  }));
  return { build, calls };
};

const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i }));

describe("fetchAll", () => {
  it("mengambil semua halaman sampai halaman terakhir tidak penuh", async () => {
    const { build, calls } = makeBuilder(rows(25));
    const { data, error } = await fetchAll(build, 10);
    expect(error).toBeNull();
    expect(data).toHaveLength(25);
    expect(data[24].id).toBe(24);
    expect(calls).toEqual([
      [0, 9],
      [10, 19],
      [20, 29]
    ]);
    expect(build).toHaveBeenCalledTimes(3);
  });

  it("jumlah pas kelipatan halaman meminta satu halaman kosong", async () => {
    const { build, calls } = makeBuilder(rows(20));
    const { data } = await fetchAll(build, 10);
    expect(data).toHaveLength(20);
    expect(calls).toHaveLength(3);
  });

  it("tanpa data", async () => {
    const { build } = makeBuilder([]);
    const { data, error } = await fetchAll(build, 10);
    expect(data).toEqual([]);
    expect(error).toBeNull();
  });

  it("berhenti dan mengembalikan error beserta data yang sudah terambil", async () => {
    const { build } = makeBuilder(rows(25), { failAt: 10 });
    const { data, error } = await fetchAll(build, 10);
    expect(error).toEqual({ message: "gagal" });
    expect(data).toHaveLength(10);
  });

  it("ukuran halaman bawaan 1000 baris", async () => {
    const { build, calls } = makeBuilder(rows(1500));
    const { data } = await fetchAll(build);
    expect(data).toHaveLength(1500);
    expect(calls[0]).toEqual([0, 999]);
  });
});
