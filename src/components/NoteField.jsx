import { NOTE_MIN } from "../utils/note";

// Kolom catatan/alasan wajib (minimal NOTE_MIN karakter).

export default function NoteField({
  label = "Catatan",
  value,
  onChange,
  placeholder,
  maxLength = 500,
  disabled = false
}) {
  return (
    <div className="form-group" style={{ marginTop: 12 }}>
      <label className="form-label">{label}</label>
      <textarea
        className="form-input"
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        style={{ resize: "vertical", fontFamily: "inherit" }}
      />
      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
        Minimal {NOTE_MIN} karakter ({value.trim().length}/{maxLength})
      </div>
    </div>
  );
}
