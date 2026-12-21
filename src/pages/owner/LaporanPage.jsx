import { Fragment, useState, useEffect, useRef } from "react";
import { sb } from "../../config/supabase";
import { fmtCurrency } from "../../utils/helpers";
import {
  todayWIB,
  monthWIB,
  dayRangeWIB,
  monthRangeWIB,
  fmtLongDate
} from "../../utils/date";
import { fetchAll } from "../../utils/fetchAll";
import { printElement } from "../../utils/print";
import { STORE_NAME } from "../../config/app";
import { FaReceipt } from "react-icons/fa";
import Notice from "../../components/Notice";
import PrintArea from "../../components/PrintArea";

export default function LaporanPage() {
  const [mode, setMode] = useState("harian");
  const [selectedDate, setSelectedDate] = useState(todayWIB);
  const [selectedMonth, setSelectedMonth] = useState(monthWIB);
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const printRef = useRef(null);

  const queryKey = `${mode}|${mode === "harian" ? selectedDate : selectedMonth}`;
  const loading = result.key !== queryKey;
  const { data, error } = result;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const [m, value] = queryKey.split("|");
      const range = m === "harian" ? dayRangeWIB(value) : monthRangeWIB(value);

      const [report, expenses] = await Promise.all([
        sb.rpc("get_report", { p_from: range.from, p_to: range.to }),
        fetchAll(() =>
          sb
            .from("expenses")
            .select("*")
            .gte("created_at", range.from)
            .lt("created_at", range.to)
            .order("created_at", { ascending: true })
            .order("id")
        )
      ]);
      if (cancelled) return;

      const err = report.error || expenses.error;
      if (err) {
        console.error("[laporan] gagal memuat:", err);
        setResult({
          key: queryKey,
          data: null,
          error: "Gagal memuat laporan: " + err.message
        });
        return;
      }

      const r = report.data;
      setResult({
        key: queryKey,
        error: "",
        data: {
          totalPemasukan: r.total_pemasukan,
          totalPengeluaran: r.total_pengeluaran,
          labaBersih: r.laba_bersih,
          jumlahTransaksi: r.jumlah_transaksi,
          jumlahDibatalkan: r.jumlah_dibatalkan,
          tunai: r.tunai,
          qris: r.qris,
          produkTerlaris: r.produk_terlaris || [],
          // Hanya hari yang ada pemasukan/pengeluaran
          harian: (r.harian || [])
            .filter((h) => h.pemasukan > 0 || h.pengeluaran > 0)
            .map((h) => ({ ...h, tgl: Number(h.tanggal.slice(8, 10)) })),
          expenses: expenses.data
        }
      });
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [queryKey]);

  const handlePrint = () => printElement(printRef.current);

  const periodLabel =
    mode === "harian"
      ? fmtLongDate(selectedDate)
      : fmtLongDate(`${selectedMonth}-01`, { month: "long", year: "numeric" });

  const reportContent = data && (
    <div className="laporan-content">
      <div
        style={{
          textAlign: "center",
          marginBottom: 20,
          paddingBottom: 16,
          borderBottom: "2px solid var(--border)"
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: -0.3 }}>
          {STORE_NAME}
        </div>
        <div
          style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}
        >
          Laporan {mode === "harian" ? "Harian" : "Bulanan"}
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
          {periodLabel}
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.5px",
            marginBottom: 10
          }}
        >
          Ringkasan
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {[
            {
              label: "Total Pemasukan",
              value: data.totalPemasukan,
              color: "var(--text-primary)",
              bg: "var(--surface)"
            },
            {
              label: "Total Pengeluaran",
              value: data.totalPengeluaran,
              color: "var(--red)",
              bg: "var(--red-light)"
            },
            {
              label: "Laba Bersih",
              value: data.labaBersih,
              color: data.labaBersih >= 0 ? "var(--green)" : "var(--red)",
              bg:
                data.labaBersih >= 0
                  ? "var(--green-light)"
                  : "var(--red-light)",
              bold: true
            }
          ].map((row) => (
            <div
              key={row.label}
              style={{
                background: row.bg,
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-sm)",
                padding: "12px 14px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <span
                style={{
                  fontSize: 14,
                  fontWeight: row.bold ? 700 : 500,
                  color: row.color
                }}
              >
                {row.label}
              </span>
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  fontFamily: "DM Mono",
                  color: row.color
                }}
              >
                {fmtCurrency(row.value)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card card-padded" style={{ marginBottom: 12 }}>
        <div className="section-title">Detail Pemasukan</div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "6px 0",
            borderBottom: "1px solid var(--border)"
          }}
        >
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            Jumlah Transaksi
          </span>
          <span style={{ fontSize: 13, fontWeight: 700 }}>
            {data.jumlahTransaksi} transaksi
          </span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "6px 0",
            borderBottom: "1px solid var(--border)"
          }}
        >
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            Tunai
          </span>
          <span
            style={{ fontSize: 13, fontWeight: 600, fontFamily: "DM Mono" }}
          >
            {fmtCurrency(data.tunai)}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "6px 0",
            borderBottom: "1px solid var(--border)"
          }}
        >
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            QRIS / Transfer
          </span>
          <span
            style={{ fontSize: 13, fontWeight: 600, fontFamily: "DM Mono" }}
          >
            {fmtCurrency(data.qris)}
          </span>
        </div>
        {data.jumlahTransaksi > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "6px 0"
            }}
          >
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              Rata-rata per Transaksi
            </span>
            <span
              style={{
                fontSize: 13,
                fontWeight: 600,
                fontFamily: "DM Mono"
              }}
            >
              {fmtCurrency(
                Math.round(data.totalPemasukan / data.jumlahTransaksi)
              )}
            </span>
          </div>
        )}
      </div>

      {data.jumlahDibatalkan > 0 && (
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            marginTop: -6,
            marginBottom: 12
          }}
        >
          {data.jumlahDibatalkan} transaksi dibatalkan (tidak dihitung).
        </div>
      )}

      {data.produkTerlaris.length > 0 && (
        <div className="card card-padded" style={{ marginBottom: 12 }}>
          <div className="section-title">Produk Terlaris</div>
          {data.produkTerlaris.map((p, i, arr) => (
            <div
              key={p.product_name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "6px 0",
                borderBottom:
                  i < arr.length - 1 ? "1px solid var(--border)" : "none"
              }}
            >
              <span style={{ fontSize: 13 }}>
                {i + 1}. {p.product_name}{" "}
                <span style={{ color: "var(--text-muted)" }}>x{p.qty}</span>
              </span>
              <span
                style={{ fontSize: 13, fontWeight: 600, fontFamily: "DM Mono" }}
              >
                {fmtCurrency(p.total)}
              </span>
            </div>
          ))}
        </div>
      )}

      {data.expenses.length > 0 && (
        <div className="card card-padded" style={{ marginBottom: 12 }}>
          <div className="section-title">Detail Pengeluaran</div>
          {(() => {
            const grouped = {};
            data.expenses.forEach((e) => {
              if (!grouped[e.category])
                grouped[e.category] = { total: 0, items: [] };
              grouped[e.category].total += e.amount;
              grouped[e.category].items.push(e);
            });
            return Object.entries(grouped).map(([cat, g], ci, arr) => (
              <div
                key={cat}
                style={{
                  borderBottom:
                    ci < arr.length - 1
                      ? "1px solid var(--border)"
                      : "none",
                  paddingBottom: 8,
                  marginBottom: 8
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 4
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700 }}>
                    {cat}
                  </span>
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      fontFamily: "DM Mono",
                      color: "var(--red)"
                    }}
                  >
                    {fmtCurrency(g.total)}
                  </span>
                </div>
                {g.items.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      paddingLeft: 8
                    }}
                  >
                    <span
                      style={{ fontSize: 12, color: "var(--text-muted)" }}
                    >
                      {item.name}
                    </span>
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        fontFamily: "DM Mono"
                      }}
                    >
                      {fmtCurrency(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            ));
          })()}
        </div>
      )}

      {mode === "bulanan" && data.harian.length > 0 && (
        <div className="card card-padded" style={{ marginBottom: 12 }}>
          <div className="section-title">Rincian Per Hari</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "auto 1fr 1fr 1fr",
              gap: "6px 10px",
              alignItems: "center"
            }}
          >
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)"
              }}
            >
              Tgl
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                textAlign: "right"
              }}
            >
              Masuk
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                textAlign: "right"
              }}
            >
              Keluar
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                textAlign: "right"
              }}
            >
              Laba
            </div>
            {data.harian.map((h) => (
              <Fragment key={h.tanggal}>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    borderTop: "1px solid var(--border)",
                    paddingTop: 5
                  }}
                >
                  {h.tgl}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontFamily: "DM Mono",
                    textAlign: "right",
                    borderTop: "1px solid var(--border)",
                    paddingTop: 5
                  }}
                >
                  {fmtCurrency(h.pemasukan)}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontFamily: "DM Mono",
                    textAlign: "right",
                    color: "var(--red)",
                    borderTop: "1px solid var(--border)",
                    paddingTop: 5
                  }}
                >
                  {fmtCurrency(h.pengeluaran)}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontFamily: "DM Mono",
                    textAlign: "right",
                    fontWeight: 700,
                    color: h.laba >= 0 ? "var(--green)" : "var(--red)",
                    borderTop: "1px solid var(--border)",
                    paddingTop: 5
                  }}
                >
                  {fmtCurrency(h.laba)}
                </div>
              </Fragment>
            ))}
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                borderTop: "2px solid var(--border)",
                paddingTop: 6
              }}
            >
              Total
            </div>
            <div
              style={{
                fontSize: 12,
                fontFamily: "DM Mono",
                textAlign: "right",
                fontWeight: 700,
                borderTop: "2px solid var(--border)",
                paddingTop: 6
              }}
            >
              {fmtCurrency(data.totalPemasukan)}
            </div>
            <div
              style={{
                fontSize: 12,
                fontFamily: "DM Mono",
                textAlign: "right",
                fontWeight: 700,
                color: "var(--red)",
                borderTop: "2px solid var(--border)",
                paddingTop: 6
              }}
            >
              {fmtCurrency(data.totalPengeluaran)}
            </div>
            <div
              style={{
                fontSize: 12,
                fontFamily: "DM Mono",
                textAlign: "right",
                fontWeight: 700,
                color: data.labaBersih >= 0 ? "var(--green)" : "var(--red)",
                borderTop: "2px solid var(--border)",
                paddingTop: 6
              }}
            >
              {fmtCurrency(data.labaBersih)}
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          textAlign: "center",
          fontSize: 11,
          color: "var(--text-muted)",
          marginTop: 16,
          paddingTop: 12,
          borderTop: "1px solid var(--border)"
        }}
      >
        Dicetak pada{" "}
        {new Date().toLocaleString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta"
        })}{" "}
        WIB
      </div>
    </div>
  );

  return (
    <div className="page-content" id="laporan-root">
      <div className="no-print">
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
          Laporan
        </div>
        <div className="tabs" style={{ marginBottom: 12 }}>
          <button
            className={`tab-btn${mode === "harian" ? " active" : ""}`}
            onClick={() => setMode("harian")}
          >
            Harian
          </button>
          <button
            className={`tab-btn${mode === "bulanan" ? " active" : ""}`}
            onClick={() => setMode("bulanan")}
          >
            Bulanan
          </button>
        </div>
        <div
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 16,
            alignItems: "center"
          }}
        >
          {mode === "harian" ? (
            <input
              className="form-input"
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              style={{ flex: 1 }}
            />
          ) : (
            <input
              className="form-input"
              type="month"
              value={selectedMonth}
              onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
              style={{ flex: 1 }}
            />
          )}
          <button
            className="btn btn-primary"
            onClick={handlePrint}
            disabled={!data || loading}
          >
            <FaReceipt size={15} color="#fff" />
            PDF
          </button>
        </div>
      </div>

      <Notice>{error}</Notice>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
          <div className="spinner" />
        </div>
      ) : (
        data && reportContent
      )}

      {data && (
        <PrintArea areaRef={printRef} className="laporan-print">
          {reportContent}
        </PrintArea>
      )}
    </div>
  );
}
