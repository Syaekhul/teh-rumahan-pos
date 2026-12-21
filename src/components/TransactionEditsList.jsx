import { useState, useEffect } from "react";
import { sb } from "../config/supabase";
import { fmtCurrency, fmtDate, fmtTime } from "../utils/helpers";

// Daftar riwayat perubahan satu transaksi (khusus owner).
export default function TransactionEditsList({ transactionId }) {
  const [state, setState] = useState({ loaded: false, edits: [], error: "" });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data, error } = await sb
        .from("transaction_edits")
        .select("*")
        .eq("transaction_id", transactionId)
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (error) console.error("[riwayat perubahan] gagal memuat:", error);
      setState({
        loaded: true,
        edits: data || [],
        error: error ? "Gagal memuat riwayat perubahan: " + error.message : ""
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [transactionId]);

  if (!state.loaded) {
    return <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Memuat...</div>;
  }
  if (state.error) {
    return <div style={{ fontSize: 12, color: "var(--red)" }}>{state.error}</div>;
  }
  if (state.edits.length === 0) {
    return (
      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
        Belum ada riwayat perubahan.
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 6 }}>
      {state.edits.map((e) => (
        <div
          key={e.id}
          style={{
            fontSize: 12,
            background: "var(--surface-2)",
            borderRadius: "var(--radius-sm)",
            padding: "6px 8px"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
            <strong>{e.action === "cancel" ? "Dibatalkan" : "Diedit"}</strong>
            <span style={{ color: "var(--text-muted)" }}>
              {fmtDate(e.created_at)} {fmtTime(e.created_at)} · {e.edited_by_name}
            </span>
          </div>
          {e.action === "edit" && (
            <div style={{ fontFamily: "DM Mono", marginTop: 2 }}>
              {fmtCurrency(e.old_data?.total)} → {fmtCurrency(e.new_data?.total)}
              {e.old_data?.payment_method !== e.new_data?.payment_method &&
                ` · ${e.old_data?.payment_method} → ${e.new_data?.payment_method}`}
            </div>
          )}
          <div style={{ color: "var(--text-secondary)", marginTop: 2 }}>
            {e.note}
          </div>
        </div>
      ))}
    </div>
  );
}
