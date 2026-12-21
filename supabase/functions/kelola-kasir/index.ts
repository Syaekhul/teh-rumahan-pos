// Edge Function: kelola-kasir
// Hanya owner aktif yang boleh memanggil fungsi ini.
//   { action: "create", name, email, password }  -> buat akun kasir baru
//   { action: "set_active", id, active }         -> aktifkan / nonaktifkan kasir
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Kunci admin: utamakan secret key baru (SUPABASE_SECRET_KEYS["default"]),
// lalu secret buatan sendiri SUPABASE_SECRET_KEY, terakhir legacy
// SUPABASE_SERVICE_ROLE_KEY.
function getAdminKey(): string | undefined {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      if (keys?.default) return keys.default;
      const first = Object.values(keys ?? {})[0];
      if (typeof first === "string") return first;
    } catch {
      // abaikan, coba sumber berikutnya
    }
  }
  return (
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Metode tidak diizinkan." }, 405);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const adminKey = getAdminKey();
  if (!url || !adminKey) {
    return json({ error: "Konfigurasi server belum lengkap." }, 500);
  }
  const admin = createClient(url, adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // --- Verifikasi pemanggil ---
  const token = (req.headers.get("Authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!token) {
    return json({ error: "Silakan login terlebih dahulu." }, 401);
  }
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return json({ error: "Sesi tidak valid. Silakan login ulang." }, 401);
  }
  const caller = userData.user;

  const { data: callerProfile } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", caller.id)
    .maybeSingle();
  if (!callerProfile || callerProfile.role !== "owner" || !callerProfile.is_active) {
    return json({ error: "Hanya owner yang boleh mengelola akun kasir." }, 403);
  }

  // --- Baca body ---
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Format permintaan tidak valid." }, 400);
  }

  // --- create ---
  if (body.action === "create") {
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!name) return json({ error: "Nama kasir wajib diisi." }, 400);
    if (!EMAIL_RE.test(email)) return json({ error: "Format email tidak valid." }, 400);
    if (password.length < 8) {
      return json({ error: "Password minimal 8 karakter." }, 400);
    }

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name },
      });
    if (createError || !created?.user) {
      const msg = createError?.message?.toLowerCase() ?? "";
      if (msg.includes("already") || msg.includes("registered") || msg.includes("exists")) {
        return json({ error: "Email sudah terdaftar." }, 409);
      }
      return json({ error: "Gagal membuat akun kasir." }, 500);
    }

    const { error: profileError } = await admin
      .from("profiles")
      .insert({ id: created.user.id, name, role: "kasir" });
    if (profileError) {
      // Batalkan akun login agar tidak ada akun tanpa profil.
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: "Gagal menyimpan profil kasir." }, 500);
    }

    return json({ ok: true, id: created.user.id });
  }

  // --- set_active ---
  if (body.action === "set_active") {
    const id = String(body.id ?? "");
    const active = body.active;
    if (!id || typeof active !== "boolean") {
      return json({ error: "Data tidak lengkap." }, 400);
    }
    if (id === caller.id) {
      return json({ error: "Tidak bisa menonaktifkan akun sendiri." }, 400);
    }

    const { data: target } = await admin
      .from("profiles")
      .select("role")
      .eq("id", id)
      .maybeSingle();
    if (!target) return json({ error: "Akun tidak ditemukan." }, 404);
    if (target.role !== "kasir") {
      return json({ error: "Hanya akun kasir yang bisa diubah statusnya." }, 400);
    }

    const { error: updateError } = await admin
      .from("profiles")
      .update({ is_active: active })
      .eq("id", id);
    if (updateError) {
      return json({ error: "Gagal mengubah status akun." }, 500);
    }

    const { error: banError } = await admin.auth.admin.updateUserById(id, {
      ban_duration: active ? "none" : "876000h",
    });
    if (banError) {
      return json(
        { error: "Status profil diubah, tetapi gagal mengubah akses login." },
        500,
      );
    }

    return json({ ok: true });
  }

  return json({ error: "Aksi tidak dikenal." }, 400);
});
