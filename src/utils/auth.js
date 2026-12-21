import { sb } from "../config/supabase";

export const INACTIVE_MSG =
  "Akun tidak aktif atau belum terdaftar. Hubungi owner.";

// Ambil profil pengguna yang sedang login.
// Hasil: { profile } jika profil ada dan aktif, atau { profile: null, message }
// berisi pesan untuk ditampilkan ke pengguna. Penyebab sebenarnya selalu
// dicatat di console browser untuk membantu pengecekan.
export async function loadActiveProfile(userId) {
  const { data: profile, error } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("[auth] Gagal membaca profil:", error);
    return {
      profile: null,
      message: `Gagal memuat profil akun (${error.message}). Coba lagi atau hubungi owner.`
    };
  }
  if (!profile) {
    console.error(
      `[auth] Profil tidak ditemukan untuk user id ${userId}. ` +
        "Pastikan baris di tabel profiles sudah dibuat dengan id yang sama."
    );
    return { profile: null, message: INACTIVE_MSG };
  }
  if (profile.is_active === false) {
    console.error(`[auth] Profil ${userId} berstatus nonaktif.`);
    return { profile: null, message: INACTIVE_MSG };
  }
  return { profile, message: "" };
}
