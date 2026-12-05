export const USER_ROLES = ["OWNER", "OUTLET_MANAGER", "FRONTDESK", "TECHNICIAN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const ITEM_TYPES = ["RETAIL", "PART", "SERVICE"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const SERIALIZED_STATUSES = ["IN_STOCK", "RESERVED", "SOLD", "DEFECTIVE"] as const;
export type SerializedStatus = (typeof SERIALIZED_STATUSES)[number];

export const STOCK_MOVEMENT_TYPES = [
  "STOCK_IN",
  "SALE",
  "REPAIR_PART",
  "TRANSFER",
  "ADJUSTMENT",
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const REPAIR_STATUSES = [
  "INTAKE",
  "DIAGNOSING",
  "WAITING_PARTS",
  "IN_REPAIR",
  "READY",
  "COMPLETED",
  "CANCELLED",
] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];
/** Tickets still being worked on: not yet ready for pickup, collected or cancelled. */
export const OPEN_REPAIR_STATUSES = ["INTAKE", "DIAGNOSING", "WAITING_PARTS", "IN_REPAIR"] as const satisfies readonly RepairStatus[];

/** Where a customer's known device came from: a past repair ticket or a serialized sale. */
export const KNOWN_DEVICE_SOURCES = ["REPAIR", "PURCHASE"] as const;
export type KnownDeviceSource = (typeof KNOWN_DEVICE_SOURCES)[number];

export const ATTACHMENT_STAGES = ["INTAKE", "DIAGNOSTIC", "AFTER_REPAIR"] as const;
export type AttachmentStage = (typeof ATTACHMENT_STAGES)[number];

export const PAYMENT_METHODS = ["CASH", "CARD", "QR_DUITNOW", "TRANSFER", "SPLIT"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SALE_STATUSES = ["COMPLETED", "VOIDED"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const SALE_LINE_TYPES = ["RETAIL", "SERVICE", "REPAIR_TICKET"] as const;
export type SaleLineType = (typeof SALE_LINE_TYPES)[number];

export const TAXONOMY_SCOPES = ["REPAIR", "POS"] as const;
export type TaxonomyScope = (typeof TAXONOMY_SCOPES)[number];

export const REPAIR_LINE_TYPES = ["PART", "SERVICE"] as const;
export type RepairLineType = (typeof REPAIR_LINE_TYPES)[number];

export const STOCK_REFERENCE_TYPES = [
  "SEED",
  "STOCK_IN",
  "TRANSFER",
  "ADJUSTMENT",
  "SALE",
  "SALE_VOID",
  "REPAIR_TICKET",
  "IMPORT",
] as const;
export type StockReferenceType = (typeof STOCK_REFERENCE_TYPES)[number];

export const CURRENCIES = ["MYR"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Placeholder email domain for floor staff without a real email. Never user-supplied. */
export const FLOOR_EMAIL_DOMAIN = "floor.baiki.invalid";

export const LOCALES = ["EN", "MS"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "EN";
