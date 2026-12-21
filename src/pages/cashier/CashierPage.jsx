import { useState, useEffect } from "react";
import { sb } from "../../config/supabase";
import { fmtCurrency } from "../../utils/helpers";
import { PRODUCT_CATEGORIES, QRIS_IMAGE } from "../../config/app";
import StrukModal from "../../components/StrukModal";
import {
  FiSearch,
  FiImage,
  FiPlus,
  FiMinus,
  FiTrash2,
  FiShoppingCart,
  FiCheckCircle
} from "react-icons/fi";

export default function KasirPage() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("Semua");
  const [loading, setLoading] = useState(true);

  // Checkout states
  const [paymentMethod, setPaymentMethod] = useState("tunai");
  const [amountPaid, setAmountPaid] = useState("");
  const [processing, setProcessing] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [strukTx, setStrukTx] = useState(null);

  const categories = ["Semua", ...PRODUCT_CATEGORIES];

  useEffect(() => {
    const loadProducts = async () => {
      const { data, error } = await sb
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name");
      if (error) {
        console.error("[kasir] gagal memuat produk:", error);
        setErrorMsg("Gagal memuat daftar produk: " + error.message);
      }
      setProducts(data || []);
      setLoading(false);
    };
    loadProducts();
  }, []);

  // Filter produk berdasarkan kategori dan pencarian
  const filteredProducts = products.filter((p) => {
    const matchCategory =
      activeCategory === "Semua" || p.category === activeCategory;
    const matchSearch = p.name
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  // Fungsi Keranjang
  const addToCart = (product) => {
    setCart((prev) => {
      const exists = prev.find((item) => item.id === product.id);
      if (exists) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateQty = (id, delta) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newQty = item.qty + delta;
          return newQty > 0 ? { ...item, qty: newQty } : item;
        }
        return item;
      })
    );
  };

  const removeFromCart = (id) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);

  // Fungsi Pembayaran
  const handleCheckout = async () => {
    if (cart.length === 0 || processing) return;
    setErrorMsg("");

    const amount =
      paymentMethod === "tunai"
        ? parseInt(String(amountPaid).replace(/\D/g, ""), 10) || 0
        : total;
    if (paymentMethod === "tunai" && amount < total) {
      setErrorMsg("Nominal uang tunai kurang dari total pesanan.");
      return;
    }

    setProcessing(true);

    // Transaksi dan item disimpan sekaligus di server; harga diambil dari
    // database, bukan dari keranjang.
    const { data: tx, error } = await sb.rpc("create_transaction", {
      p_items: cart.map((item) => ({ product_id: item.id, quantity: item.qty })),
      p_payment_method: paymentMethod,
      p_amount_paid: paymentMethod === "tunai" ? amount : null
    });

    if (error || !tx) {
      console.error("[kasir] create_transaction gagal:", error);
      setErrorMsg(
        "Transaksi gagal disimpan: " +
          (error?.message || "tidak ada respons dari server.")
      );
      setProcessing(false);
      return;
    }

    setSuccessMsg(
      `Transaksi ${tx.transaction_number} Berhasil! Kembalian: ${fmtCurrency(tx.change_amount || 0)}`
    );
    setCart([]);
    setAmountPaid("");
    setProcessing(false);
    setStrukTx(tx);

    setTimeout(() => setSuccessMsg(""), 5000);
  };

  return (
    <div
      className="page-content"
      style={{
        display: "flex",
        gap: "20px",
        height: "100%",
        padding: "16px",
        overflow: "hidden",
        maxWidth: "1200px",
        margin: "0 auto"
      }}
    >
      {/* BAGIAN KIRI: DAFTAR PRODUK */}
      <div
        style={{
          flex: "1 1 65%",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          overflow: "hidden"
        }}
      >
        {/* Header Kiri: Search & Tabs */}
        <div style={{ marginBottom: "16px" }}>
          <div style={{ position: "relative", marginBottom: "12px" }}>
            <FiSearch
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }}
              size={18}
            />
            <input
              type="text"
              className="form-input"
              placeholder="Cari menu (cth: Es Teh Manis)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                paddingLeft: "38px",
                borderRadius: "100px",
                border: "1px solid var(--border)"
              }}
            />
          </div>

          <div
            className="tabs"
            style={{
              display: "flex",
              gap: "8px",
              overflowX: "auto",
              paddingBottom: "4px"
            }}
          >
            {categories.map((cat) => (
              <button
                key={cat}
                className={`tab-btn ${activeCategory === cat ? "active" : ""}`}
                onClick={() => setActiveCategory(cat)}
                style={{
                  whiteSpace: "nowrap",
                  borderRadius: "100px",
                  padding: "6px 16px",
                  border:
                    activeCategory === cat ? "none" : "1px solid var(--border)"
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Grid Produk */}
        <div style={{ flex: 1, overflowY: "auto", paddingRight: "4px" }}>
          {loading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "40px"
              }}
            >
              <div className="spinner" />
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state" style={{ marginTop: "40px" }}>
              <FiSearch size={32} color="var(--text-muted)" />
              <p>Produk tidak ditemukan</p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
                gap: "12px"
              }}
            >
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => addToCart(p)}
                  style={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    overflow: "hidden",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    transition: "transform 0.1s ease, box-shadow 0.1s ease"
                  }}
                  onMouseDown={(e) =>
                    (e.currentTarget.style.transform = "scale(0.96)")
                  }
                  onMouseUp={(e) =>
                    (e.currentTarget.style.transform = "scale(1)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.transform = "scale(1)")
                  }
                >
                  {/* Ruang Gambar */}
                  <div
                    style={{
                      height: "120px",
                      background: "var(--surface-2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                  >
                    {p.image_url ? (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover"
                        }}
                      />
                    ) : (
                      <FiImage size={32} color="var(--border)" />
                    )}
                  </div>
                  {/* Detail Produk */}
                  <div style={{ padding: "10px" }}>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 600,
                        lineHeight: 1.3,
                        marginBottom: "4px",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden"
                      }}
                    >
                      {p.name}
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        fontFamily: "DM Mono",
                        color: "var(--accent)"
                      }}
                    >
                      {fmtCurrency(p.price)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BAGIAN KANAN: KERANJANG & CHECKOUT */}
      <div
        style={{
          flex: "1 1 35%",
          minWidth: "300px",
          display: "flex",
          flexDirection: "column",
          background: "var(--surface)",
          borderRadius: "var(--radius)",
          border: "1px solid var(--border)",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            padding: "16px",
            borderBottom: "1px solid var(--border)",
            background: "var(--surface-2)",
            display: "flex",
            alignItems: "center",
            gap: "8px"
          }}
        >
          <FiShoppingCart size={18} />
          <span style={{ fontWeight: 700, fontSize: "15px" }}>
            Pesanan Saat Ini
          </span>
          <span className="badge badge-blue" style={{ marginLeft: "auto" }}>
            {totalItems} item
          </span>
        </div>

        {/* List Keranjang */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px" }}>
          {successMsg && (
            <div
              className="alert alert-success"
              style={{
                marginBottom: "16px",
                display: "flex",
                alignItems: "center",
                gap: "6px"
              }}
            >
              <FiCheckCircle size={16} /> {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="alert alert-error" style={{ marginBottom: "16px" }}>
              {errorMsg}
            </div>
          )}

          {cart.length === 0 && !successMsg ? (
            <div className="empty-state" style={{ marginTop: "40px" }}>
              <p>Keranjang masih kosong</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "16px",
                  paddingBottom: "16px",
                  borderBottom: "1px dashed var(--border)"
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "14px", fontWeight: 600 }}>
                    {item.name}
                  </div>
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--text-muted)",
                      fontFamily: "DM Mono",
                      marginTop: "4px"
                    }}
                  >
                    {fmtCurrency(item.price)}
                  </div>
                </div>

                <div
                  style={{ display: "flex", alignItems: "center", gap: "12px" }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      background: "var(--surface-2)",
                      borderRadius: "100px",
                      padding: "2px"
                    }}
                  >
                    <button
                      className="btn btn-ghost"
                      style={{ padding: "6px", borderRadius: "50%" }}
                      onClick={() => updateQty(item.id, -1)}
                    >
                      <FiMinus size={14} />
                    </button>
                    <span
                      style={{
                        width: "24px",
                        textAlign: "center",
                        fontWeight: 600,
                        fontSize: "14px",
                        fontFamily: "DM Mono"
                      }}
                    >
                      {item.qty}
                    </span>
                    <button
                      className="btn btn-ghost"
                      style={{ padding: "6px", borderRadius: "50%" }}
                      onClick={() => updateQty(item.id, 1)}
                    >
                      <FiPlus size={14} />
                    </button>
                  </div>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: "6px", color: "var(--red)" }}
                    onClick={() => removeFromCart(item.id)}
                  >
                    <FiTrash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Area Pembayaran */}
        <div
          style={{
            padding: "16px",
            borderTop: "1px solid var(--border)",
            background: "var(--surface)"
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: "16px"
            }}
          >
            <span style={{ fontSize: "16px", color: "var(--text-muted)" }}>
              Total Tagihan
            </span>
            <span
              style={{
                fontSize: "24px",
                fontWeight: 700,
                fontFamily: "DM Mono",
                color: "var(--text-primary)"
              }}
            >
              {fmtCurrency(total)}
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "8px",
              marginBottom: "16px"
            }}
          >
            <button
              className={`btn ${paymentMethod === "tunai" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setPaymentMethod("tunai")}
            >
              Tunai
            </button>
            <button
              className={`btn ${paymentMethod === "qris" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setPaymentMethod("qris");
                setAmountPaid("");
              }}
            >
              QRIS
            </button>
          </div>

          {paymentMethod === "qris" && <QrisPanel total={total} />}

          {paymentMethod === "tunai" && (
            <div className="form-group" style={{ marginBottom: "16px" }}>
              <label className="form-label" style={{ fontSize: "12px" }}>
                Uang Diterima (Rp)
              </label>
              <input
                className="form-input"
                type="number"
                inputMode="numeric"
                placeholder="0"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  fontFamily: "DM Mono"
                }}
              />
            </div>
          )}

          <button
            className="btn btn-primary btn-full btn-lg"
            onClick={handleCheckout}
            disabled={processing || cart.length === 0}
            style={{ height: "54px", fontSize: "16px" }}
          >
            {processing ? (
              <div
                className="spinner"
                style={{
                  borderColor: "rgba(255,255,255,0.3)",
                  borderTopColor: "#fff"
                }}
              />
            ) : paymentMethod === "qris" ? (
              "Sudah dibayar"
            ) : (
              "Proses Pembayaran"
            )}
          </button>
        </div>
      </div>

      {strukTx && (
        <StrukModal tx={strukTx} onClose={() => setStrukTx(null)} />
      )}
    </div>
  );
}

// QRIS statis toko (GoPay Merchant). Kasir menekan "Sudah dibayar" setelah
// melihat notifikasi pembayaran masuk di aplikasi GoPay Merchant.
function QrisPanel({ total }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      style={{
        textAlign: "center",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius)",
        padding: 12,
        marginBottom: 16
      }}
    >
      {failed ? (
        <div
          style={{
            fontSize: 13,
            color: "var(--text-muted)",
            padding: "24px 8px",
            background: "var(--surface-2)",
            borderRadius: "var(--radius-sm)"
          }}
        >
          Taruh gambar QRIS toko di public/qris-gopay.png
        </div>
      ) : (
        <img
          src={QRIS_IMAGE}
          alt="QRIS toko"
          onError={() => setFailed(true)}
          style={{ width: "100%", maxWidth: 260, height: "auto" }}
        />
      )}
      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
        Minta pelanggan bayar sebesar
      </div>
      <div style={{ fontSize: 30, fontWeight: 700, fontFamily: "DM Mono" }}>
        {fmtCurrency(total)}
      </div>
      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
        Cek notifikasi GoPay Merchant, lalu tekan "Sudah dibayar".
      </div>
    </div>
  );
}
