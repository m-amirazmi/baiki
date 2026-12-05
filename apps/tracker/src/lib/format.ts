import { LOCALE_TAGS, type Locale } from "@baiki/shared";

export const formatDateTime = (iso: string | number | Date, locale: Locale): string =>
  new Date(iso).toLocaleString(LOCALE_TAGS[locale], { dateStyle: "medium", timeStyle: "short" });
