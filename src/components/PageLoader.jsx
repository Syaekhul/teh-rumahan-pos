// Indikator saat potongan kode halaman sedang dimuat (React.lazy).
export default function PageLoader({ fullScreen = false, text }) {
  if (fullScreen) {
    return (
      <div className="loading-screen">
        <div className="spinner" style={{ width: 28, height: 28 }} />
        {text && <p>{text}</p>}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
      <div className="spinner" />
    </div>
  );
}
