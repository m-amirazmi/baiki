import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_HTML_LANG,
  createTranslator,
  type Locale,
  type PluralTranslator,
  type Translator,
} from "@baiki/shared";

export interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translator;
  tn: PluralTranslator;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStored(key: string): Locale {
  const stored = window.localStorage.getItem(key);
  return LOCALES.find((locale) => locale === stored) ?? DEFAULT_LOCALE;
}

export interface I18nProviderProps {
  children: ReactNode;
  storageKey?: string;
}

/** Holds the EN/MS locale, persists it in localStorage and keeps `<html lang>` in sync. */
export function I18nProvider({ children, storageKey = "baiki-locale" }: I18nProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(() => readStored(storageKey));

  useEffect(() => {
    document.documentElement.lang = LOCALE_HTML_LANG[locale];
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => {
      window.localStorage.setItem(storageKey, next);
      setLocaleState(next);
    },
    [storageKey],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ locale, setLocale, ...createTranslator(locale) }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** `const { t, tn, locale, setLocale } = useT()`. */
export function useT(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT must be used inside <I18nProvider>");
  return ctx;
}
