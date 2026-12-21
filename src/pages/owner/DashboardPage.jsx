import { useState, useEffect } from "react";
import { sb } from "../../config/supabase";
import { fmtCurrency, fmtTime } from "../../utils/helpers";
import {
  todayWIB,
  dayRangeWIB,
  lastNDaysRangeWIB,
  weekdayShort,
  fmtLongDate
} from "../../utils/date";
import { fetchAll } from "../../utils/fetchAll";
import { FiRefreshCw } from "react-icons/fi";
import { FaReceipt } from "react-icons/fa";
import BarChart from "../../components/BarChart";
import Notice from "../../components/Notice";

const EMPTY_STATS = { total: 0, count: 0, tunai: 0, qris: 0, totalExpense: 0 };

export default function DashboardPage() {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({
    key: null,
    stats: EMPTY_STATS,
    transactions: [],
    weekData: [],
    topProducts: [],
    error: ""
  });
  const loading = result.key !== reloadKey;
  const { stats, transactions, weekData, topProducts, error } = result;
  const today = todayWIB();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const todayRange = dayRangeWIB(todayWIB());
      const weekRange = lastNDaysRangeWIB(7);

      const [todayReport, weekReport, todayTx] = await Promise.all([
        sb.rpc("get_report", { p_from: todayRange.from, p_to: todayRange.to }),
        sb.rpc("get_report", { p_from: weekRange.from, p_to: weekRange.to }),
        fetchAll(() =>
          sb
            .from("transactions")
            .select("*, transaction_items(id)")
            .gte("created_at", todayRange.from)
            .lt("created_at", todayRange.to)
            .eq("status", "completed")
            .order("created_at", { ascending: false })
            .order("id")
        )
      ]);
      if (cancelled) return;

      const err = todayReport.error || weekReport.error || todayTx.error;
      if (err) console.error("[dashboard] gagal memuat:", err);

      const r = todayReport.data;
      const lastDay = (weekReport.data?.harian || []).at(-1)?.tanggal;
      setResult({
        key: reloadKey,
        error: err ? "Gagal memuat dashboard: " + err.message : "",
        stats: r
          ? {
              total: r.total_pemasukan,
              count: r.jumlah_transaksi,
              tunai: r.tunai,
              qris: r.qris,
              totalExpense: r.total_pengeluaran
            }
          : EMPTY_STATS,
        topProducts: (r?.produk_terlaris || []).slice(0, 5).map((p) => ({
          name: p.product_name,
          qty: p.qty,
          total: p.total
        })),
        weekData: (weekReport.data?.harian || []).map((d) => ({
          label: weekdayShort(d.tanggal),
          value: d.pemasukan,
          today: d.tanggal === lastDay
        })),
        transactions: todayTx.data || []
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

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
        <div>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.5px"
            }}
          >
            Hari ini
          </div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>
            {fmtLongDate(today, {
              weekday: "long",
              day: "numeric",
              month: "long"
            })}
          </div>
        </div>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => setReloadKey((k) => k + 1)}
          disabled={loading}
          aria-label="Muat ulang"
        >
          <FiRefreshCw size={14} />
        </button>
      </div>

      <Notice>{error}</Notice>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div
              className="stat-card"
              style={{
                gridColumn: "1/-1",
                background: "var(--accent)",
                border: "none"
              }}
            >
              <div
                className="stat-label"
                style={{ color: "rgba(255,255,255,0.6)" }}
              >
                Total Pendapatan Hari Ini
              </div>
              <div
                className="stat-value"
                style={{ color: "#fff", fontSize: 24 }}
              >
                {fmtCurrency(stats.total)}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Transaksi</div>
              <div className="stat-value">{stats.count}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Rata-rata</div>
              <div className="stat-value large">
                {stats.count > 0
                  ? fmtCurrency(Math.round(stats.total / stats.count))
                  : "Rp 0"}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Tunai</div>
              <div className="stat-value large">{fmtCurrency(stats.tunai)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">QRIS / Transfer</div>
              <div className="stat-value large">{fmtCurrency(stats.qris)}</div>
            </div>
            <div
              className="stat-card"
              style={{
                background: "var(--red-light)",
                border: "1px solid #f5c6c2"
              }}
            >
              <div className="stat-label" style={{ color: "var(--red)" }}>
                Pengeluaran
              </div>
              <div className="stat-value large" style={{ color: "var(--red)" }}>
                {fmtCurrency(stats.totalExpense)}
              </div>
            </div>
            <div
              className="stat-card"
              style={{
                background: "var(--green-light)",
                border: "1px solid #b7dfcc",
                gridColumn: "1/-1"
              }}
            >
              <div className="stat-label" style={{ color: "var(--green)" }}>
                Laba Bersih Hari Ini
              </div>
              <div
                className="stat-value"
                style={{ color: "var(--green)", fontSize: 22 }}
              >
                {fmtCurrency(stats.total - stats.totalExpense)}
              </div>
            </div>
          </div>

          {weekData.length > 0 && (
            <div className="card card-padded mt-16">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12
                }}
              >
                <div className="section-title" style={{ marginBottom: 0 }}>
                  Pendapatan 7 Hari
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {fmtCurrency(weekData.reduce((s, d) => s + d.value, 0))}
                </div>
              </div>
              <BarChart data={weekData} />
            </div>
          )}

          {topProducts.length > 0 && (
            <div className="card card-padded mt-12">
              <div className="section-title">Terlaris Hari Ini</div>
              {topProducts.map((p, i) => {
                const maxQty = topProducts[0].qty;
                return (
                  <div
                    key={i}
                    style={{
                      marginBottom: i < topProducts.length - 1 ? 10 : 0
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: 4
                      }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {p.name}
                      </span>
                      <span
                        style={{
                          fontSize: 13,
                          fontFamily: "DM Mono",
                          color: "var(--text-secondary)"
                        }}
                      >
                        {p.qty} porsi
                      </span>
                    </div>
                    <div
                      style={{
                        height: 5,
                        background: "var(--surface-2)",
                        borderRadius: 3,
                        overflow: "hidden"
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          background: "var(--accent)",
                          borderRadius: 3,
                          width: `${(p.qty / maxQty) * 100}%`,
                          transition: "width 0.4s ease"
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="card card-padded mt-12">
            <div className="section-title">Transaksi Hari Ini</div>
            {transactions.length === 0 ? (
              <div className="empty-state" style={{ padding: "24px 0" }}>
                <FaReceipt size={28} color="var(--text-muted)" />
                <p>Belum ada transaksi hari ini</p>
              </div>
            ) : (
              transactions.map((tx) => (
                <div key={tx.id} className="tx-item">
                  <div>
                    <div className="tx-meta">{tx.cashier_name}</div>
                    <div className="tx-number">{tx.transaction_number}</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                      <span
                        className={`badge ${tx.payment_method === "tunai" ? "badge-amber" : "badge-blue"}`}
                      >
                        {tx.payment_method === "qris" ? "QRIS" : "Tunai"}
                      </span>
                      <span className="badge badge-green">
                        {tx.transaction_items?.length || 0} item
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="tx-amount">{fmtCurrency(tx.total)}</div>
                    <div className="tx-time">{fmtTime(tx.created_at)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
