import { describe, expect, test } from "bun:test";
import { DEFAULT_LOCALE, LOCALES } from "../enums";
import { en, ms, MS_NEEDS_REVIEW, t, tn, type TranslationKey } from "./index";

const keys = Object.keys(en) as TranslationKey[];
const placeholders = (value: string): string[] => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "").sort();

describe("dictionaries", () => {
  test("EN and MS have identical key sets", () => {
    expect(Object.keys(ms).sort()).toEqual([...keys].sort());
  });

  test("placeholders match per key", () => {
    for (const key of keys) {
      expect({ key, placeholders: placeholders(ms[key]) }).toEqual({ key, placeholders: placeholders(en[key]) });
    }
  });

  test("no empty values", () => {
    for (const key of keys) {
      expect(en[key].trim()).not.toBe("");
      expect(ms[key].trim()).not.toBe("");
    }
  });

  test("every .one has an .other partner and uses {count}", () => {
    for (const key of keys.filter((k) => k.endsWith(".one"))) {
      const other = key.replace(/\.one$/, ".other");
      expect(keys).toContain(other as TranslationKey);
      expect(en[key]).toContain("{count}");
    }
  });

  test("values are sentence case (uppercase comes from CSS)", () => {
    const allowed = new Set<TranslationKey>(["receipt.imei"]);
    for (const [locale, dict] of [["EN", en], ["MS", ms]] as const) {
      for (const key of keys) {
        const value = dict[key];
        const shouting = /[A-Z]{4,}/.test(value.replace(/\b(IMEI|DuitNow|WhatsApp|AfixGadget|SSM|POS)\b/g, ""));
        expect({ locale, key, shouting: allowed.has(key) ? false : shouting }).toEqual({ locale, key, shouting: false });
      }
    }
  });

  test("review list only contains real keys", () => {
    for (const key of MS_NEEDS_REVIEW) expect(keys).toContain(key);
  });
});

describe("translate", () => {
  test("interpolates params", () => {
    expect(t("EN", "pin.lockedFor", { seconds: 7 })).toBe("Locked. Try again in 7s");
    expect(t("MS", "pin.lockedFor", { seconds: 7 })).toContain("7s");
  });

  test("plural helper picks one/other", () => {
    expect(tn("EN", "intake.brandCount", 1)).toBe("1 brand");
    expect(tn("EN", "intake.brandCount", 3)).toBe("3 brands");
    expect(tn("MS", "intake.brandCount", 3)).toBe("3 jenama");
  });

  test("locale enum", () => {
    expect(LOCALES).toEqual(["EN", "MS"]);
    expect(DEFAULT_LOCALE).toBe("EN");
  });
});
