export const formatDateTime = (iso: string | number | Date): string =>
  new Date(iso).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

export const trackerUrl = (path: "r" | "t", token: string): string => {
  const base = (import.meta.env.VITE_TRACKER_URL ?? "http://localhost:14300").replace(/\/$/, "");
  return `${base}/${path}/${token}`;
};
