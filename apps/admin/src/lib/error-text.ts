import type { TranslationKey, Translator } from "@baiki/shared";
import { ApiRequestError } from "./api-error";

const CODE_KEYS = {
  INSUFFICIENT_STOCK: "apiError.INSUFFICIENT_STOCK",
  UNIT_NOT_AVAILABLE: "apiError.UNIT_NOT_AVAILABLE",
  INVALID_MANAGER_PIN: "apiError.INVALID_MANAGER_PIN",
  PIN_LOCKED: "apiError.PIN_LOCKED",
  VALIDATION: "apiError.VALIDATION",
  NETWORK: "apiError.NETWORK",
  FORBIDDEN: "adminError.FORBIDDEN",
  OUTLET_FORBIDDEN: "adminError.OUTLET_FORBIDDEN",
  UNAUTHENTICATED: "adminError.UNAUTHENTICATED",
  INVALID_CREDENTIALS: "adminError.INVALID_CREDENTIALS",
  RATE_LIMITED: "adminError.RATE_LIMITED",
  SKU_TAKEN: "adminError.SKU_TAKEN",
  ISSUE_SLUG_TAKEN: "adminError.ISSUE_SLUG_TAKEN",
  BARCODE_TAKEN: "adminError.BARCODE_TAKEN",
  EMAIL_TAKEN: "adminError.EMAIL_TAKEN",
  OUTLET_CODE_TAKEN: "adminError.OUTLET_CODE_TAKEN",
  IMEI_TAKEN: "adminError.IMEI_TAKEN",
  ITEM_HAS_STOCK: "adminError.ITEM_HAS_STOCK",
  ITEM_NOT_FOUND: "adminError.ITEM_NOT_FOUND",
  LAST_OWNER: "adminError.LAST_OWNER",
  PIN_CONFLICT: "adminError.PIN_CONFLICT",
  OUTLET_INACTIVE: "adminError.OUTLET_INACTIVE",
  NEGATIVE_OVERRIDE_REQUIRES_OWNER: "adminError.NEGATIVE_OVERRIDE_REQUIRES_OWNER",
  SERIALIZED_NEGATIVE_FORBIDDEN: "adminError.SERIALIZED_NEGATIVE_FORBIDDEN",
} as const satisfies Record<string, TranslationKey>;

const isKnown = (code: string): code is keyof typeof CODE_KEYS => code in CODE_KEYS;

/** Translated message for a failed request; unknown codes fall back to a generic message. */
export function errorText(error: unknown, t: Translator): string {
  if (error instanceof ApiRequestError) {
    return isKnown(error.code) ? t(CODE_KEYS[error.code]) : t("apiError.UNKNOWN");
  }
  return t("apiError.UNKNOWN");
}
