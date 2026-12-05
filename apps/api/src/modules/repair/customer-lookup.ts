import { and, desc, eq, notExists, sql } from "drizzle-orm";
import { db } from "@baiki/db";
import {
  brands,
  catalogItems,
  models,
  outlets,
  repairTickets,
  saleItems,
  sales,
  serializedUnits,
} from "@baiki/db/schema";
import {
  OPEN_REPAIR_STATUSES,
  type CustomerStats,
  type CustomerTicketSummary,
  type KnownDevice,
  type RepairStatus,
} from "@baiki/shared";
import { completedAtSql, isInsideWarranty, reworkExpiresAt } from "./rework";

const MAX_DEVICES = 8;
const MAX_HISTORY = 5;
/** Plenty for one customer; keeps a pathological account from loading every ticket. */
const MAX_TICKETS = 200;

/** A ticket with the device fields needed to derive known devices. Never selects money, passcode or tokens. */
export interface CustomerTicketRow {
  summary: CustomerTicketSummary;
  categoryId: string | null;
  brandId: string | null;
  modelId: string | null;
  imeiOrSerial: string | null;
  /** Only while the ticket is still COMPLETED. */
  completedAt: Date | null;
  createdAt: Date;
}

export interface CustomerPurchaseRow {
  categoryId: string | null;
  brandId: string | null;
  modelId: string | null;
  deviceLabel: string;
  imeiOrSerial: string;
  purchasedAt: Date;
}

const LIVE_STATUSES: readonly RepairStatus[] = [...OPEN_REPAIR_STATUSES, "READY"];

/** Newest first. */
export async function ticketRowsFor(customerId: string): Promise<CustomerTicketRow[]> {
  const rows = await db
    .select({
      id: repairTickets.id,
      ticketNumber: repairTickets.ticketNumber,
      outletId: repairTickets.outletId,
      outletName: outlets.name,
      deviceLabel: repairTickets.deviceLabel,
      status: repairTickets.status,
      createdAt: repairTickets.createdAt,
      completedAt: completedAtSql,
      categoryId: brands.categoryId,
      brandId: repairTickets.brandId,
      modelId: repairTickets.modelId,
      imeiOrSerial: repairTickets.imeiOrSerial,
    })
    .from(repairTickets)
    .innerJoin(outlets, eq(outlets.id, repairTickets.outletId))
    .leftJoin(brands, eq(brands.id, repairTickets.brandId))
    .where(eq(repairTickets.customerId, customerId))
    .orderBy(desc(repairTickets.createdAt), desc(repairTickets.id))
    .limit(MAX_TICKETS);
  return rows.map((r) => {
    const completedAt = r.status === "COMPLETED" ? r.completedAt : null;
    return {
      summary: {
        id: r.id,
        ticketNumber: r.ticketNumber,
        outletId: r.outletId,
        outletName: r.outletName,
        deviceLabel: r.deviceLabel,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        completedAt: completedAt?.toISOString() ?? null,
      },
      categoryId: r.categoryId,
      brandId: r.brandId,
      modelId: r.modelId,
      imeiOrSerial: r.imeiOrSerial,
      completedAt,
      createdAt: r.createdAt,
    };
  });
}

/** Serialized units sold to the customer on sales that were not voided, newest first. */
export async function purchaseRowsFor(customerId: string): Promise<CustomerPurchaseRow[]> {
  const rows = await db
    .select({
      itemName: catalogItems.name,
      categoryId: sql<string | null>`coalesce(${catalogItems.categoryId}, ${brands.categoryId})`,
      brandId: sql<string | null>`coalesce(${catalogItems.brandId}, ${models.brandId})`,
      brandName: brands.name,
      modelId: catalogItems.modelId,
      modelName: models.name,
      imeiOrSerial: serializedUnits.imeiOrSerial,
      purchasedAt: sales.createdAt,
    })
    .from(sales)
    .innerJoin(saleItems, eq(saleItems.saleId, sales.id))
    .innerJoin(serializedUnits, eq(serializedUnits.id, saleItems.serializedUnitId))
    .innerJoin(catalogItems, eq(catalogItems.id, serializedUnits.itemId))
    .leftJoin(models, eq(models.id, catalogItems.modelId))
    .leftJoin(brands, eq(brands.id, sql`coalesce(${catalogItems.brandId}, ${models.brandId})`))
    .where(and(eq(sales.customerId, customerId), eq(sales.status, "COMPLETED")))
    .orderBy(desc(sales.createdAt));
  return rows.map((r) => ({
    categoryId: r.categoryId,
    brandId: r.brandId,
    modelId: r.modelId,
    deviceLabel: r.brandName && r.modelName ? `${r.brandName} ${r.modelName}` : r.itemName,
    imeiOrSerial: r.imeiOrSerial,
    purchasedAt: r.purchasedAt,
  }));
}

export function deviceKey(d: { imeiOrSerial: string | null; modelId: string | null; deviceLabel: string }): string {
  if (d.imeiOrSerial) return d.imeiOrSerial;
  if (d.modelId) return `model:${d.modelId}`;
  return `label:${d.deviceLabel}`;
}

const later = (a: string, b: string): string => (a > b ? a : b);

/** Latest COMPLETED ticket of the device, as a rework offer when `now` is inside its window. */
function reworkFor(tickets: CustomerTicketRow[], warrantyDays: number, now: Date): KnownDevice["rework"] {
  const completed = tickets
    .filter((t) => t.completedAt !== null)
    .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))[0];
  if (!completed?.completedAt || !isInsideWarranty(completed.completedAt, warrantyDays, now)) return null;
  return {
    ticketId: completed.summary.id,
    ticketNumber: completed.summary.ticketNumber,
    completedAt: completed.completedAt.toISOString(),
    expiresAt: reworkExpiresAt(completed.completedAt, warrantyDays).toISOString(),
  };
}

function deviceFromTickets(key: string, tickets: CustomerTicketRow[], warrantyDays: number, now: Date): KnownDevice {
  const [latest] = tickets;
  if (!latest) throw new Error("device without tickets");
  return {
    key,
    source: "REPAIR",
    categoryId: latest.categoryId,
    brandId: latest.brandId,
    modelId: latest.modelId,
    deviceLabel: latest.summary.deviceLabel,
    imeiOrSerial: latest.imeiOrSerial,
    lastSeenAt: latest.summary.createdAt,
    purchasedAt: null,
    lastTicket: latest.summary,
    rework: reworkFor(tickets, warrantyDays, now),
  };
}

function withPurchase(device: KnownDevice | undefined, p: CustomerPurchaseRow): KnownDevice {
  const purchasedAt = p.purchasedAt.toISOString();
  return {
    key: p.imeiOrSerial,
    source: "PURCHASE",
    categoryId: p.categoryId ?? device?.categoryId ?? null,
    brandId: p.brandId ?? device?.brandId ?? null,
    modelId: p.modelId ?? device?.modelId ?? null,
    deviceLabel: device?.deviceLabel ?? p.deviceLabel,
    imeiOrSerial: p.imeiOrSerial,
    lastSeenAt: device ? later(device.lastSeenAt, purchasedAt) : purchasedAt,
    purchasedAt: device?.purchasedAt ? later(device.purchasedAt, purchasedAt) : purchasedAt,
    lastTicket: device?.lastTicket ?? null,
    rework: device?.rework ?? null,
  };
}

/** Devices from tickets and purchases, deduped by `deviceKey` (PURCHASE wins on a shared IMEI), newest first. */
export function knownDevicesFor(
  tickets: CustomerTicketRow[],
  purchases: CustomerPurchaseRow[],
  warrantyDays: number,
  now: Date,
): KnownDevice[] {
  const ticketsByKey = new Map<string, CustomerTicketRow[]>();
  for (const t of tickets) {
    const key = deviceKey({ imeiOrSerial: t.imeiOrSerial, modelId: t.modelId, deviceLabel: t.summary.deviceLabel });
    ticketsByKey.set(key, [...(ticketsByKey.get(key) ?? []), t]);
  }
  const devices = new Map<string, KnownDevice>();
  for (const [key, group] of ticketsByKey) devices.set(key, deviceFromTickets(key, group, warrantyDays, now));
  for (const p of purchases) devices.set(p.imeiOrSerial, withPurchase(devices.get(p.imeiOrSerial), p));
  return [...devices.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt)).slice(0, MAX_DEVICES);
}

/** Open (still being worked on, or READY for pickup) versus the latest closed tickets. */
export function ticketSummariesFor(tickets: CustomerTicketRow[]): {
  openTickets: CustomerTicketSummary[];
  history: CustomerTicketSummary[];
} {
  const summaries = tickets.map((t) => t.summary);
  return {
    openTickets: summaries.filter((s) => LIVE_STATUSES.includes(s.status)),
    history: summaries.filter((s) => !LIVE_STATUSES.includes(s.status)).slice(0, MAX_HISTORY),
  };
}

/**
 * Visits: every ticket plus completed sales that did not settle a ticket (a pickup is the ticket's visit).
 * Spent: completed sales plus the deposits on COMPLETED tickets, whose pickup sale only charged the balance.
 */
export async function customerStats(customerId: string): Promise<CustomerStats> {
  const settlesTicket = db
    .select({ one: sql`1` })
    .from(repairTickets)
    .where(eq(repairTickets.saleId, sales.id));
  const [saleRow] = await db
    .select({
      spent: sql<string>`coalesce(sum(${sales.totalAmountSen}), 0)`,
      standalone: sql<number>`count(*) filter (where ${notExists(settlesTicket)})`.mapWith(Number),
    })
    .from(sales)
    .where(and(eq(sales.customerId, customerId), eq(sales.status, "COMPLETED")));
  const [ticketRow] = await db
    .select({
      tickets: sql<number>`count(*)`.mapWith(Number),
      deposits: sql<string>`coalesce(sum(${repairTickets.depositPaidSen}) filter (where ${repairTickets.status} = 'COMPLETED'), 0)`,
    })
    .from(repairTickets)
    .where(eq(repairTickets.customerId, customerId));
  return {
    visits: (ticketRow?.tickets ?? 0) + (saleRow?.standalone ?? 0),
    totalSpentSen: Number(saleRow?.spent ?? 0) + Number(ticketRow?.deposits ?? 0),
  };
}
