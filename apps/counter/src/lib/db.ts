import { Dexie, type EntityTable } from "dexie";
import { authMeSchema, type AuthMeDto } from "@baiki/shared";
import type {
  CategoryTree,
  CounterTechnicianDto,
  CreateRepairInput,
  OutletDto,
  ShopSettings,
  TaxonomyScope,
} from "@baiki/shared";

export const OUTBOX_STATUSES = ["QUEUED", "SYNCING", "SYNCED", "FAILED"] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

/** Result of a synced intake: enough to reprint the receipt with server numbers and tokens. */
export interface IntakeOutboxResult {
  repairId: string;
  ticketNumber: string;
  trackingToken: string;
  techToken: string;
}

/** Everything the 80mm receipt needs, captured at submit time so it prints offline. */
export interface IntakeReceiptSnapshot {
  outletName: string;
  customerName: string;
  customerPhone: string;
  deviceLabel: string;
  imeiOrSerial: string | null;
  reportedIssue: string;
  estimatedCostSen: number;
  depositPaidSen: number;
  tncSnapshot: string;
  techName: string | null;
  techPhone: string | null;
}

export interface OutboxEntry {
  /** Primary key. Also sent to the API for server-side idempotency. */
  clientMutationId: string;
  kind: "REPAIR_INTAKE";
  payload: CreateRepairInput;
  receipt: IntakeReceiptSnapshot;
  /** Provisional local number until the server assigns R-YYMM-XXXX. */
  provisionalNumber: string;
  status: OutboxStatus;
  attempts: number;
  error: string | null;
  result: IntakeOutboxResult | null;
  createdAt: number;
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
  }
}

export const counterDb = new CounterDb();

export const ME_KEY = "auth-me";
export const PENDING_LOCK_KEY = "pending-lock";
export const TERMINAL_NAME_KEY = "terminal-name";

export async function readMe(): Promise<AuthMeDto | null> {
  const row = await counterDb.kv.get(ME_KEY);
  const parsed = authMeSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : null;
}
