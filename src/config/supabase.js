import { createClient } from "@supabase/supabase-js";

// Diisi dari file .env (lokal) atau Environment Variables di hosting.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  const message =
    "Konfigurasi Supabase belum diisi. Isi VITE_SUPABASE_URL dan " +
    "VITE_SUPABASE_KEY di file .env (lihat .env.example) atau di " +
    "Environment Variables hosting, lalu jalankan/deploy ulang.";
  // Tampilkan juga di layar, bukan hanya di console
  const root = typeof document !== "undefined" && document.getElementById("root");
  if (root) {
    root.textContent = message;
    root.style.cssText = "padding:24px;font-family:sans-serif;color:#c0392b";
  }
  throw new Error(message);
}

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
