// Modal konfirmasi dengan gaya bottom sheet yang sama seperti modal lain.
export default function ConfirmModal({
  title,
  children,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  danger = true,
  loading = false,
  confirmDisabled = false,
  onConfirm,
  onCancel
}) {
  return (
    <div className="modal-overlay" onClick={() => !loading && onCancel()}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-title">{title}</div>
        <div
          style={{
            fontSize: 14,
            color: "var(--text-secondary)",
            marginBottom: 20
          }}
        >
          {children}
        </div>
        <button
          className={`btn ${danger ? "btn-danger" : "btn-primary"} btn-full btn-lg`}
          onClick={onConfirm}
          disabled={loading || confirmDisabled}
        >
          {loading ? "Memproses..." : confirmLabel}
        </button>
        <button
          className="btn btn-ghost btn-full mt-8"
          onClick={onCancel}
          disabled={loading}
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
