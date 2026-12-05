import { Dexie, type EntityTable } from "dexie";
import { authMeSchema, generateRepairToken, type AuthMeDto } from "@baiki/shared";
import type {
  CategoryTree,
  CheckoutInput,
  CounterCatalogItem,
  CounterTechnicianDto,
  PaymentMethod,
  CreateRepairInput,
  OutletDto,
  ShopSettings,
  TaxonomyScope,
} from "@baiki/shared";
import type { SaleReceiptLine } from "@baiki/ui";

export const OUTBOX_STATUSES = ["QUEUED", "SYNCING", "SYNCED", "FAILED"] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

/** Result of a synced intake: enough to reprint the receipt with server numbers and tokens. */
export interface IntakeOutboxResult {
  repairId: string;
  ticketNumber: string;
  trackingToken: string;
  techToken: string;
}

/** Intake payload as queued: always carries the client-generated tracking token. */
export type IntakePayload = CreateRepairInput & { clientMutationId: string; trackingToken: string };

/** Everything the 80mm receipt needs, captured at submit time so it prints offline. */
export interface IntakeReceiptSnapshot {
  outletName: string;
  customerName: string;
  customerPhone: string;
  deviceLabel: string;
  imeiOrSerial: string | null;
  reportedIssue: string;
  /** Picked predefined issues; missing on snapshots saved before issues existed. */
  issueNames?: string[];
  estimatedCostSen: number;
  depositPaidSen: number;
  tncSnapshot: string;
  techName: string | null;
  techPhone: string | null;
  /** Warranty rework source ticket number; absent on snapshots saved before rework existed. */
  reworkOfTicketNumber?: string | null;
}

interface OutboxBase {
  /** Primary key. Also sent to the API for server-side idempotency. */
  clientMutationId: string;
  /** Provisional local number until the server assigns the real one. */
  provisionalNumber: string;
  status: OutboxStatus;
  attempts: number;
  error: string | null;
  /** Machine-readable cause of the last failure (ApiRequestError.code), for translated messages and retry rules. */
  errorCode: string | null;
  /** Staff who rang this up. Replay only runs as this person so the server records the right cashier. Null on legacy rows. */
  staffId: string | null;
  createdAt: number;
}

export interface IntakeOutboxEntry extends OutboxBase {
  kind: "REPAIR_INTAKE";
  payload: IntakePayload;
  /** True when the tracking token changed after a receipt may already have been printed. */
  reprintRequired: boolean;
  /** Times the tracking token was regenerated after a collision. Absent on older rows; read as 0. */
  tokenRegenerations?: number;
  receipt: IntakeReceiptSnapshot;
  result: IntakeOutboxResult | null;
}

/**
 * Checkout body as queued. The manager PIN is deliberately not part of this type (`never`), so a PIN
 * can never be written to IndexedDB. Discounted sales go through the direct, online-only path.
 */
export type SalePayload = Omit<CheckoutInput, "managerPin" | "customerId"> & {
  clientMutationId: string;
  expectedTotalSen: number;
  managerPin?: never;
};

export interface SaleReceiptSnapshot {
  outletName: string;
  cashierName: string;
  lines: (SaleReceiptLine & { detail: string | null })[];
  subtotalSen: number;
  discountAmountSen: number;
  totalAmountSen: number;
  paymentMethod: PaymentMethod;
  amountTenderedSen: number;
  changeGivenSen: number;
  approverName: string | null;
}

export interface SaleOutboxResult {
  saleId: string;
  receiptNumber: string;
  totalAmountSen: number;
}

export interface SaleOutboxEntry extends OutboxBase {
  kind: "SALE";
  payload: SalePayload;
  receipt: SaleReceiptSnapshot;
  result: SaleOutboxResult | null;
}

export type OutboxEntry = IntakeOutboxEntry | SaleOutboxEntry;

/** Cached terminal-outlet catalog rows (never carries cost price). */
export type CatalogRow = CounterCatalogItem;

/** Ready repair awaiting payment. Tokens are deliberately not cached. */
export interface ReadyRepairRow {
  id: string;
  outletId: string;
  ticketNumber: string;
  customerName: string;
  customerPhone: string;
  deviceLabel: string;
  imeiOrSerial: string | null;
  finalTotalSen: number;
  depositPaidSen: number;
  updatedAt: string;
}

export interface CatalogMeta {
  outletId: string;
  syncedAt: string;
}

export interface TaxonomyRow {
  scope: TaxonomyScope;
  tree: CategoryTree[];
}

export interface KvRow {
  key: string;
  value: unknown;
}

export type StaffRow = CounterTechnicianDto & { outletId: string };

class CounterDb extends Dexie {
  outlets!: EntityTable<OutletDto, "id">;
  taxonomy!: EntityTable<TaxonomyRow, "scope">;
  shopSettings!: EntityTable<ShopSettings, "id">;
  staff!: EntityTable<CounterTechnicianDto & { outletId: string }, "id">;
  outbox!: EntityTable<OutboxEntry, "clientMutationId">;
  catalog!: EntityTable<CatalogRow, "id">;
  readyRepairs!: EntityTable<ReadyRepairRow, "id">;
  kv!: EntityTable<KvRow, "key">;

  constructor() {
    super("baiki-counter");
    this.version(1).stores({
      outlets: "id",
      taxonomy: "scope",
      shopSettings: "id",
      staff: "id, outletId",
      outbox: "clientMutationId, status, createdAt",
      kv: "key",
    });
    this.version(2)
      .stores({
        outlets: "id",
        taxonomy: "scope",
        shopSettings: "id",
        staff: "id, outletId",
        outbox: "clientMutationId, status, createdAt",
        kv: "key",
      })
      .upgrade((tx) =>
        tx
          .table("outbox")
          .toCollection()
          .modify((row: IntakeOutboxEntry) => {
            row.reprintRequired ??= false;
            if (row.status !== "SYNCED" && !row.payload.trackingToken) {
              row.payload.trackingToken = generateRepairToken();
              row.reprintRequired = true;
            }
          }),
      );
    this.version(3)
      .stores({
        outlets: "id",
        taxonomy: "scope",
        shopSettings: "id",
        staff: "id, outletId",
        kv: "key",
        outbox: "clientMutationId, status, createdAt, kind",
        catalog: "id, barcode, sku, itemType",
        readyRepairs: "id, outletId",
      })
      .upgrade((tx) =>
        tx
          .table("outbox")
          .toCollection()
          .modify((row: Partial<OutboxEntry> & { staffId?: string | null; errorCode?: string | null }) => {
            row.staffId ??= null;
            row.errorCode ??= null;
            row.kind ??= "REPAIR_INTAKE";
          }),
      );
  }
}

export const counterDb = new CounterDb();

export const ME_KEY = "auth-me";
export const PENDING_LOCK_KEY = "pending-lock";
export const TERMINAL_NAME_KEY = "terminal-name";
export const CATALOG_META_KEY = "catalog-meta";

export async function readMe(): Promise<AuthMeDto | null> {
  const row = await counterDb.kv.get(ME_KEY);
  const parsed = authMeSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : null;
}
