import { and, eq } from "drizzle-orm";
import type { RepairStatus } from "@baiki/shared";
import type { DbTx } from "./index";
import {
  customers,
  outletStock,
  repairStatusLogs,
  repairTicketIssues,
  repairTicketItems,
  repairTickets,
  saleItems,
  sales,
  serializedUnits,
  stockMovements,
} from "./schema";

/** Lookups the main seed has already built. */
export interface ReturningCustomerContext {
  ownerId: string;
  outletIdByCode: Map<string, string>;
  brandIdByKey: Map<string, string>;
  modelIdByName: Map<string, string>;
  itemIdBySku: Map<string, string>;
  issueIdBySlug: Map<string, { id: string; name: string }>;
  tncContent: string;
}

const CUSTOMER = { name: "Zarina Yusof", phone: "60137770101", notes: "Prefers WhatsApp. Screen protector fitted on the iPhone." };
const BOUGHT_IMEI = "356938035643825";
const DAY_MS = 86_400_000;
const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);

interface PastTicket {
  number: string;
  pickupReceipt: string;
  outletCode: string;
  brand: string;
  model: string;
  imei: string | null;
  issueSlug: string;
  reportedIssue: string;
  lineDescription: string;
  totalSen: number;
  depositSen: number;
  intakeDaysAgo: number;
  completedDaysAgo: number;
}

/**
 * The iPhone was bought at KT-HQ and repaired there 10 days ago (inside the 30-day rework window); the Galaxy was
 * repaired at Dungun three months ago (outside it). Ticket numbers stay in a past month, like the other demo tickets.
 */
const PAST_TICKETS: PastTicket[] = [
  {
    number: "R-2611-0901",
    pickupReceipt: "S-2611-0902",
    outletCode: "KT-HQ",
    brand: "Apple",
    model: "iPhone 13",
    imei: BOUGHT_IMEI,
    issueSlug: "screen-crack",
    reportedIssue: "Screen cracked, ghost touches at the bottom edge.",
    lineDescription: "OLED screen replacement",
    totalSen: 25000,
    depositSen: 5000,
    intakeDaysAgo: 13,
    completedDaysAgo: 10,
  },
  {
    number: "R-2611-0902",
    pickupReceipt: "S-2611-0903",
    outletCode: "DGN",
    brand: "Samsung",
    model: "Galaxy S23 Ultra",
    imei: null,
    issueSlug: "battery",
    reportedIssue: "Battery swelling, back cover lifting.",
    lineDescription: "Battery replacement",
    totalSen: 18000,
    depositSen: 0,
    intakeDaysAgo: 95,
    completedDaysAgo: 90,
  },
];

const demoToken = (kind: "track" | "tech", ticketNumber: string): string =>
  `demo-${kind}-${ticketNumber.toLowerCase()}`.padEnd(32, "x");

const need = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`Returning-customer seed: ${what} missing`);
  return value;
};

async function insertCashSale(
  tx: DbTx,
  sale: { receipt: string; outletId: string; customerId: string; totalSen: number; at: Date; cashierId: string },
): Promise<string> {
  const [row] = await tx
    .insert(sales)
    .values({
      receiptNumber: sale.receipt,
      outletId: sale.outletId,
      customerId: sale.customerId,
      subtotalSen: sale.totalSen,
      discountAmountSen: 0,
      totalAmountSen: sale.totalSen,
      paymentMethod: "CASH",
      amountTenderedSen: sale.totalSen,
      changeGivenSen: 0,
      status: "COMPLETED",
      cashierId: sale.cashierId,
      createdAt: sale.at,
    })
    .returning({ id: sales.id });
  return need(row, `sale ${sale.receipt}`).id;
}

/** A used iPhone sold 45 days ago: the unit is stocked in and sold so the ledger and on-hand count still agree. */
async function seedPurchase(tx: DbTx, ctx: ReturningCustomerContext, customerId: string): Promise<void> {
  const outletId = need(ctx.outletIdByCode.get("KT-HQ"), "KT-HQ");
  const itemId = need(ctx.itemIdBySku.get("RET-USED-IP13"), "RET-USED-IP13");
  const at = daysAgo(45);
  const [stock] = await tx
    .select({ quantity: outletStock.quantity })
    .from(outletStock)
    .where(and(eq(outletStock.outletId, outletId), eq(outletStock.itemId, itemId)))
    .limit(1);
  const onHand = need(stock, "outlet stock for RET-USED-IP13").quantity;
  const saleId = await insertCashSale(tx, { receipt: "S-2611-0901", outletId, customerId, totalSen: 220000, at, cashierId: ctx.ownerId });
  const [line] = await tx
    .insert(saleItems)
    .values({ saleId, lineType: "RETAIL", itemId, description: "Used iPhone 13 128GB", quantity: 1, unitPriceSen: 220000, lineTotalSen: 220000 })
    .returning({ id: saleItems.id });
  const lineId = need(line, "purchase line").id;
  const [unit] = await tx
    .insert(serializedUnits)
    .values({ itemId, outletId, imeiOrSerial: BOUGHT_IMEI, status: "SOLD", saleItemId: lineId, createdAt: at })
    .returning({ id: serializedUnits.id });
  await tx.update(saleItems).set({ serializedUnitId: need(unit, "serialized unit").id }).where(eq(saleItems.id, lineId));
  const movement = { outletId, itemId, performedById: ctx.ownerId, createdAt: at };
  await tx.insert(stockMovements).values([
    { ...movement, movementType: "STOCK_IN", quantityDelta: 1, balanceAfter: onHand + 1, referenceType: "SEED", reason: "Trade-in (seed)" },
    { ...movement, movementType: "SALE", quantityDelta: -1, balanceAfter: onHand, referenceType: "SALE", referenceId: saleId },
  ]);
}

async function seedPastTicket(tx: DbTx, ctx: ReturningCustomerContext, customerId: string, demo: PastTicket): Promise<void> {
  const outletId = need(ctx.outletIdByCode.get(demo.outletCode), demo.outletCode);
  const intakeAt = daysAgo(demo.intakeDaysAgo);
  const completedAt = daysAgo(demo.completedDaysAgo);
  const issue = need(ctx.issueIdBySlug.get(demo.issueSlug), `issue ${demo.issueSlug}`);
  const saleId = await insertCashSale(tx, {
    receipt: demo.pickupReceipt,
    outletId,
    customerId,
    totalSen: demo.totalSen - demo.depositSen,
    at: completedAt,
    cashierId: ctx.ownerId,
  });
  const [ticket] = await tx
    .insert(repairTickets)
    .values({
      ticketNumber: demo.number,
      outletId,
      customerId,
      brandId: ctx.brandIdByKey.get(`smartphones/${demo.brand}`) ?? null,
      modelId: ctx.modelIdByName.get(`smartphones/${demo.brand}/${demo.model}`) ?? null,
      deviceLabel: `${demo.brand} ${demo.model}`,
      imeiOrSerial: demo.imei,
      reportedIssue: demo.reportedIssue,
      status: "COMPLETED",
      estimatedCostSen: demo.totalSen,
      finalTotalSen: demo.totalSen,
      depositPaidSen: demo.depositSen,
      trackingToken: demoToken("track", demo.number),
      techToken: demoToken("tech", demo.number),
      intakeById: ctx.ownerId,
      signedAt: intakeAt,
      tncSnapshot: ctx.tncContent,
      saleId,
      createdAt: intakeAt,
      updatedAt: completedAt,
    })
    .returning({ id: repairTickets.id });
  const ticketId = need(ticket, `ticket ${demo.number}`).id;
  const steps: [RepairStatus | null, RepairStatus, Date][] = [
    [null, "INTAKE", intakeAt],
    ["INTAKE", "READY", new Date(completedAt.getTime() - DAY_MS)],
    ["READY", "COMPLETED", completedAt],
  ];
  await tx.insert(repairStatusLogs).values(
    steps.map(([fromStatus, toStatus, createdAt]) => ({ ticketId, fromStatus, toStatus, note: "Seed", changedById: ctx.ownerId, createdAt })),
  );
  await tx.insert(repairTicketIssues).values({ ticketId, issueId: issue.id, slug: demo.issueSlug, name: issue.name });
  const serviceItemId = need(ctx.itemIdBySku.get("SRV-DIAG-STD"), "SRV-DIAG-STD");
  await tx.insert(repairTicketItems).values({
    ticketId,
    itemId: serviceItemId,
    description: demo.lineDescription,
    itemType: "SERVICE",
    quantity: 1,
    unitPriceSen: demo.totalSen,
    lineTotalSen: demo.totalSen,
    addedById: ctx.ownerId,
  });
  await tx.insert(saleItems).values({
    saleId,
    lineType: "REPAIR_TICKET",
    repairTicketId: ticketId,
    description: `${demo.number} ${demo.brand} ${demo.model}`,
    quantity: 1,
    unitPriceSen: demo.totalSen - demo.depositSen,
    lineTotalSen: demo.totalSen - demo.depositSen,
  });
}

/**
 * A returning customer for the customer-first intake: a purchased phone, a repair of it inside the warranty window
 * and an older repair at another branch. Skipped when already seeded.
 */
export async function seedReturningCustomer(tx: DbTx, ctx: ReturningCustomerContext): Promise<void> {
  const [existing] = await tx.select({ id: sales.id }).from(sales).where(eq(sales.receiptNumber, "S-2611-0901")).limit(1);
  if (existing) return;
  const [customer] = await tx
    .insert(customers)
    .values(CUSTOMER)
    .onConflictDoUpdate({ target: customers.phone, set: { name: CUSTOMER.name, notes: CUSTOMER.notes } })
    .returning({ id: customers.id });
  const customerId = need(customer, "customer").id;
  await seedPurchase(tx, ctx, customerId);
  for (const demo of PAST_TICKETS) await seedPastTicket(tx, ctx, customerId, demo);
}
