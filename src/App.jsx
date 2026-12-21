import { useState, useEffect, lazy, Suspense } from "react";
import { sb } from "./config/supabase";
import { loadActiveProfile } from "./utils/auth";
import Login from "./pages/Login";
import PageLoader from "./components/PageLoader";

// Aplikasi owner dan kasir dimuat terpisah agar unduhan awal lebih kecil.
const OwnerApp = lazy(() => import("./pages/owner/OwnerApp"));
const CashierApp = lazy(() => import("./pages/cashier/CashierApp"));

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    let cancelled = false;

    // Pastikan sesi milik akun yang terdaftar dan masih aktif.
    const checkSession = async (session) => {
      if (!session?.user) {
        if (!cancelled) setUser(null);
        return;
      }
      const { profile, message } = await loadActiveProfile(session.user.id);
      if (cancelled) return;
      if (!profile) {
        await sb.auth.signOut();
        setUser(null);
        setAuthError(message);
        return;
      }
      setUser({ ...session.user, profile });
    };

    // Cek session saat pertama kali dimuat
    sb.auth.getSession().then(async ({ data: { session } }) => {
      await checkSession(session);
      if (!cancelled) setLoading(false);
    });

    // Listener perubahan session. Panggilan Supabase di dalam callback
    // ditunda dengan setTimeout agar tidak mengunci proses auth.
    const { data: listener } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUser(null);
      } else if (event === "TOKEN_REFRESHED") {
        // Cek ulang status akun setiap token diperbarui.
        setTimeout(() => checkSession(session), 0);
      }
      // SIGNED_IN ditangani oleh halaman Login.
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleLogin = (u) => {
    setAuthError("");
    setUser(u);
  };

  const handleLogout = async () => {
    await sb.auth.signOut();
    setUser(null);
  };

  if (loading) return <PageLoader fullScreen text="Memuat aplikasi..." />;

  // Jika user belum login, tampilkan halaman login
  if (!user) return <Login onLogin={handleLogin} initialError={authError} />;

  // Jika user sudah login, tampilkan halaman sesuai role
  if (user.profile.role === "owner" || user.profile.role === "kasir") {
    const RoleApp = user.profile.role === "owner" ? OwnerApp : CashierApp;
    return (
      <Suspense fallback={<PageLoader fullScreen text="Memuat aplikasi..." />}>
        <RoleApp user={user} onLogout={handleLogout} />
      </Suspense>
    );
  } else {
    return (
      <div>
        <p>Role tidak dikenali.</p>
        <button onClick={handleLogout}>Logout</button>
      </div>
    );
  }
}

export default App;
