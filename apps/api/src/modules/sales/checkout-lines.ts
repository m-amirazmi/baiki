import { inArray } from "drizzle-orm";
import type { DbTx } from "@baiki/db";
import { catalogItems, repairTickets, serializedUnits } from "@baiki/db/schema";
import { SEN_MAX, type CheckoutInput } from "@baiki/shared";
import { HttpError } from "../../lib/errors";
import { lockStockRows } from "../inventory/stock-engine";

export interface PricedLine {
  id: string;
  lineType: "RETAIL" | "SERVICE" | "REPAIR_TICKET";
  itemId: string | null;
  repairTicketId: string | null;
  serializedUnitId: string | null;
  description: string;
  quantity: number;
  unitPriceSen: number;
  lineTotalSen: number;
  trackStock: boolean;
}

export interface PricedCart {
  lines: PricedLine[];
  subtotalSen: number;
  /** Customer of the first settled repair ticket, if any. */
  ticketCustomerId: string | null;
}

type Line = CheckoutInput["lines"][number];
type Ticket = typeof repairTickets.$inferSelect;
type Item = typeof catalogItems.$inferSelect;

const tooLarge = () => new HttpError(400, "AMOUNT_TOO_LARGE", "Amount is too large");
const ids = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => x !== undefined))].sort();

/** T1: lock the tickets (id order) and validate they are settleable at this outlet. */
async function lockTickets(tx: DbTx, outletId: string, lines: Line[]): Promise<Map<string, Ticket>> {
  const wanted = ids(lines.map((l) => (l.lineType === "REPAIR_TICKET" ? l.repairTicketId : undefined)));
  const map = new Map<string, Ticket>();
  if (wanted.length === 0) return map;
  const rows = await tx.select().from(repairTickets).where(inArray(repairTickets.id, wanted)).orderBy(repairTickets.id).for("update");
  for (const t of rows) map.set(t.id, t);
  for (const id of wanted) {
    const t = map.get(id);
    if (!t || t.outletId !== outletId) throw new HttpError(404, "REPAIR_NOT_FOUND", "Repair ticket not found");
    if (t.status !== "READY" || t.saleId !== null) {
      throw new HttpError(409, "TICKET_NOT_READY", `Repair ${t.ticketNumber} is not ready for payment`);
    }
    if (t.finalTotalSen - t.depositPaidSen < 0) {
      throw new HttpError(409, "REPAIR_DEPOSIT_EXCEEDS_TOTAL", `Deposit exceeds total for ${t.ticketNumber}`);
    }
  }
  return map;
}

/** T2: lock catalog rows FOR SHARE (id order) and validate each cart line against them. */
async function lockItems(tx: DbTx, lines: Line[]): Promise<Map<string, Item>> {
  const wanted = ids(lines.map((l) => (l.lineType === "REPAIR_TICKET" ? undefined : l.itemId)));
  const map = new Map<string, Item>();
  if (wanted.length === 0) return map;
  const rows = await tx.select().from(catalogItems).where(inArray(catalogItems.id, wanted)).orderBy(catalogItems.id).for("share");
  for (const r of rows) map.set(r.id, r);
  for (const l of lines) {
    if (l.lineType === "REPAIR_TICKET") continue;
    const item = map.get(l.itemId);
    if (!item) throw new HttpError(404, "ITEM_NOT_FOUND", "Catalog item not found");
    if (!item.isActive) throw new HttpError(409, "ITEM_INACTIVE", `${item.name} is inactive`);
    if (item.itemType !== l.lineType) {
      throw new HttpError(400, "ITEM_TYPE_MISMATCH", `${item.name} cannot be sold as a ${l.lineType} line`);
    }
    if (l.lineType !== "RETAIL") continue;
    if (item.isSerialized && !l.serializedUnitId) {
      throw new HttpError(400, "SERIAL_REQUIRED", `${item.name} needs a serialized unit`);
    }
    if (!item.isSerialized && l.serializedUnitId) {
      throw new HttpError(400, "SERIALS_NOT_ALLOWED", `${item.name} is not serialized`);
    }
  }
  return map;
}

/** T3: lock outlet_stock rows and fail fast with the available balance. */
async function checkStock(tx: DbTx, outletId: string, lines: Line[], items: Map<string, Item>): Promise<void> {
  const need = new Map<string, number>();
  const tracked = new Set<string>();
  for (const l of lines) {
    if (l.lineType !== "RETAIL") continue;
    const item = items.get(l.itemId);
    if (!item?.trackStock) continue;
    tracked.add(item.id);
    // Serialized availability is decided per unit (UNIT_NOT_AVAILABLE) in checkUnits.
    if (!item.isSerialized) need.set(item.id, (need.get(item.id) ?? 0) + l.quantity);
  }
  const balances = await lockStockRows(tx, [...tracked].map((itemId) => ({ outletId, itemId })));
  for (const itemId of need.keys()) {
    const available = balances.get(`${outletId}:${itemId}`) ?? 0;
    if ((need.get(itemId) ?? 0) > available) {
      throw new HttpError(409, "INSUFFICIENT_STOCK", "insufficient stock", { available });
    }
  }
}

/** T4: lock serialized units (id order); every unit must be IN_STOCK, at this outlet, for the right item. */
async function checkUnits(tx: DbTx, outletId: string, lines: Line[]): Promise<void> {
  const want = new Map<string, string>();
  for (const l of lines) if (l.lineType === "RETAIL" && l.serializedUnitId) want.set(l.serializedUnitId, l.itemId);
  if (want.size === 0) return;
  const rows = await tx
    .select()
    .from(serializedUnits)
    .where(inArray(serializedUnits.id, [...want.keys()]))
    .orderBy(serializedUnits.id)
    .for("update");
  const byId = new Map(rows.map((u) => [u.id, u]));
  const bad = [...want].filter(([id, itemId]) => {
    const u = byId.get(id);
    return !u || u.itemId !== itemId || u.outletId !== outletId || u.status !== "IN_STOCK";
  });
  if (bad.length > 0) {
    throw new HttpError(409, "UNIT_NOT_AVAILABLE", "Serialized unit is not available", { conflicts: bad.map(([id]) => id) });
  }
}

function priceLine(l: Line, tickets: Map<string, Ticket>, items: Map<string, Item>): PricedLine {
  const id = Bun.randomUUIDv7();
  if (l.lineType === "REPAIR_TICKET") {
    const t = tickets.get(l.repairTicketId);
    if (!t) throw new Error("ticket missing after lock");
    const due = t.finalTotalSen - t.depositPaidSen;
    return {
      id, lineType: l.lineType, itemId: null, repairTicketId: t.id, serializedUnitId: null,
      description: `Repair ${t.ticketNumber} - ${t.deviceLabel}`, quantity: 1, unitPriceSen: due, lineTotalSen: due, trackStock: false,
    };
  }
  const item = items.get(l.itemId);
  if (!item) throw new Error("item missing after lock");
  const lineTotalSen = item.sellingPriceSen * l.quantity;
  if (!Number.isSafeInteger(lineTotalSen) || lineTotalSen > SEN_MAX) throw tooLarge();
  return {
    id, lineType: l.lineType, itemId: item.id, repairTicketId: null,
    serializedUnitId: l.lineType === "RETAIL" ? (l.serializedUnitId ?? null) : null,
    description: item.name, quantity: l.quantity, unitPriceSen: item.sellingPriceSen, lineTotalSen,
    trackStock: l.lineType === "RETAIL" && item.trackStock,
  };
}

/** T1-T5: lock in the global order (tickets, catalog, outlet_stock, units) and price the cart. */
export async function lockAndPrice(tx: DbTx, outletId: string, lines: Line[]): Promise<PricedCart> {
  const tickets = await lockTickets(tx, outletId, lines);
  const items = await lockItems(tx, lines);
  await checkStock(tx, outletId, lines, items);
  await checkUnits(tx, outletId, lines);
  const priced = lines.map((l) => priceLine(l, tickets, items));
  let subtotalSen = 0;
  for (const p of priced) {
    subtotalSen += p.lineTotalSen;
    if (!Number.isSafeInteger(subtotalSen) || subtotalSen > SEN_MAX) throw tooLarge();
  }
  const first = lines.find((l) => l.lineType === "REPAIR_TICKET");
  const ticketCustomerId = first && first.lineType === "REPAIR_TICKET" ? (tickets.get(first.repairTicketId)?.customerId ?? null) : null;
  return { lines: priced, subtotalSen, ticketCustomerId };
}
