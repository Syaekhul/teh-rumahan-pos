import { useState, useEffect, lazy, Suspense } from "react";
import {
  FiBarChart2,
  FiArrowDown,
  FiFileText,
  FiBox,
  FiClock,
  FiUser
} from "react-icons/fi";
import { sb } from "../../config/supabase";
import PageLoader from "../../components/PageLoader";

// Setiap halaman dimuat saat pertama kali dibuka.
const DashboardPage = lazy(() => import("./DashboardPage"));
const PengeluaranPage = lazy(() => import("../shared/PengeluaranPage"));
const LaporanPage = lazy(() => import("./LaporanPage"));
const ProductsPage = lazy(() => import("./ProductsPage"));
const RiwayatPage = lazy(() => import("../shared/RiwayatPage"));
const AkunPage = lazy(() => import("./AkunPage"));

export default function OwnerApp({ user, onLogout }) {
  const [tab, setTab] = useState("dashboard");
  const [pendingKey, setPendingKey] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);

  // Jumlah pengajuan koreksi yang menunggu (untuk badge di menu Riwayat)
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { count, error } = await sb
        .from("correction_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (cancelled) return;
      if (error) {
        console.error("[owner] gagal memuat jumlah pengajuan:", error);
        return;
      }
      setPendingCount(count || 0);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [pendingKey]);

  const refreshPending = () => setPendingKey((k) => k + 1);

  const pages = {
    dashboard: <DashboardPage />,
    pengeluaran: <PengeluaranPage user={user} />,
    laporan: <LaporanPage />,
    riwayat: (
      <RiwayatPage
        mode="owner"
        user={user}
        pendingCount={pendingCount}
        onCorrectionsChanged={refreshPending}
      />
    ),
    products: <ProductsPage />,
    akun: <AkunPage user={user} onLogout={onLogout} />
  };

  const navItems = [
    { key: "dashboard", icon: <FiBarChart2 size={20} />, label: "Dashboard" },
    { key: "pengeluaran", icon: <FiArrowDown size={20} />, label: "Keluar" },
    { key: "laporan", icon: <FiFileText size={20} />, label: "Laporan" },
    {
      key: "riwayat",
      icon: <FiClock size={20} />,
      label: "Riwayat",
      dot: pendingCount > 0
    },
    { key: "products", icon: <FiBox size={20} />, label: "Produk" },
    { key: "akun", icon: <FiUser size={20} />, label: "Akun" }
  ];

  return (
    <div className="app">
      <div className="topbar">
        <div className="topbar-brand">
          POS Es Teh <span>· Owner</span>
        </div>
        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
          {user.profile?.name}
        </div>
      </div>

      <div className="page" style={{ overflow: "hidden", flex: 1 }}>
        <Suspense fallback={<PageLoader />}>{pages[tab]}</Suspense>
      </div>

      <nav className="bottom-nav">
        {navItems.map((n) => (
          <button
            key={n.key}
            className={`nav-item${tab === n.key ? " active" : ""}`}
            onClick={() => {
              setTab(n.key);
              if (n.key === "riwayat") refreshPending();
            }}
            style={{ position: "relative" }}
          >
            {n.icon}
            {n.label}
            {n.dot && (
              <span
                aria-label={`${pendingCount} pengajuan koreksi menunggu`}
                style={{
                  position: "absolute",
                  top: 6,
                  left: "calc(50% + 8px)",
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "var(--red)"
                }}
              />
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}
