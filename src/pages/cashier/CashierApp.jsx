import { useState, lazy, Suspense } from "react";
import { FiLogOut, FiMonitor, FiArrowDown, FiClock } from "react-icons/fi";
import CashierPage from "./CashierPage";
import PageLoader from "../../components/PageLoader";

// Halaman kasir utama langsung dimuat; halaman lain saat dibuka.
const PengeluaranPage = lazy(() => import("../shared/PengeluaranPage"));
const RiwayatPage = lazy(() => import("../shared/RiwayatPage"));

export default function CashierApp({ user, onLogout }) {
  const [tab, setTab] = useState("kasir");

  return (
    <div className="app">
      <div className="topbar">
        <div className="topbar-brand">
          POS Es Teh <span>· Kasir</span>
        </div>
        <div className="topbar-right">
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {user.profile?.name}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={onLogout}>
            <FiLogOut size={16} />
          </button>
        </div>
      </div>

      <div className="page" style={{ overflow: "hidden", flex: 1 }}>
        <Suspense fallback={<PageLoader />}>
          {tab === "kasir" && <CashierPage user={user} />}
          {tab === "riwayat" && <RiwayatPage mode="kasir" user={user} />}
          {tab === "pengeluaran" && <PengeluaranPage user={user} />}
        </Suspense>
      </div>

      <nav className="bottom-nav">
        {[
          { key: "kasir", icon: <FiMonitor size={20} />, label: "Kasir" },
          { key: "riwayat", icon: <FiClock size={20} />, label: "Riwayat" },
          {
            key: "pengeluaran",
            icon: <FiArrowDown size={20} />,
            label: "Pengeluaran"
          }
        ].map((n) => (
          <button
            key={n.key}
            className={`nav-item${tab === n.key ? " active" : ""}`}
            onClick={() => setTab(n.key)}
          >
            {n.icon}
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
