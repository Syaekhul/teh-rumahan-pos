import { useState, useEffect } from "react";
import { FiCheckCircle } from "react-icons/fi";
import { sb } from "../../config/supabase";
import { CORRECTION_BUCKET, CORRECTION_STATUS } from "../../config/app";
import { fmtCurrency, fmtDate, fmtTime } from "../../utils/helpers";
import { addDays, todayWIB } from "../../utils/date";
import { fetchAll } from "../../utils/fetchAll";
import { isNoteValid } from "../../utils/note";
import Notice from "../../components/Notice";
import ConfirmModal from "../../components/ConfirmModal";
import NoteField from "../../components/NoteField";
import EditTransactionModal from "../../components/EditTransactionModal";

// Daftar pengajuan koreksi untuk owner.
export default function KoreksiPanel({ onChanged }) {
  const [view, setView] = useState("pending");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, requests: [], error: "" });
  const [detail, setDetail] = useState(null);
  const [success, setSuccess] = useState("");

  const queryKey = `${view}|${reloadKey}`;
  const loading = result.key !== queryKey;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const v = queryKey.split("|")[0];
      const { data, error } = await fetchAll(() => {
        let q = sb
          .from("correction_requests")
          .select("*, transactions(*, transaction_items(*))");
        if (v === "pending") {
          q = q.eq("status", "pending").order("created_at", { ascending: true });
        } else {
          q = q
            .neq("status", "pending")
            .gte("created_at", `${addDays(todayWIB(), -30)}T00:00:00+07:00`)
            .order("created_at", { ascending: false });
        }
        return q.order("id");
      });
      if (cancelled) return;
      if (error) console.error("[koreksi] gagal memuat:", error);
      setResult({
        key: queryKey,
        requests: data || [],
        error: error ? "Gagal memuat pengajuan: " + error.message : ""
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [queryKey]);

  const handleResolved = (message) => {
    setDetail(null);
    setSuccess(message);
    setReloadKey((k) => k + 1);
    onChanged?.();
  };

  return (
    <div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        {[
          ["pending", "Menunggu"],
          ["done", "Selesai (30 hari)"]
        ].map(([k, v]) => (
          <button
            key={k}
            className={`tab-btn${view === k ? " active" : ""}`}
            onClick={() => setView(k)}
          >
            {v}
          </button>
        ))}
      </div>

      <Notice>{result.error}</Notice>
      <Notice type="success" onClose={() => setSuccess("")}>
        {success}
      </Notice>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
          <div className="spinner" />
        </div>
      ) : (
        <div className="card card-padded">
          {result.requests.length === 0 ? (
            <div className="empty-state">
              <FiCheckCircle size={28} color="var(--text-muted)" />
              <p>
                {view === "pending"
                  ? "Tidak ada pengajuan yang menunggu"
                  : "Belum ada pengajuan yang selesai"}
              </p>
            </div>
          ) : (
            result.requests.map((r) => {
              const st = CORRECTION_STATUS[r.status];
              return (
                <div
                  key={r.id}
                  className="tx-item"
                  style={{ cursor: "pointer" }}
                  onClick={() => setDetail(r)}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <div className="tx-meta">{r.requested_by_name}</div>
                      <span className={`badge ${st.badge}`}>{st.label}</span>
                    </div>
                    <div className="tx-number">
                      {r.transactions?.transaction_number}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginTop: 2
                      }}
                    >
                      {r.reason}
                    </div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 8 }}>
                    <div className="tx-amount">
                      {fmtCurrency(r.transactions?.total)}
                    </div>
                    {r.proposed_total != null && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        usulan {fmtCurrency(r.proposed_total)}
                      </div>
                    )}
                    <div className="tx-time">
                      {fmtDate(r.created_at)} {fmtTime(r.created_at)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {detail && (
        <KoreksiDetail
          request={detail}
          onClose={() => setDetail(null)}
          onResolved={handleResolved}
        />
      )}
    </div>
  );
}

function KoreksiDetail({ request, onClose, onResolved }) {
  const tx = request.transactions;
  const pending = request.status === "pending";
  const [photo, setPhoto] = useState({ loaded: !request.photo_path, url: "" });
  const [mode, setMode] = useState(null); // "edit" | "reject" | "cancel"
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!request.photo_path) return;
    let cancelled = false;
    const load = async () => {
      const { data, error } = await sb.storage
        .from(CORRECTION_BUCKET)
        .createSignedUrl(request.photo_path, 60);
      if (cancelled) return;
      if (error) console.error("[koreksi] gagal memuat foto:", error);
      setPhoto({ loaded: true, url: data?.signedUrl || "" });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [request.photo_path]);

  const runRpc = async (fn, args, message) => {
    setBusy(true);
    setError("");
    const { error: rpcErr } = await sb.rpc(fn, args);
    setBusy(false);
    if (rpcErr) {
      console.error(`[koreksi] ${fn} gagal:`, rpcErr);
      setError(rpcErr.message);
      return;
    }
    onResolved(message);
  };

  if (mode === "edit") {
    return (
      <EditTransactionModal
        tx={tx}
        correction={request}
        onClose={() => setMode(null)}
        onSaved={() =>
          onResolved(`Transaksi ${tx.transaction_number} sudah dikoreksi.`)
        }
      />
    );
  }

  if (mode === "reject" || mode === "cancel") {
    const reject = mode === "reject";
    return (
      <ConfirmModal
        title={reject ? "Tolak Pengajuan?" : "Batalkan Transaksi?"}
        confirmLabel={reject ? "Ya, Tolak" : "Ya, Batalkan Transaksi"}
        cancelLabel="Kembali"
        loading={busy}
        confirmDisabled={!isNoteValid(note)}
        onCancel={() => {
          setMode(null);
          setError("");
        }}
        onConfirm={() =>
          reject
            ? runRpc(
                "owner_reject_correction",
                { p_correction_id: request.id, p_note: note.trim() },
                "Pengajuan koreksi ditolak."
              )
            : runRpc(
                "owner_cancel_transaction",
                {
                  p_transaction_id: tx.id,
                  p_note: note.trim(),
                  p_correction_id: request.id
                },
                `Transaksi ${tx.transaction_number} dibatalkan.`
              )
        }
      >
        <Notice>{error}</Notice>
        {reject
          ? "Kasir akan melihat pengajuannya ditolak beserta alasan ini."
          : "Transaksi akan ditandai dibatalkan dan pengajuan dianggap disetujui."}
        <NoteField
          label={reject ? "Alasan penolakan" : "Alasan pembatalan"}
          value={note}
          onChange={setNote}
          disabled={busy}
        />
      </ConfirmModal>
    );
  }

  const st = CORRECTION_STATUS[request.status];
  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-sheet">
        <div className="modal-handle" />
        <div className="modal-title">Pengajuan Koreksi</div>

        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
          <span className={`badge ${st.badge}`}>{st.label}</span>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            oleh {request.requested_by_name} · {fmtDate(request.created_at)}{" "}
            {fmtTime(request.created_at)}
          </span>
        </div>

        <div
          style={{
            background: "var(--surface-2)",
            borderRadius: "var(--radius-sm)",
            padding: "10px 12px",
            marginBottom: 12,
            fontSize: 13
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ fontFamily: "DM Mono", fontSize: 12 }}>
              {tx.transaction_number}
            </span>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {fmtDate(tx.created_at)} {fmtTime(tx.created_at)} · {tx.cashier_name}
            </span>
          </div>
          {(tx.transaction_items || []).map((i) => (
            <div
              key={i.id}
              style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}
            >
              <span>
                {i.product_name} x{i.quantity} @ {fmtCurrency(i.product_price)}
              </span>
              <span style={{ fontFamily: "DM Mono" }}>{fmtCurrency(i.subtotal)}</span>
            </div>
          ))}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontWeight: 700,
              borderTop: "1px solid var(--border)",
              marginTop: 6,
              paddingTop: 6
            }}
          >
            <span>
              Total ({tx.payment_method === "qris" ? "QRIS" : "Tunai"})
              {tx.status === "cancelled" && " · dibatalkan"}
            </span>
            <span style={{ fontFamily: "DM Mono" }}>{fmtCurrency(tx.total)}</span>
          </div>
        </div>

        <div className="form-label">Alasan dari kasir</div>
        <p style={{ fontSize: 14, marginBottom: 8 }}>{request.reason}</p>
        {request.proposed_total != null && (
          <p style={{ fontSize: 14, marginBottom: 8 }}>
            Total yang benar menurut kasir:{" "}
            <strong>{fmtCurrency(request.proposed_total)}</strong>
          </p>
        )}

        {request.photo_path && (
          <div style={{ marginBottom: 12 }}>
            <div className="form-label">Foto bukti</div>
            {!photo.loaded ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Memuat foto...</div>
            ) : photo.url ? (
              <a href={photo.url} target="_blank" rel="noreferrer">
                <img
                  src={photo.url}
                  alt="Foto bukti koreksi"
                  style={{
                    maxWidth: "100%",
                    maxHeight: 260,
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border)"
                  }}
                />
              </a>
            ) : (
              <div style={{ fontSize: 12, color: "var(--red)" }}>Foto gagal dimuat.</div>
            )}
          </div>
        )}

        {!pending && request.owner_note && (
          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
            Catatan owner: {request.owner_note}
          </p>
        )}

        {pending && (
          <>
            {tx.status === "completed" ? (
              <>
                <button
                  className="btn btn-primary btn-full btn-lg"
                  onClick={() => setMode("edit")}
                >
                  Edit transaksi
                </button>
                <button
                  className="btn btn-secondary btn-full mt-8"
                  onClick={() => {
                    setNote("");
                    setMode("cancel");
                  }}
                >
                  Batalkan transaksi
                </button>
              </>
            ) : (
              <Notice>Transaksi ini sudah dibatalkan; pengajuan hanya bisa ditolak.</Notice>
            )}
            <button
              className="btn btn-danger btn-full mt-8"
              onClick={() => {
                setNote("");
                setMode("reject");
              }}
            >
              Tolak
            </button>
          </>
        )}
        <button className="btn btn-ghost btn-full mt-8" onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  );
}
