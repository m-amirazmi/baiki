const KNOWN = [
  "INSUFFICIENT_STOCK",
  "UNIT_NOT_AVAILABLE",
  "TICKET_NOT_READY",
  "PRICE_CHANGED",
  "ITEM_INACTIVE",
  "ITEM_NOT_FOUND",
  "REPAIR_NOT_FOUND",
  "REPAIR_DEPOSIT_EXCEEDS_TOTAL",
  "CLIENT_MUTATION_CONFLICT",
  "INVALID_MANAGER_PIN",
  "PIN_LOCKED",
  "TENDER_INSUFFICIENT",
  "TENDER_MISMATCH",
  "DISCOUNT_EXCEEDS_SUBTOTAL",
  "SALE_ALREADY_VOIDED",
  "TICKET_STATE_CONFLICT",
  "REWORK_NOT_ELIGIBLE",
  "MANAGER_PIN_REQUIRED",
  "BRAND_NAME_TAKEN",
  "MODEL_NAME_TAKEN",
  "VALIDATION",
  "NETWORK",
] as const;

type KnownCode = (typeof KNOWN)[number];
export type ApiErrorKey = `apiError.${KnownCode | "UNKNOWN"}`;

const isKnown = (code: string): code is KnownCode => (KNOWN as readonly string[]).includes(code);

/** Translation key for an API error code; unknown codes fall back to `apiError.UNKNOWN`. */
export function errorKey(code: string | null | undefined): ApiErrorKey {
  return code && isKnown(code) ? `apiError.${code}` : "apiError.UNKNOWN";
}
