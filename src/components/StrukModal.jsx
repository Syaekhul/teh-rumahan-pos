import { useRef } from "react";
import { FiPrinter } from "react-icons/fi";
import { fmtCurrency, fmtDate, fmtTime } from "../utils/helpers";
import { printElement } from "../utils/print";
import { STORE_NAME } from "../config/app";
import PrintArea from "./PrintArea";

const row = { display: "flex", justifyContent: "space-between", gap: 8 };

// Isi struk untuk kertas thermal 58mm (hanya muncul saat dicetak)
function StrukPrintContent({ tx }) {
  const isTunai = tx.payment_method === "tunai";
  return (
    <div>
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: 13 }}>
        {STORE_NAME}
      </div>
      <div style={{ textAlign: "center" }}>
        {fmtDate(tx.created_at)} {fmtTime(tx.created_at)}
      </div>
      <div style={{ textAlign: "center" }}>{tx.transaction_number}</div>
      {tx.cashier_name && (
        <div style={{ textAlign: "center" }}>Kasir: {tx.cashier_name}</div>
      )}
      <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />
      {tx.transaction_items?.map((item, i) => (
        <div key={item.id || i} style={{ marginBottom: 2 }}>
          <div>{item.product_name}</div>
          <div style={row}>
            <span>
              {item.quantity} x {fmtCurrency(item.product_price)}
            </span>
            <span>{fmtCurrency(item.subtotal)}</span>
          </div>
        </div>
      ))}
      <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />
      <div style={{ ...row, fontWeight: 700 }}>
        <span>TOTAL</span>
        <span>{fmtCurrency(tx.total)}</span>
      </div>
      <div style={row}>
        <span>Metode</span>
        <span>{isTunai ? "Tunai" : "QRIS"}</span>
      </div>
      {isTunai && tx.amount_paid > 0 && (
        <>
          <div style={row}>
            <span>Bayar</span>
            <span>{fmtCurrency(tx.amount_paid)}</span>
          </div>
          <div style={row}>
            <span>Kembali</span>
            <span>{fmtCurrency(tx.change_amount)}</span>
          </div>
        </>
      )}
      {tx.status === "cancelled" && (
        <div style={{ textAlign: "center", fontWeight: 700, marginTop: 4 }}>
          *** DIBATALKAN ***
        </div>
      )}
      <div style={{ borderTop: "1px dashed #000", margin: "4px 0" }} />
      <div style={{ textAlign: "center" }}>Terima kasih sudah berbelanja!</div>
    </div>
  );
}

export default function StrukModal({ tx, onClose }) {
  const printRef = useRef(null);
  if (!tx) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-sheet">
        <div className="modal-handle" />
        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{STORE_NAME}</div>
          <div
            style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}
          >
            {fmtDate(tx.created_at)} {fmtTime(tx.created_at)}
          </div>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              fontFamily: "DM Mono"
            }}
          >
            {tx.transaction_number}
          </div>
          {tx.status === "cancelled" && (
            <span className="badge badge-red" style={{ marginTop: 6 }}>
              Dibatalkan
            </span>
          )}
        </div>
        <div
          style={{
            borderTop: "1px dashed var(--border)",
            borderBottom: "1px dashed var(--border)",
            padding: "12px 0",
            marginBottom: 12
          }}
        >
          {tx.transaction_items?.map((item, i) => (
            <div
              key={item.id || i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                marginBottom: 6
              }}
            >
              <span>
                {item.product_name} x{item.quantity}
                <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                  {" "}
                  @ {fmtCurrency(item.product_price)}
                </span>
              </span>
              <span style={{ fontFamily: "DM Mono" }}>
                {fmtCurrency(item.subtotal)}
              </span>
            </div>
          ))}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 14,
            marginBottom: 6
          }}
        >
          <span style={{ color: "var(--text-secondary)" }}>Metode</span>
          <span style={{ fontWeight: 600 }}>
            {tx.payment_method === "qris" ? "QRIS / Transfer" : "Tunai"}
          </span>
        </div>
        {tx.payment_method === "tunai" && tx.amount_paid > 0 && (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                marginBottom: 4
              }}
            >
              <span style={{ color: "var(--text-secondary)" }}>Bayar</span>
              <span style={{ fontFamily: "DM Mono" }}>
                {fmtCurrency(tx.amount_paid)}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                marginBottom: 4
              }}
            >
              <span style={{ color: "var(--text-secondary)" }}>Kembali</span>
              <span style={{ fontFamily: "DM Mono" }}>
                {fmtCurrency(tx.change_amount)}
              </span>
            </div>
          </>
        )}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 16,
            fontWeight: 700,
            borderTop: "1px solid var(--border)",
            paddingTop: 10,
            marginTop: 6,
            marginBottom: 20
          }}
        >
          <span>Total</span>
          <span style={{ fontFamily: "DM Mono" }}>{fmtCurrency(tx.total)}</span>
        </div>
        <div
          style={{
            textAlign: "center",
            fontSize: 12,
            color: "var(--text-muted)",
            marginBottom: 20
          }}
        >
          Terima kasih sudah berbelanja!
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary btn-full" onClick={onClose}>
            Tutup
          </button>
          <button
            className="btn btn-primary btn-full"
            onClick={() => printElement(printRef.current)}
          >
            <FiPrinter size={15} color="#fff" />
            Cetak
          </button>
        </div>
      </div>

      <PrintArea areaRef={printRef} className="struk-print">
        <StrukPrintContent tx={tx} />
      </PrintArea>
    </div>
  );
}
