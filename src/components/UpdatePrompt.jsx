import { useRegisterSW } from "virtual:pwa-register/react";

// Pemberitahuan kecil saat versi baru aplikasi sudah siap dipakai.
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisterError(error) {
      console.error("[pwa] gagal mendaftarkan service worker:", error);
    }
  });

  if (!needRefresh) return null;

  return (
    <div className="update-prompt" role="status">
      <span>Versi baru tersedia</span>
      <button
        className="btn btn-primary btn-sm"
        onClick={() => updateServiceWorker(true)}
      >
        Muat ulang
      </button>
      <button
        className="btn btn-ghost btn-sm"
        onClick={() => setNeedRefresh(false)}
        aria-label="Nanti saja"
      >
        Nanti
      </button>
    </div>
  );
}
