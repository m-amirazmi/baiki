import { LOCALE_TAGS, type Locale } from "@baiki/shared";

export const formatDateTime = (iso: string | number | Date, locale: Locale): string =>
  new Date(iso).toLocaleString(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short" });

/** Public URL of an object stored in RustFS (`${endpoint}/${bucket}/${objectKey}`), or null with no key. */
export const assetUrl = (objectKey: string | null | undefined): string | null => {
  if (!objectKey) return null;
  const base = (import.meta.env.VITE_STORAGE_PUBLIC_URL ?? "http://localhost:9000/baiki-assets").replace(/\/$/, "");
  return `${base}/${objectKey.replace(/^\//, "")}`;
};
