import { sb } from "../config/supabase";

export const INACTIVE_MSG =
  "Akun tidak aktif atau belum terdaftar. Hubungi owner.";

// Ambil profil pengguna. Mengembalikan null jika profil tidak ada
// atau akun sudah dinonaktifkan.
export async function loadActiveProfile(userId) {
  const { data: profile, error } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile || profile.is_active === false) return null;
  return profile;
}
