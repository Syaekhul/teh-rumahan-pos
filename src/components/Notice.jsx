import { FiCheck, FiX } from "react-icons/fi";

// Pesan inline (error / sukses). Tidak menampilkan apa pun jika kosong.
export default function Notice({ type = "error", children, onClose, style }) {
  if (!children) return null;
  return (
    <div
      className={`alert ${type === "success" ? "alert-success" : "alert-error"}`}
      role={type === "error" ? "alert" : "status"}
      style={{
        marginBottom: 12,
        display: "flex",
        alignItems: "flex-start",
        gap: 6,
        ...style
      }}
    >
      {type === "success" && <FiCheck size={14} style={{ marginTop: 2 }} />}
      <div style={{ flex: 1 }}>{children}</div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pesan"
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "inherit",
            display: "flex"
          }}
        >
          <FiX size={14} />
        </button>
      )}
    </div>
  );
}
