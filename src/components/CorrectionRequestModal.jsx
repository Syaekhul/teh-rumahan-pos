import { useState } from "react";
import { FiImage, FiX } from "react-icons/fi";
import { sb } from "../config/supabase";
import { CORRECTION_BUCKET } from "../config/app";
import { fmtCurrency } from "../utils/helpers";
import { compressImage } from "../utils/image";
import { isNoteValid } from "../utils/note";
import Notice from "./Notice";
import NoteField from "./NoteField";

const MAX_PHOTO = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/png", "image/jpeg", "image/webp"];

// Kasir mengajukan koreksi atas transaksinya sendiri.
export default function CorrectionRequestModal({ tx, user, onClose, onSubmitted }) {
  const [reason, setReason] = useState("");
  const [proposedTotal, setProposedTotal] = useState("");
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setError("Foto harus berformat PNG, JPG, atau WebP.");
      return;
    }
    if (file.size > MAX_PHOTO) {
      setError("Ukuran foto maksimal 5 MB.");
      return;
    }
    setError("");
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(null);
    setPreview("");
  };

  const handleSubmit = async () => {
    if (saving) return;
    const text = reason.trim();
    if (!isNoteValid(text) || text.length > 500) {
      setError("Alasan wajib diisi, 5 sampai 500 karakter.");
      return;
    }
    let total = null;
    if (String(proposedTotal).trim() !== "") {
      if (!/^\d+$/.test(String(proposedTotal).trim())) {
        setError("Total yang benar harus berupa angka bulat 0 atau lebih.");
        return;
      }
      total = parseInt(proposedTotal, 10);
    }

    setSaving(true);
    setError("");

    let photoPath = null;
    if (photo) {
      try {
        const { blob, ext, type } = await compressImage(photo);
        photoPath = `${user.id}/${tx.id}-${Date.now()}.${ext}`;
        const { error: upErr } = await sb.storage
          .from(CORRECTION_BUCKET)
          .upload(photoPath, blob, { contentType: type, upsert: false });
        if (upErr) throw upErr;
      } catch (e) {
        console.error("[koreksi] gagal mengunggah foto:", e);
        setError("Gagal mengunggah foto: " + (e.message || e));
        setSaving(false);
        return;
      }
    }

    const { error: insErr } = await sb.from("correction_requests").insert({
      transaction_id: tx.id,
      requested_by: user.id,
      requested_by_name: user.profile?.name || user.email,
      reason: text,
      proposed_total: total,
      photo_path: photoPath
    });

    if (insErr) {
      console.error("[koreksi] gagal menyimpan pengajuan:", insErr);
      if (photoPath) {
        await sb.storage.from(CORRECTION_BUCKET).remove([photoPath]);
      }
      setError(
        insErr.code === "23505"
          ? "Transaksi ini sudah punya pengajuan yang sedang menunggu."
          : "Gagal mengirim pengajuan: " + insErr.message
      );
      setSaving(false);
      return;
    }

    setSaving(false);
    clearPhoto();
    onSubmitted();
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="modal-sheet">
        <div className="modal-handle" />
        <div className="modal-title">Ajukan Koreksi</div>

        <div
          style={{
            background: "var(--surface-2)",
            borderRadius: "var(--radius-sm)",
            padding: "10px 12px",
            marginBottom: 12,
            fontSize: 13
          }}
        >
          <div style={{ fontFamily: "DM Mono", fontSize: 12 }}>
            {tx.transaction_number}
          </div>
          <div style={{ fontWeight: 700, marginTop: 2 }}>
            Total tercatat: {fmtCurrency(tx.total)}
          </div>
        </div>

        <Notice>{error}</Notice>

        <NoteField
          label="Alasan koreksi"
          value={reason}
          onChange={setReason}
          placeholder="cth: Salah input jumlah, seharusnya 2 gelas bukan 3"
          disabled={saving}
        />

        <div className="form-group">
          <label className="form-label">Total yang benar (opsional, Rp)</label>
          <input
            className="form-input"
            type="number"
            inputMode="numeric"
            min="0"
            placeholder="cth: 10000"
            value={proposedTotal}
            onChange={(e) => setProposedTotal(e.target.value)}
            disabled={saving}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Foto bukti (opsional, maks 5 MB)</label>
          {preview ? (
            <div style={{ position: "relative", display: "inline-block" }}>
              <img
                src={preview}
                alt="Foto bukti"
                style={{
                  maxWidth: "100%",
                  maxHeight: 180,
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border)"
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={clearPhoto}
                disabled={saving}
                style={{ position: "absolute", top: 6, right: 6, padding: 4 }}
                aria-label="Hapus foto"
              >
                <FiX size={14} />
              </button>
            </div>
          ) : (
            <label
              className="btn btn-secondary btn-full"
              style={{ cursor: saving ? "default" : "pointer" }}
            >
              <FiImage size={15} /> Pilih foto
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhoto}
                disabled={saving}
                style={{ display: "none" }}
              />
            </label>
          )}
        </div>

        <button
          className="btn btn-primary btn-full btn-lg"
          onClick={handleSubmit}
          disabled={saving || !isNoteValid(reason)}
        >
          {saving ? "Mengirim..." : "Kirim Pengajuan"}
        </button>
        <button
          className="btn btn-ghost btn-full mt-8"
          onClick={onClose}
          disabled={saving}
        >
          Batal
        </button>
      </div>
    </div>
  );
}
