// Aturan catatan/alasan wajib di modal owner dan kasir
export const NOTE_MIN = 5;

export const isNoteValid = (note) => (note || "").trim().length >= NOTE_MIN;
