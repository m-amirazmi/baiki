import { describe, expect, test } from "bun:test";
import { createTranslator, en, ms, type TranslationKey } from "./i18n";
import { formatInfo, INFO_LABELS } from "./info-labels";

const labelKeys = (Object.keys(en) as TranslationKey[]).filter((key) => key.startsWith("label.") && key !== "label.pair");

describe("info labels", () => {
  test("every approved label has a dictionary entry, and every entry is approved", () => {
    expect(labelKeys.map(String).sort()).toEqual(INFO_LABELS.map((label) => `label.${label}`).sort());
  });

  test("labels stay short: at most two words, no placeholders or punctuation", () => {
    for (const key of labelKeys) {
      for (const value of [en[key], ms[key]]) {
        expect({ key, value, ok: value.split(" ").length <= 2 && !/[{}:.·]/.test(value) }).toEqual({ key, value, ok: true });
      }
    }
  });

  test("formats as Label: value in both locales", () => {
    expect(formatInfo(createTranslator("EN").t, "warranty", "25 Dec 2026")).toBe("Warranty: 25 Dec 2026");
    expect(formatInfo(createTranslator("EN").t, "rework", "R-2611-0901")).toBe("Rework: R-2611-0901");
    expect(formatInfo(createTranslator("EN").t, "stock", 4)).toBe("Stock: 4");
    expect(formatInfo(createTranslator("MS").t, "bought", "21 Okt 2026")).toBe("Dibeli: 21 Okt 2026");
  });
});
