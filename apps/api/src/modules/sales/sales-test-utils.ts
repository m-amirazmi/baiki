import { expect } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import { repairStatusLogs, repairTickets, saleItems, sales, serializedUnits, stockMovements } from "@baiki/db/schema";
import type { InventoryItemDto, ItemType, RepairDetail, SaleDetail } from "@baiki/shared";
import { ADMIN_ORIGIN, type Jar, json, outletIdByCode, req } from "../../test/helpers";
import { adminStockIn, counterCall, makeTicket } from "../repair/repair-test-utils";
import { createTestItem } from "../inventory/stock-test-utils";

const createdSales: string[] = [];
let imeiSeq = 0;

export const checkoutCall = async (jar: Jar, body: unknown): Promise<Response> => {
  const res = await counterCall(jar, "POST", "/sales", body);
  if (res.status === 200 || res.status === 201) {
    const b = (await res.clone().json()) as { id: string };
    if (!createdSales.includes(b.id)) createdSales.push(b.id);
  }
  return res;
};

export const voidCall = (jar: Jar, id: string, body: unknown) => counterCall(jar, "POST", `/sales/${id}/void`, body);

export const retail = (itemId: string, quantity = 1, serializedUnitId?: string) => ({
  lineType: "RETAIL" as const,
  itemId,
  quantity,
  ...(serializedUnitId ? { serializedUnitId } : {}),
});
export const service = (itemId: string, quantity = 1) => ({ lineType: "SERVICE" as const, itemId, quantity });
export const ticketLine = (repairTicketId: string) => ({ lineType: "REPAIR_TICKET" as const, repairTicketId });
export const cash = (lines: unknown[], over: Record<string, unknown> = {}) => ({
  lines,
  paymentMethod: "CASH",
  amountTenderedSen: 1_000_000,
  ...over,
});

export const errOf = async (res: Response) =>
  (await json<{ error: { code: string; available?: number; conflicts?: string[] } }>(res)).error;

/** Checkout that must succeed with 201. */
export async function mustCheckout(jar: Jar, body: unknown): Promise<SaleDetail> {
  const res = await checkoutCall(jar, body);
  expect(res.status).toBe(201);
  return json<SaleDetail>(res);
}

export async function stockedItem(
  admin: Jar,
  qty: number,
  over: { itemType?: ItemType; outlet?: string } = {},
): Promise<InventoryItemDto> {
  const item = await createTestItem(admin, { itemType: over.itemType });
  if (qty > 0) await adminStockIn(admin, await outletIdByCode(over.outlet ?? "KT-HQ"), item.id, qty);
  return item;
}

export interface SerialItem {
  item: InventoryItemDto;
  units: { id: string; imeiOrSerial: string }[];
}

export async function serializedItem(admin: Jar, count: number, outlet = "KT-HQ"): Promise<SerialItem> {
  const item = await createTestItem(admin, { isSerialized: true });
  const imeis = Array.from({ length: count }, () => `SL${Date.now()}${++imeiSeq}`.slice(0, 28));
  const res = await req("POST", "/api/inventory/stock-in", {
    jar: admin,
    origin: ADMIN_ORIGIN,
    body: { outletId: await outletIdByCode(outlet), itemId: item.id, quantity: count, imeis },
  });
  expect(res.status).toBe(201);
  const body = await json<{ serializedUnits: { id: string; imeiOrSerial: string }[] }>(res);
  return { item, units: body.serializedUnits };
}

/** READY ticket owing `final - deposit` (defaults 20000 - 5000). */
export async function makeReadyTicket(counter: Jar, final = 20000, deposit = 5000): Promise<RepairDetail> {
  const t = await makeTicket(counter, { depositPaidSen: deposit });
  await db.update(repairTickets).set({ status: "READY", finalTotalSen: final }).where(eq(repairTickets.id, t.id));
  return t;
}

export const ticketRow = async (id: string) => {
  const [t] = await db.select().from(repairTickets).where(eq(repairTickets.id, id));
  if (!t) throw new Error("ticket missing");
  return t;
};

export const unitRow = async (id: string) => {
  const [u] = await db.select().from(serializedUnits).where(eq(serializedUnits.id, id));
  if (!u) throw new Error("unit missing");
  return u;
};

export const saleMovements = (saleId: string) =>
  db.select().from(stockMovements).where(eq(stockMovements.referenceId, saleId)).orderBy(stockMovements.createdAt, stockMovements.id);

export const ticketLogs = (ticketId: string) =>
  db.select().from(repairStatusLogs).where(eq(repairStatusLogs.ticketId, ticketId)).orderBy(repairStatusLogs.createdAt, repairStatusLogs.id);

/** Run before cleanupRepairs / cleanupStockTestData. */
export async function cleanupSales(): Promise<void> {
  if (createdSales.length === 0) return;
  await db.delete(saleItems).where(inArray(saleItems.saleId, createdSales));
  await db.delete(stockMovements).where(inArray(stockMovements.referenceId, createdSales));
  await db.delete(sales).where(inArray(sales.id, createdSales));
  await db.update(repairTickets).set({ saleId: null }).where(inArray(repairTickets.saleId, createdSales));
}
