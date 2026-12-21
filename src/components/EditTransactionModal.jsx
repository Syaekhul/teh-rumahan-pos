import { useState, useEffect } from "react";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { sb } from "../config/supabase";
import { fmtCurrency } from "../utils/helpers";
import { isNoteValid } from "../utils/note";
import Notice from "./Notice";
import NoteField from "./NoteField";

let lineSeq = 0;
const newLine = (item = {}) => ({
  key: ++lineSeq,
  product_id: item.product_id || "",
  quantity: String(item.quantity ?? 1),
  // Harga disimpan sebagai teks; kosong = pakai harga produk saat ini
  price: item.product_price != null ? String(item.product_price) : ""
});

const isWholeNumber = (v) => /^\d+$/.test(String(v).trim());

// Owner mengedit isi dan pembayaran transaksi (opsional dari pengajuan koreksi).
export default function EditTransactionModal({
  tx,
  correction = null,
  onClose,
  onSaved
}) {
  const [products, setProducts] = useState({ loaded: false, list: [], error: "" });
  const [lines, setLines] = useState(() =>
    (tx.transaction_items || []).length > 0
      ? tx.transaction_items.map(newLine)
      : [newLine()]
  );
  const [paymentMethod, setPaymentMethod] = useState(tx.payment_method);
  const [amountPaid, setAmountPaid] = useState(
    tx.payment_method === "tunai" && tx.amount_paid != null
      ? String(tx.amount_paid)
      : ""
  );
  const [note, setNote] = useState(
    correction ? `Koreksi atas pengajuan: ${correction.reason}`.slice(0, 500) : ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      // Termasuk produk nonaktif, karena transaksi lama bisa memakainya
      const { data, error } = await sb
        .from("products")
        .select("id, name, price, is_active")
        .order("name");
      if (cancelled) return;
      if (error) console.error("[edit transaksi] gagal memuat produk:", error);
      setProducts({
        loaded: true,
        list: data || [],
        error: error ? "Gagal memuat produk: " + error.message : ""
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const productById = Object.fromEntries(products.list.map((p) => [p.id, p]));

  const lineInfo = lines.map((l) => {
    const product = productById[l.product_id];
    const qtyOk = isWholeNumber(l.quantity) && +l.quantity >= 1 && +l.quantity <= 999;
    const priceOk = l.price.trim() === "" || isWholeNumber(l.price);
    const unit =
      l.price.trim() !== "" && priceOk ? +l.price : product ? product.price : 0;
    return {
      ...l,
      product,
      qtyOk,
      priceOk,
      unit,
      subtotal: qtyOk ? unit * +l.quantity : 0
    };
  });
  const total = lineInfo.reduce((s, l) => s + l.subtotal, 0);
  const paid = isWholeNumber(amountPaid) ? +amountPaid : 0;
  const change = paymentMethod === "tunai" ? paid - total : 0;

  const updateLine = (key, patch) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key) =>
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));

  const handleSave = async () => {
    if (saving) return;
    if (lineInfo.some((l) => !l.product)) {
      setError("Pilih produk untuk setiap baris.");
      return;
    }
    if (lineInfo.some((l) => !l.qtyOk)) {
      setError("Jumlah setiap item harus 1 sampai 999.");
      return;
    }
    if (lineInfo.some((l) => !l.priceOk)) {
      setError("Harga harus berupa angka bulat 0 atau lebih (kosongkan untuk harga produk).");
      return;
    }
    if (paymentMethod === "tunai" && (!isWholeNumber(amountPaid) || paid < total)) {
      setError("Uang tunai harus diisi dan tidak boleh kurang dari total.");
      return;
    }
    if (!isNoteValid(note)) {
      setError("Catatan perubahan wajib diisi (minimal 5 karakter).");
      return;
    }

    setSaving(true);
    setError("");
    const { data, error: rpcErr } = await sb.rpc("owner_edit_transaction", {
      p_transaction_id: tx.id,
      p_items: lineInfo.map((l) => ({
        product_id: l.product_id,
        quantity: +l.quantity,
        ...(l.price.trim() !== "" ? { product_price: +l.price } : {})
      })),
      p_payment_method: paymentMethod,
      p_amount_paid: paymentMethod === "tunai" ? paid : null,
      p_note: note.trim(),
      p_correction_id: correction?.id ?? null
    });
    setSaving(false);

    if (rpcErr) {
      console.error("[edit transaksi] gagal:", rpcErr);
      setError("Gagal menyimpan perubahan: " + rpcErr.message);
      return;
    }
    onSaved(data);
  };

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div className="modal-sheet">
        <div className="modal-handle" />
        <div className="modal-title">Edit Transaksi</div>
        <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 12 }}>
          <span style={{ fontFamily: "DM Mono" }}>{tx.transaction_number}</span>{" "}
          · total lama {fmtCurrency(tx.total)}
          {correction?.proposed_total != null && (
            <> · usulan kasir {fmtCurrency(correction.proposed_total)}</>
          )}
        </div>

        <Notice>{products.error || error}</Notice>

        {!products.loaded ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 20 }}>
            <div className="spinner" />
          </div>
        ) : (
          <>
            {lineInfo.map((l) => (
              <div
                key={l.key}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-sm)",
                  padding: 10,
                  marginBottom: 8
                }}
              >
                <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                  <select
                    className="form-input"
                    value={l.product_id}
                    onChange={(e) =>
                      updateLine(l.key, { product_id: e.target.value })
                    }
                    disabled={saving}
                    style={{ flex: 1 }}
                  >
                    <option value="">Pilih produk...</option>
                    {products.list.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.is_active ? "" : " (nonaktif)"}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => removeLine(l.key)}
                    disabled={saving || lines.length === 1}
                    aria-label="Hapus baris"
                  >
                    <FiTrash2 size={13} />
                  </button>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "80px 1fr auto",
                    gap: 6,
                    alignItems: "center"
                  }}
                >
                  <input
                    className="form-input"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="999"
                    value={l.quantity}
                    onChange={(e) => updateLine(l.key, { quantity: e.target.value })}
                    disabled={saving}
                    aria-label="Jumlah"
                  />
                  <input
                    className="form-input"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={l.price}
                    placeholder={
                      l.product ? `Harga produk ${fmtCurrency(l.product.price)}` : "Harga"
                    }
                    onChange={(e) => updateLine(l.key, { price: e.target.value })}
                    disabled={saving}
                    aria-label="Harga satuan"
                  />
                  <div
                    style={{
                      fontFamily: "DM Mono",
                      fontSize: 13,
                      fontWeight: 600,
                      minWidth: 80,
                      textAlign: "right"
                    }}
                  >
                    {fmtCurrency(l.subtotal)}
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-secondary btn-full btn-sm"
              onClick={() => setLines((prev) => [...prev, newLine()])}
              disabled={saving}
              style={{ marginBottom: 12 }}
            >
              <FiPlus size={13} /> Tambah baris
            </button>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                marginBottom: 12
              }}
            >
              {[
                ["tunai", "Tunai"],
                ["qris", "QRIS"]
              ].map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  className={`btn ${paymentMethod === k ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => setPaymentMethod(k)}
                  disabled={saving}
                >
                  {v}
                </button>
              ))}
            </div>

            {paymentMethod === "tunai" && (
              <div className="form-group">
                <label className="form-label">Uang diterima (Rp)</label>
                <input
                  className="form-input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  disabled={saving}
                />
              </div>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 16,
                fontWeight: 700,
                marginTop: 4
              }}
            >
              <span>Total baru</span>
              <span style={{ fontFamily: "DM Mono" }}>{fmtCurrency(total)}</span>
            </div>
            {paymentMethod === "tunai" && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 13,
                  color: change < 0 ? "var(--red)" : "var(--text-secondary)"
                }}
              >
                <span>Kembalian</span>
                <span style={{ fontFamily: "DM Mono" }}>{fmtCurrency(change)}</span>
              </div>
            )}

            <NoteField
              label="Catatan perubahan (wajib)"
              value={note}
              onChange={setNote}
              placeholder="cth: Kasir salah input jumlah, dikoreksi sesuai bukti"
              disabled={saving}
            />
          </>
        )}

        <button
          className="btn btn-primary btn-full btn-lg"
          onClick={handleSave}
          disabled={saving || !products.loaded}
        >
          {saving ? "Menyimpan..." : "Simpan Perubahan"}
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
