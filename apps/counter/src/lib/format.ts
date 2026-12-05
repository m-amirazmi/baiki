import { LOCALE_TAGS, type Locale } from "@baiki/shared";

export const formatDateTime = (iso: string | number | Date, locale: Locale): string =>
  new Date(iso).toLocaleString(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short" });

export const formatDate = (iso: string | number | Date, locale: Locale): string =>
  new Date(iso).toLocaleDateString(LOCALE_TAGS[locale], { dateStyle: "medium" });

export const trackerUrl = (path: "r" | "t", token: string): string => {
  const base = (import.meta.env.VITE_TRACKER_URL ?? "http://localhost:14300").replace(/\/$/, "");
  return `${base}/${path}/${token}`;
};

/** Public URL of an object stored in RustFS (`${endpoint}/${bucket}/${objectKey}`), or null with no key. */
export const assetUrl = (objectKey: string | null | undefined): string | null => {
  if (!objectKey) return null;
  const base = (import.meta.env.VITE_STORAGE_PUBLIC_URL ?? "http://localhost:9000/baiki-assets").replace(/\/$/, "");
  return `${base}/${objectKey.replace(/^\//, "")}`;
};
