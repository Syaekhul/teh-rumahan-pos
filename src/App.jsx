import { useState, useEffect } from "react";
import { sb } from "./config/supabase";
import { loadActiveProfile, INACTIVE_MSG } from "./utils/auth";
import Login from "./pages/Login";
import OwnerApp from "./pages/owner/OwnerApp";
import CashierApp from "./pages/cashier/CashierApp";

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
      const profile = await loadActiveProfile(session.user.id);
      if (cancelled) return;
      if (!profile) {
        await sb.auth.signOut();
        setUser(null);
        setAuthError(INACTIVE_MSG);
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

  if (loading)
    return (
      <div className="loading-screen">
        <div className="spinner" style={{ width: 28, height: 28 }} />
        <p>Memuat aplikasi...</p>
      </div>
    );

  // Jika user belum login, tampilkan halaman login
  if (!user) return <Login onLogin={handleLogin} initialError={authError} />;

  // Jika user sudah login, tampilkan halaman sesuai role
  if (user.profile.role === "owner") {
    return <OwnerApp user={user} onLogout={handleLogout} />;
  } else if (user.profile.role === "kasir") {
    return <CashierApp user={user} onLogout={handleLogout} />;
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
