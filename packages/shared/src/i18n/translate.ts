import type { Locale } from "../enums";
import { en, type TranslationKey } from "./en";
import { ms } from "./ms";

export type { TranslationKey };

export const dictionaries: Record<Locale, Record<TranslationKey, string>> = { EN: en, MS: ms };

/** Value for `<html lang>`. */
export const LOCALE_HTML_LANG: Record<Locale, string> = { EN: "en", MS: "ms" };
/** BCP 47 tag for `Intl` / `toLocaleString`. */
export const LOCALE_TAGS: Record<Locale, string> = { EN: "en-MY", MS: "ms-MY" };

type Placeholders<S extends string> = S extends `${string}{${infer P}}${infer Rest}` ? P | Placeholders<Rest> : never;
export type TranslateParams = Record<string, string | number>;
type ParamsFor<K extends TranslationKey> = [Placeholders<(typeof en)[K]>] extends [never]
  ? []
  : [params: Record<Placeholders<(typeof en)[K]>, string | number>];

/** Base of every `<base>.one` / `<base>.other` pair, e.g. `intake.brandCount`. */
export type PluralKey = TranslationKey extends infer K ? (K extends `${infer B}.one` ? B : never) : never;

function interpolate(template: string, params: TranslateParams | undefined): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** `t("EN", "pin.lockedFor", { seconds: 5 })`. Placeholders are checked at compile time. */
export function t<K extends TranslationKey>(locale: Locale, key: K, ...args: ParamsFor<K>): string {
  const params: TranslateParams | undefined = args[0];
  return interpolate(dictionaries[locale][key], params);
}

/** Plural-aware lookup over `<base>.one` / `<base>.other`; `{count}` is filled in automatically. */
export function tn(locale: Locale, base: PluralKey, count: number, params?: TranslateParams): string {
  const category = new Intl.PluralRules(LOCALE_TAGS[locale]).select(count);
  const key: TranslationKey = category === "one" ? `${base}.one` : `${base}.other`;
  return interpolate(dictionaries[locale][key], { ...params, count });
}

export type Translator = <K extends TranslationKey>(key: K, ...args: ParamsFor<K>) => string;
export type PluralTranslator = (base: PluralKey, count: number, params?: TranslateParams) => string;

/** Binds a locale, for hooks and non-React callers. */
export function createTranslator(locale: Locale): { t: Translator; tn: PluralTranslator } {
  return {
    t: (key, ...args) => t(locale, key, ...args),
    tn: (base, count, params) => tn(locale, base, count, params),
  };
}
