export const formatDateTime = (iso: string | number | Date): string =>
  new Date(iso).toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });

export const trackerUrl = (path: "r" | "t", token: string): string => {
  const base = (import.meta.env.VITE_TRACKER_URL ?? "http://localhost:14300").replace(/\/$/, "");
  return `${base}/${path}/${token}`;
};

/** `plural(1, "brand")` -> "1 brand", `plural(2, "brand")` -> "2 brands". Pass `many` for irregular plurals. */
export const plural = (count: number, one: string, many: string = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

/** Public URL of an object stored in RustFS (`${endpoint}/${bucket}/${objectKey}`), or null with no key. */
export const assetUrl = (objectKey: string | null | undefined): string | null => {
  if (!objectKey) return null;
  const base = (import.meta.env.VITE_STORAGE_PUBLIC_URL ?? "http://localhost:9000/baiki-assets").replace(/\/$/, "");
  return `${base}/${objectKey.replace(/^\//, "")}`;
};
