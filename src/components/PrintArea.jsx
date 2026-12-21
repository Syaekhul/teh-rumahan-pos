import { createPortal } from "react-dom";

// Area khusus cetak, ditempel langsung di <body> dan tersembunyi di layar.
// Saat printElement() dipanggil, hanya area ini yang tercetak.
export default function PrintArea({ areaRef, className = "", children }) {
  return createPortal(
    <div ref={areaRef} className={`print-area ${className}`}>
      {children}
    </div>,
    document.body
  );
}
