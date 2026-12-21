import { TZ } from "./date";

export const fmt = (n) => new Intl.NumberFormat("id-ID").format(n || 0);

export const fmtCurrency = (n) => "Rp " + fmt(n);

export const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ
  });

export const fmtDate = (iso) =>
  new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ
  });
