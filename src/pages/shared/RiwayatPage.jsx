import { useState, useEffect } from "react";
import { sb } from "../../config/supabase";
import { CORRECTION_STATUS } from "../../config/app";
import { fmtCurrency, fmtDate, fmtTime } from "../../utils/helpers";
import { filterRangeWIB } from "../../utils/date";
import { fetchAll } from "../../utils/fetchAll";
import { isNoteValid } from "../../utils/note";
import { FiX, FiEdit2, FiChevronDown, FiChevronUp } from "react-icons/fi";
import { FaReceipt } from "react-icons/fa";
import StrukModal from "../../components/StrukModal";
import Notice from "../../components/Notice";
import ConfirmModal from "../../components/ConfirmModal";
import NoteField from "../../components/NoteField";
import EditTransactionModal from "../../components/EditTransactionModal";
import CorrectionRequestModal from "../../components/CorrectionRequestModal";
import TransactionEditsList from "../../components/TransactionEditsList";
import KoreksiPanel from "../owner/KoreksiPanel";

// mode "owner": semua transaksi, bisa edit/batal, ada tab pengajuan koreksi.
// mode "kasir": transaksi sendiri (dibatasi RLS), hanya lihat dan ajukan koreksi.
export default function RiwayatPage({
  mode = "owner",
  user,
  pendingCount = 0,
  onCorrectionsChanged
}) {
  const isOwner = mode === "owner";
  const [section, setSection] = useState("transaksi");

  return (
    <div className="page-content">
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
        {isOwner ? "Riwayat Transaksi" : "Riwayat Transaksi Saya"}
      </div>

      {isOwner && (
        <div className="tabs" style={{ marginBottom: 12 }}>
          <button
            className={`tab-btn${section === "transaksi" ? " active" : ""}`}
            onClick={() => setSection("transaksi")}
          >
            Transaksi
          </button>
          <button
            className={`tab-btn${section === "koreksi" ? " active" : ""}`}
            onClick={() => setSection("koreksi")}
          >
            Pengajuan Koreksi
            {pendingCount > 0 && (
              <span
                className="badge badge-red"
                style={{ marginLeft: 6, padding: "0 6px" }}
              >
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      )}

      {isOwner && section === "koreksi" ? (
        <KoreksiPanel onChanged={onCorrectionsChanged} />
      ) : (
        <TransaksiList
          isOwner={isOwner}
          user={user}
          onCorrectionsChanged={onCorrectionsChanged}
        />
      )}
    </div>
  );
}

function TransaksiList({ isOwner, user, onCorrectionsChanged }) {
  const [filter, setFilter] = useState("hari");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({
    key: null,
    transactions: [],
    requests: {}
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [requestTarget, setRequestTarget] = useState(null);
  const [strukTarget, setStrukTarget] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const queryKey = `${filter}|${reloadKey}`;
  const loading = result.key !== queryKey;
  const { transactions, requests } = result;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const range = filterRangeWIB(queryKey.split("|")[0]);
      const [txRes, reqRes] = await Promise.all([
        fetchAll(() =>
          sb
            .from("transactions")
            .select("*, transaction_items(*)")
            .gte("created_at", range.from)
            .lt("created_at", range.to)
            .order("created_at", { ascending: false })
            .order("id")
        ),
        // Pengajuan selalu dibuat setelah transaksinya, jadi cukup ambil
        // pengajuan sejak awal rentang.
        fetchAll(() =>
          sb
            .from("correction_requests")
            .select("id, transaction_id, status, owner_note, created_at")
            .gte("created_at", range.from)
            .order("created_at", { ascending: false })
            .order("id")
        )
      ]);
      if (cancelled) return;
      const err = txRes.error || reqRes.error;
      if (err) {
        console.error("[riwayat] gagal memuat:", err);
        setError("Gagal memuat riwayat: " + err.message);
      }
      // Pengajuan terbaru per transaksi
      const latest = {};
      for (const r of reqRes.data || []) {
        if (!latest[r.transaction_id]) latest[r.transaction_id] = r;
      }
      setResult({
        key: queryKey,
        transactions: txRes.data || [],
        requests: latest
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [queryKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const handleCancel = async () => {
    const tx = cancelTarget;
    setCancelling(true);
    setError("");
    setSuccess("");
    const { error: rpcErr } = await sb.rpc("owner_cancel_transaction", {
      p_transaction_id: tx.id,
      p_note: cancelNote.trim()
    });
    setCancelling(false);
    setCancelTarget(null);
    if (rpcErr) {
      console.error("[riwayat] gagal membatalkan:", rpcErr);
      setError("Gagal membatalkan transaksi: " + rpcErr.message);
      return;
    }
    setSuccess(`Transaksi ${tx.transaction_number} sudah dibatalkan.`);
    reload();
  };

  const activeTotal = transactions
    .filter((t) => t.status === "completed")
    .reduce((s, t) => s + t.total, 0);
  const activeCount = transactions.filter((t) => t.status === "completed").length;

  return (
    <>
      <div className="tabs">
        {[
          ["hari", "Hari Ini"],
          ["minggu", "7 Hari"],
          ["bulan", "Bulan Ini"]
        ].map(([k, v]) => (
          <button
            key={k}
            className={`tab-btn${filter === k ? " active" : ""}`}
            onClick={() => setFilter(k)}
          >
            {v}
          </button>
        ))}
      </div>

      <Notice onClose={() => setError("")}>{error}</Notice>
      <Notice type="success" onClose={() => setSuccess("")}>
        {success}
      </Notice>

      {!loading && (
        <div
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius)",
            padding: "14px",
            marginBottom: 12
          }}
        >
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 2 }}>
            {activeCount} transaksi selesai
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, fontFamily: "DM Mono" }}>
            {fmtCurrency(activeTotal)}
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
          <div className="spinner" />
        </div>
      ) : (
        <div className="card card-padded">
          {transactions.length === 0 ? (
            <div className="empty-state">
              <FaReceipt size={28} color="var(--text-muted)" />
              <p>Tidak ada transaksi</p>
            </div>
          ) : (
            transactions.map((tx) => {
              const req = requests[tx.id];
              const reqStatus = req && CORRECTION_STATUS[req.status];
              const hasPending = req?.status === "pending";
              const completed = tx.status === "completed";
              return (
                <div
                  key={tx.id}
                  className="tx-item"
                  style={{ flexWrap: "wrap", opacity: completed ? 1 : 0.6 }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap"
                      }}
                    >
                      <div className="tx-meta">{tx.cashier_name}</div>
                      {!completed && (
                        <span className="badge badge-red">Dibatalkan</span>
                      )}
                      {tx.edit_count > 0 && completed && (
                        <span className="badge badge-blue">Dikoreksi</span>
                      )}
                      {reqStatus && (
                        <span className={`badge ${reqStatus.badge}`}>
                          Koreksi: {reqStatus.label}
                        </span>
                      )}
                    </div>
                    <div className="tx-number">{tx.transaction_number}</div>
                    <div
                      style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}
                    >
                      <span
                        className={`badge ${tx.payment_method === "tunai" ? "badge-amber" : "badge-blue"}`}
                      >
                        {tx.payment_method === "qris" ? "QRIS" : "Tunai"}
                      </span>
                      {tx.transaction_items?.map((i) => (
                        <span
                          key={i.id}
                          className="badge"
                          style={{
                            background: "var(--surface-2)",
                            color: "var(--text-secondary)"
                          }}
                        >
                          {i.product_name} x{i.quantity}
                        </span>
                      ))}
                    </div>
                    {req?.status === "rejected" && req.owner_note && (
                      <div
                        style={{ fontSize: 11, color: "var(--red)", marginTop: 4 }}
                      >
                        Ditolak: {req.owner_note}
                      </div>
                    )}
                    {req?.status === "approved" && req.owner_note && !isOwner && (
                      <div
                        style={{ fontSize: 11, color: "var(--green)", marginTop: 4 }}
                      >
                        Disetujui: {req.owner_note}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "flex-end",
                      gap: 4,
                      flexShrink: 0,
                      marginLeft: 8
                    }}
                  >
                    <div
                      className="tx-amount"
                      style={{ textDecoration: completed ? "" : "line-through" }}
                    >
                      {fmtCurrency(tx.total)}
                    </div>
                    <div className="tx-time">
                      {fmtDate(tx.created_at)} {fmtTime(tx.created_at)}
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setStrukTarget(tx)}
                        style={{ padding: "4px 8px" }}
                        aria-label="Lihat struk"
                      >
                        <FaReceipt size={12} />
                      </button>
                      {isOwner && completed && (
                        <>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditTarget(tx)}
                            style={{ padding: "4px 8px" }}
                            aria-label="Edit transaksi"
                          >
                            <FiEdit2 size={12} />
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              setCancelNote("");
                              setCancelTarget(tx);
                            }}
                            style={{ padding: "4px 8px" }}
                            aria-label="Batalkan transaksi"
                          >
                            <FiX size={12} />
                          </button>
                        </>
                      )}
                    </div>
                    {!isOwner && completed && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setRequestTarget(tx)}
                        disabled={hasPending}
                      >
                        {hasPending ? "Menunggu" : "Ajukan koreksi"}
                      </button>
                    )}
                  </div>

                  {isOwner && tx.edit_count > 0 && (
                    <div style={{ width: "100%", marginTop: 6 }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() =>
                          setExpanded((cur) => (cur === tx.id ? null : tx.id))
                        }
                        style={{ padding: "2px 0", fontSize: 12 }}
                      >
                        {expanded === tx.id ? (
                          <FiChevronUp size={12} />
                        ) : (
                          <FiChevronDown size={12} />
                        )}
                        Riwayat perubahan ({tx.edit_count})
                      </button>
                      {expanded === tx.id && (
                        <div style={{ marginTop: 6 }}>
                          <TransactionEditsList transactionId={tx.id} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {cancelTarget && (
        <ConfirmModal
          title="Batalkan Transaksi?"
          confirmLabel="Ya, Batalkan"
          cancelLabel="Kembali"
          loading={cancelling}
          confirmDisabled={!isNoteValid(cancelNote)}
          onConfirm={handleCancel}
          onCancel={() => setCancelTarget(null)}
        >
          <p style={{ marginBottom: 8 }}>
            Transaksi <strong>{cancelTarget.transaction_number}</strong> (
            {fmtCurrency(cancelTarget.total)}) akan ditandai sebagai dibatalkan
            dan tidak dihitung di laporan.
          </p>
          <NoteField
            label="Alasan pembatalan"
            value={cancelNote}
            onChange={setCancelNote}
            disabled={cancelling}
          />
        </ConfirmModal>
      )}

      {editTarget && (
        <EditTransactionModal
          tx={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setSuccess(`Transaksi ${editTarget.transaction_number} sudah diperbarui.`);
            setEditTarget(null);
            reload();
          }}
        />
      )}

      {requestTarget && (
        <CorrectionRequestModal
          tx={requestTarget}
          user={user}
          onClose={() => setRequestTarget(null)}
          onSubmitted={() => {
            setSuccess(
              `Pengajuan koreksi untuk ${requestTarget.transaction_number} sudah dikirim ke owner.`
            );
            setRequestTarget(null);
            reload();
            onCorrectionsChanged?.();
          }}
        />
      )}

      {strukTarget && (
        <StrukModal tx={strukTarget} onClose={() => setStrukTarget(null)} />
      )}
    </>
  );
}
