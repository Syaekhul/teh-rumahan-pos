import { useState, useEffect } from "react";
import { sb } from "../../config/supabase";
import { fmtCurrency } from "../../utils/helpers";
import { PRODUCT_CATEGORIES } from "../../config/app";
import Notice from "../../components/Notice";
import ConfirmModal from "../../components/ConfirmModal";
import {
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiBox,
  FiImage,
  FiUpload
} from "react-icons/fi";

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: "",
    price: "",
    category: PRODUCT_CATEGORIES[0],
    is_active: true,
    image_url: ""
  });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadProducts = async () => {
      const { data, error } = await sb
        .from("products")
        .select("*")
        .order("name");
      if (cancelled) return;
      if (error) setPageError("Gagal memuat produk: " + error.message);
      setProducts(data || []);
    };
    loadProducts();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const openForm = (p = null) => {
    setEditing(p);
    setForm(
      p
        ? {
            name: p.name,
            price: String(p.price),
            category: p.category,
            is_active: p.is_active,
            image_url: p.image_url || ""
          }
        : {
            name: "",
            price: "",
            category: PRODUCT_CATEGORIES[0],
            is_active: true,
            image_url: ""
          }
    );
    setImageFile(null);
    setImagePreview(p?.image_url || "");
    setFormError("");
    setShowForm(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        // Limit 2MB
        setFormError("Ukuran gambar maksimal 2MB.");
        return;
      }
      setFormError("");
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file)); // Buat preview lokal
    }
  };

  const handleSave = async () => {
    if (loading) return;
    const name = form.name.trim();
    const priceText = String(form.price).trim();
    if (!name || !priceText) {
      setFormError("Nama dan harga wajib diisi.");
      return;
    }
    if (!/^\d+$/.test(priceText) || parseInt(priceText, 10) <= 0) {
      setFormError("Harga harus berupa bilangan bulat lebih dari 0.");
      return;
    }
    const price = parseInt(priceText, 10);

    setFormError("");
    setLoading(true);
    let uploadedPath = null;
    let finalImageUrl = form.image_url;

    // 1. Jika ada file gambar baru yang dipilih, upload ke Supabase Storage
    if (imageFile) {
      const fileExt = imageFile.name.split(".").pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `public/${fileName}`;

      const { error: uploadError } = await sb.storage
        .from("products")
        .upload(filePath, imageFile);

      if (uploadError) {
        setFormError("Gagal mengunggah gambar: " + uploadError.message);
        setLoading(false);
        return;
      }
      uploadedPath = filePath;

      // Ambil URL publik dari gambar yang baru diupload
      const { data: publicUrlData } = sb.storage
        .from("products")
        .getPublicUrl(filePath);
      finalImageUrl = publicUrlData.publicUrl;
    }

    // 2. Simpan data ke tabel database products
    const payload = {
      name,
      price,
      category: form.category,
      is_active: form.is_active,
      image_url: finalImageUrl
    };

    const { error: saveError } = editing
      ? await sb.from("products").update(payload).eq("id", editing.id)
      : await sb.from("products").insert(payload);

    if (saveError) {
      // Hapus gambar yang sudah terunggah agar tidak menjadi file yatim.
      if (uploadedPath) {
        await sb.storage.from("products").remove([uploadedPath]);
      }
      setFormError("Gagal menyimpan produk: " + saveError.message);
      setLoading(false);
      return;
    }

    setPageError("");
    reload();
    setShowForm(false);
    setLoading(false);
  };

  const handleToggle = async (p) => {
    const { error } = await sb
      .from("products")
      .update({ is_active: !p.is_active })
      .eq("id", p.id);
    if (error) {
      setPageError("Gagal mengubah status produk: " + error.message);
    } else {
      setPageError("");
    }
    reload();
  };

  const handleDelete = async (product) => {
    setDeleting(true);
    const { data, error } = await sb
      .from("products")
      .delete()
      .eq("id", product.id)
      .select("id");
    setDeleting(false);
    setDeleteTarget(null);
    if (!error && !data?.length) {
      setPageError(
        "Gagal menghapus produk (tidak ada izin atau data sudah tidak ada)."
      );
    } else if (error) {
      setPageError(
        error.code === "23503"
          ? "Produk ini sudah pernah terjual sehingga tidak bisa dihapus. Nonaktifkan saja agar tidak tampil di kasir."
          : "Gagal menghapus produk: " + error.message
      );
    } else {
      setPageError("");
    }
    reload();
  };

  return (
    <div className="page-content">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 16
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 700 }}>Kelola Produk</div>
        <button className="btn btn-primary btn-sm" onClick={() => openForm()}>
          <FiPlus size={14} />
          Tambah
        </button>
      </div>

      <Notice onClose={() => setPageError("")}>{pageError}</Notice>

      <div className="card card-padded">
        {products.map((p) => (
          <div
            key={p.id}
            className="product-list-item"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "12px 0",
              borderBottom: "1px dashed var(--border)"
            }}
          >
            {/* Thumbnail Gambar */}
            <div
              style={{
                width: "50px",
                height: "50px",
                borderRadius: "var(--radius-sm)",
                background: "var(--surface-2)",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}
            >
              {p.image_url ? (
                <img
                  src={p.image_url}
                  alt={p.name}
                  style={{ width: "100%", height: "100%", objectFit: "fill" }}
                />
              ) : (
                <FiImage size={20} color="var(--border)" />
              )}
            </div>

            <div className="product-list-info" style={{ flex: 1 }}>
              <div
                className="product-list-name"
                style={{
                  color: p.is_active
                    ? "var(--text-primary)"
                    : "var(--text-muted)"
                }}
              >
                {p.name}
              </div>
              <div className="product-list-price">{fmtCurrency(p.price)}</div>
              <div style={{ display: "flex", gap: "6px", marginTop: "4px" }}>
                <span
                  className={`badge ${p.is_active ? "badge-green" : "badge-amber"}`}
                >
                  {p.is_active ? "Aktif" : "Nonaktif"}
                </span>
                <span
                  className="badge"
                  style={{
                    background: "var(--surface-2)",
                    color: "var(--text-secondary)"
                  }}
                >
                  {p.category}
                </span>
              </div>
            </div>

            <div
              className="product-list-actions"
              style={{ display: "flex", flexDirection: "column", gap: "6px" }}
            >
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => handleToggle(p)}
              >
                {p.is_active ? "Nonaktif" : "Aktif"}
              </button>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => openForm(p)}
                >
                  <FiEdit2 size={13} />
                </button>
                <button
                  className="btn btn-danger btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => setDeleteTarget(p)}
                >
                  <FiTrash2 size={13} />
                </button>
              </div>
            </div>
          </div>
        ))}
        {products.length === 0 && (
          <div className="empty-state" style={{ padding: "30px 0" }}>
            <FiBox size={28} color="var(--text-muted)" />
            <p>Belum ada produk</p>
          </div>
        )}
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
            <div className="modal-title">
              {editing ? "Edit Produk" : "Tambah Produk"}
            </div>

            <Notice>{formError}</Notice>

            {/* Bagian Upload Gambar */}
            <div
              className="form-group"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                marginBottom: "20px"
              }}
            >
              <label
                className="form-label"
                style={{ width: "100%", textAlign: "left" }}
              >
                Gambar Produk (Opsional)
              </label>

              <div
                style={{
                  position: "relative",
                  width: "120px",
                  height: "120px",
                  borderRadius: "var(--radius)",
                  background: "var(--surface-2)",
                  border: "1px dashed var(--border)",
                  overflow: "hidden",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "8px"
                }}
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Preview"
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "fill"
                    }}
                  />
                ) : (
                  <FiImage size={32} color="var(--text-muted)" />
                )}

                {/* Input File Tersembunyi tapi menutupi seluruh kotak area */}
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  onChange={handleImageChange}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: "100%",
                    opacity: 0,
                    cursor: "pointer"
                  }}
                  title="Klik untuk upload gambar"
                />
              </div>
              <div
                style={{
                  fontSize: "11px",
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px"
                }}
              >
                <FiUpload size={12} /> Klik area kotak untuk{" "}
                {imagePreview ? "mengganti" : "mengunggah"} gambar
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Nama Produk</label>
              <input
                className="form-input"
                placeholder="Es Teh Jumbo"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px"
              }}
            >
              <div className="form-group">
                <label className="form-label">Harga (Rp)</label>
                <input
                  className="form-input"
                  type="number"
                  placeholder="5000"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  inputMode="numeric"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Kategori</label>
                <select
                  className="form-input"
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              className="btn btn-primary btn-full btn-lg"
              onClick={handleSave}
              disabled={loading}
              style={{ marginTop: "10px" }}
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
                "Simpan Produk"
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

      {deleteTarget && (
        <ConfirmModal
          title="Hapus Produk?"
          confirmLabel="Ya, Hapus"
          loading={deleting}
          onConfirm={() => handleDelete(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        >
          Produk <strong>{deleteTarget.name}</strong> akan dihapus. Produk yang
          sudah pernah terjual tidak bisa dihapus, hanya bisa dinonaktifkan.
        </ConfirmModal>
      )}
    </div>
  );
}
