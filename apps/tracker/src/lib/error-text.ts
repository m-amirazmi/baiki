import type { TranslationKey, Translator } from "@baiki/shared";
import { ApiRequestError } from "./api-error";

const CODE_KEYS = {
  INSUFFICIENT_STOCK: "apiError.INSUFFICIENT_STOCK",
  PIN_LOCKED: "apiError.PIN_LOCKED",
  VALIDATION: "apiError.VALIDATION",
  NETWORK: "apiError.NETWORK",
  ITEM_NOT_FOUND: "apiError.ITEM_NOT_FOUND",
  TICKET_CLOSED: "tech.error.TICKET_CLOSED",
  TICKET_NOT_EDITABLE: "tech.error.TICKET_NOT_EDITABLE",
  INVALID_STATUS_TRANSITION: "tech.error.INVALID_STATUS_TRANSITION",
  ATTACHMENT_LIMIT: "tech.error.ATTACHMENT_LIMIT",
  INVALID_PIN: "tech.error.INVALID_PIN",
  SERIALIZED_PART_UNSUPPORTED: "tech.error.SERIALIZED_PART_UNSUPPORTED",
  AMOUNT_TOO_LARGE: "tech.error.AMOUNT_TOO_LARGE",
} as const satisfies Record<string, TranslationKey>;

const isKnown = (code: string): code is keyof typeof CODE_KEYS => code in CODE_KEYS;

/** Translated message for a failed request; unknown codes fall back to a generic message. */
export function errorText(error: unknown, t: Translator): string {
  if (error instanceof ApiRequestError && isKnown(error.code)) return t(CODE_KEYS[error.code]);
  return t("apiError.UNKNOWN");
}
