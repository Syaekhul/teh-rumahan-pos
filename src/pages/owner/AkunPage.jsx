import { useState, useEffect } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { sb } from "../../config/supabase";
import { FiCheck, FiPlus, FiUsers, FiLogOut } from "react-icons/fi";

// Panggil Edge Function kelola-kasir dan kembalikan pesan error yang jelas.
async function callKelolaKasir(body) {
  const { data, error } = await sb.functions.invoke("kelola-kasir", { body });
  if (error) {
    let message = error.message || "Gagal menghubungi server.";
    if (error instanceof FunctionsHttpError) {
      try {
        const payload = await error.context.json();
        if (payload?.error) message = payload.error;
      } catch {
        // biarkan pesan bawaan
      }
    }
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export default function AkunPage({ user, onLogout }) {
  const [users, setUsers] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusLoading, setStatusLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadUsers = async () => {
      const { data, error } = await sb
        .from("profiles")
        .select("*")
        .order("created_at");
      if (cancelled) return;
      if (error) setError("Gagal memuat daftar pengguna: " + error.message);
      setUsers(data || []);
    };
    loadUsers();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const handleAddKasir = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError("Semua field wajib diisi.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password minimal 8 karakter.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await callKelolaKasir({
        action: "create",
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password
      });
      setSuccess(
        `Akun kasir "${form.name.trim()}" berhasil dibuat dan langsung bisa dipakai login.`
      );
      setForm({ name: "", email: "", password: "" });
      setShowForm(false);
      reload();
    } catch (e) {
      setError(e.message || "Gagal membuat akun kasir.");
    }
    setLoading(false);
  };

  const handleSetActive = async (u, active) => {
    setStatusLoading(true);
    setError("");
    setSuccess("");
    try {
      await callKelolaKasir({ action: "set_active", id: u.id, active });
      setSuccess(
        active
          ? `Akun "${u.name}" sudah diaktifkan kembali.`
          : `Akun "${u.name}" sudah dinonaktifkan dan tidak bisa login.`
      );
    } catch (e) {
      setError(e.message || "Gagal mengubah status akun.");
    }
    setStatusLoading(false);
    setStatusTarget(null);
    reload();
  };

  return (
    <div className="page-content">
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
        Akun & Pengaturan
      </div>

      <div className="card card-padded" style={{ marginBottom: 12 }}>
        <div
          style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 4 }}
        >
          Login sebagai
        </div>
        <div style={{ fontWeight: 700, marginBottom: 2 }}>
          {user.profile?.name || "Owner"}
        </div>
        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {user.email}
        </div>
        <span className="badge badge-green" style={{ marginTop: 8 }}>
          Owner
        </span>
      </div>

      {success && (
        <div className="alert alert-success" style={{ marginBottom: 12 }}>
          <FiCheck size={14} /> {success}
        </div>
      )}
      {error && !showForm && (
        <div className="alert alert-error" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="card card-padded" style={{ marginBottom: 12 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12
          }}
        >
          <div className="section-title" style={{ marginBottom: 0 }}>
            Daftar Pengguna
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              setShowForm(true);
              setError("");
              setSuccess("");
            }}
          >
            <FiPlus size={13} />
            Tambah Kasir
          </button>
        </div>
        {users.map((u) => {
          const active = u.is_active !== false;
          return (
            <div key={u.id} className="product-list-item">
              <div className="product-list-info">
                <div
                  className="product-list-name"
                  style={{
                    color: active ? "var(--text-primary)" : "var(--text-muted)"
                  }}
                >
                  {u.name}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <span
                    className={`badge ${u.role === "owner" ? "badge-green" : "badge-blue"}`}
                    style={{ display: "inline-flex" }}
                  >
                    {u.role === "owner" ? "Owner" : "Kasir"}
                  </span>
                  <span
                    className={`badge ${active ? "badge-green" : "badge-red"}`}
                    style={{ display: "inline-flex" }}
                  >
                    {active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
              </div>
              {u.role === "kasir" && (
                <button
                  className={`btn ${active ? "btn-danger" : "btn-secondary"} btn-sm`}
                  onClick={() => setStatusTarget({ user: u, active: !active })}
                  disabled={statusLoading}
                >
                  {active ? "Nonaktifkan" : "Aktifkan"}
                </button>
              )}
            </div>
          );
        })}
        {users.length === 0 && (
          <div className="empty-state" style={{ padding: "16px 0" }}>
            <p>Belum ada pengguna</p>
          </div>
        )}
      </div>

      <div className="card card-padded">
        <button className="btn btn-danger btn-full" onClick={onLogout}>
          <FiLogOut size={16} />
          Keluar
        </button>
      </div>

      {showForm && (
        <div
          className="modal-overlay"
          onClick={(e) =>
            e.target === e.currentTarget && !loading && setShowForm(false)
          }
        >
          <div className="modal-sheet">
            <div className="modal-handle" />
            <div className="modal-title">Tambah Akun Kasir</div>
            {error && (
              <div className="alert alert-error" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Nama Kasir</label>
              <input
                className="form-input"
                placeholder="Nama lengkap"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                className="form-input"
                type="email"
                placeholder="email@kasir.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                className="form-input"
                type="password"
                placeholder="Minimal 8 karakter"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                autoComplete="new-password"
              />
            </div>
            <button
              className="btn btn-primary btn-full btn-lg"
              onClick={handleAddKasir}
              disabled={loading}
            >
              {loading ? (
                <div
                  className="spinner"
                  style={{
                    width: 16,
                    height: 16,
                    borderColor: "rgba(255,255,255,0.3)",
                    borderTopColor: "#fff"
                  }}
                />
              ) : (
                <>
                  <FiUsers size={16} color="#fff" />
                  Buat Akun Kasir
                </>
              )}
            </button>
            <button
              className="btn btn-ghost btn-full mt-8"
              onClick={() => setShowForm(false)}
              disabled={loading}
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {statusTarget && (
        <div
          className="modal-overlay"
          onClick={() => !statusLoading && setStatusTarget(null)}
        >
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">
              {statusTarget.active ? "Aktifkan" : "Nonaktifkan"} Akun Kasir?
            </div>
            <p
              style={{
                fontSize: 14,
                color: "var(--text-secondary)",
                marginBottom: 20
              }}
            >
              {statusTarget.active ? (
                <>
                  Akun <strong>{statusTarget.user.name}</strong> akan bisa login
                  kembali.
                </>
              ) : (
                <>
                  Akun <strong>{statusTarget.user.name}</strong> tidak akan bisa
                  login lagi. Riwayat transaksinya tetap tersimpan, dan akun ini
                  bisa diaktifkan kembali kapan saja.
                </>
              )}
            </p>
            <button
              className={`btn ${statusTarget.active ? "btn-primary" : "btn-danger"} btn-full btn-lg`}
              onClick={() =>
                handleSetActive(statusTarget.user, statusTarget.active)
              }
              disabled={statusLoading}
            >
              {statusLoading
                ? "Memproses..."
                : statusTarget.active
                  ? "Ya, Aktifkan"
                  : "Ya, Nonaktifkan"}
            </button>
            <button
              className="btn btn-ghost btn-full mt-8"
              onClick={() => setStatusTarget(null)}
              disabled={statusLoading}
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
