// Cetak hanya satu area (lihat komponen PrintArea dan CSS @media print).
export function printElement(el) {
  if (!el) return;
  const cleanup = () => {
    el.classList.remove("print-active");
    document.body.classList.remove("printing");
    window.removeEventListener("afterprint", cleanup);
  };
  el.classList.add("print-active");
  document.body.classList.add("printing");
  window.addEventListener("afterprint", cleanup);
  window.print();
}
