import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, customers, repairStatusLogs, saleItems, sales, serializedUnits, shopSettings } from "@baiki/db/schema";
import { REWORK_NOT_ELIGIBLE, type CustomerLookupResult, type PublicRepair, type RepairDetail, type RepairsPage } from "@baiki/shared";
import { json, outletIdByCode, req, userIdByEmail, type Jar } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar, forceStatus, makeTicket, RUN } from "./repair-test-utils";
import { lookupCustomer } from "./service";

const DAY_MS = 86_400_000;
const phone = `0193${RUN}`;
const normPhone = `60193${RUN}`;
const otherPhone = `0192${RUN}`;
const customer = { name: "Lookup Cust", phone };
const repairImei = `35${RUN}11111`.slice(0, 15);
const boughtImei = `35${RUN}22222`.slice(0, 15);
const saleIds: string[] = [];
let counter: Jar;
let warrantyDays = 30;

const lookup = async (p = phone) => json<CustomerLookupResult>(await counterCall(counter, "GET", `/customers/lookup?phone=${p}`));

/** Marks a ticket COMPLETED at `completedAt` (the status log the warranty window starts from). */
async function complete(id: string, completedAt: Date): Promise<void> {
  await forceStatus(id, "COMPLETED");
  await db.insert(repairStatusLogs).values({ ticketId: id, fromStatus: "READY", toStatus: "COMPLETED", createdAt: completedAt });
}

/** A COMPLETED serialized sale of a used iPhone to `customerId`. */
async function sellPhone(customerId: string, imei: string, at: Date): Promise<void> {
  const outletId = await outletIdByCode("KT-HQ");
  const cashierId = await userIdByEmail("owner@afixgadget.my");
  const [item] = await db.select({ id: catalogItems.id }).from(catalogItems).where(eq(catalogItems.sku, "RET-USED-IP13"));
  if (!item) throw new Error("RET-USED-IP13 missing (run db:seed)");
  const [sale] = await db
    .insert(sales)
    .values({
      receiptNumber: `S-TEST-${RUN}-${saleIds.length}`,
      outletId,
      customerId,
      subtotalSen: 200000,
      totalAmountSen: 200000,
      paymentMethod: "CASH",
      amountTenderedSen: 200000,
      cashierId,
      createdAt: at,
    })
    .returning({ id: sales.id });
  if (!sale) throw new Error("sale insert failed");
  saleIds.push(sale.id);
  const [unit] = await db
    .insert(serializedUnits)
    .values({ itemId: item.id, outletId, imeiOrSerial: imei, status: "SOLD" })
    .returning({ id: serializedUnits.id });
  await db.insert(saleItems).values({
    saleId: sale.id,
    lineType: "RETAIL",
    itemId: item.id,
    serializedUnitId: unit?.id,
    description: "Used iPhone 13",
    quantity: 1,
    unitPriceSen: 200000,
    lineTotalSen: 200000,
  });
}

const errorCode = async (res: Response) => (await json<{ error: { code: string } }>(res)).error.code;

const setWarrantyDays = (days: number) => db.update(shopSettings).set({ repairWarrantyDays: days });

beforeAll(async () => {
  counter = await counterJar();
  const [s] = await db.select({ days: shopSettings.repairWarrantyDays }).from(shopSettings).limit(1);
  warrantyDays = s?.days ?? 30;
  await setWarrantyDays(30);
});

afterAll(async () => {
  await setWarrantyDays(warrantyDays);
  if (saleIds.length > 0) {
    const units = await db.select({ id: saleItems.serializedUnitId }).from(saleItems).where(inArray(saleItems.saleId, saleIds));
    await db.delete(saleItems).where(inArray(saleItems.saleId, saleIds));
    const unitIds = units.flatMap((u) => (u.id ? [u.id] : []));
    if (unitIds.length > 0) await db.delete(serializedUnits).where(inArray(serializedUnits.id, unitIds));
    await db.delete(sales).where(inArray(sales.id, saleIds));
  }
  await cleanupRepairs();
  await db.delete(customers).where(inArray(customers.phone, [normPhone, `60192${RUN}`]));
});

describe("customer lookup", () => {
  test("unknown phone returns the empty shape", async () => {
    expect(await lookup("0191111111")).toEqual({
      customer: null,
      devices: [],
      openTickets: [],
      history: [],
      stats: { visits: 0, totalSpentSen: 0 },
    });
  });

  test("repair-only device, then a purchase of another IMEI, then IMEI dedupe across both", async () => {
    const repaired = await makeTicket(counter, { customer, imeiOrSerial: repairImei, deviceLabel: "Oppo Reno" });
    let result = await lookup();
    expect(result.customer?.phone).toBe(normPhone);
    expect(result.devices).toHaveLength(1);
    expect(result.devices[0]).toMatchObject({ key: repairImei, source: "REPAIR", purchasedAt: null, rework: null });
    expect(result.devices[0]?.lastTicket?.id).toBe(repaired.id);

    const customerId = result.customer?.id ?? "";
    await sellPhone(customerId, boughtImei, new Date(Date.now() - 5 * DAY_MS));
    result = await lookup();
    const bought = result.devices.find((d) => d.key === boughtImei);
    expect(bought).toMatchObject({ source: "PURCHASE", lastTicket: null, imeiOrSerial: boughtImei });
    expect(bought?.modelId).not.toBeNull();
    expect(bought?.categoryId).not.toBeNull();
    expect(bought?.purchasedAt).not.toBeNull();

    const onBought = await makeTicket(counter, { customer, imeiOrSerial: boughtImei, deviceLabel: "Apple iPhone 13" });
    result = await lookup();
    const merged = result.devices.filter((d) => d.key === boughtImei);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ source: "PURCHASE", deviceLabel: "Apple iPhone 13" });
    expect(merged[0]?.lastTicket?.id).toBe(onBought.id);
    expect(result.devices[0]?.key).toBe(boughtImei); // newest first
  });

  test("splits open (incl. READY) from history; stats count visits and spend", async () => {
    const ready = await makeTicket(counter, { customer, deviceLabel: "Ready phone" });
    await forceStatus(ready.id, "READY");
    const cancelled = await makeTicket(counter, { customer, deviceLabel: "Cancelled phone" });
    await forceStatus(cancelled.id, "CANCELLED");
    const done = await makeTicket(counter, { customer, deviceLabel: "Done phone", depositPaidSen: 3000 });
    await complete(done.id, new Date());

    const result = await lookup();
    const openIds = result.openTickets.map((t) => t.id);
    const historyIds = result.history.map((t) => t.id);
    expect(openIds).toContain(ready.id);
    expect(historyIds).toEqual(expect.arrayContaining([cancelled.id, done.id]));
    expect(openIds.some((id) => historyIds.includes(id))).toBe(false);
    expect(result.openTickets.every((t) => !["COMPLETED", "CANCELLED"].includes(t.status))).toBe(true);
    expect(result.history.find((t) => t.id === done.id)?.completedAt).not.toBeNull();
    expect(result.history.find((t) => t.id === cancelled.id)?.completedAt).toBeNull();
    // 5 tickets + 1 standalone sale; spend = the sale + the deposit of the completed ticket.
    expect(result.stats).toEqual({ visits: 6, totalSpentSen: 200000 + 3000 });
  });

  test("never leaks cost price, passcodes or tech tokens", async () => {
    await makeTicket(counter, { customer, deviceLabel: "Secret phone", passcode: "9876" });
    const text = await (await counterCall(counter, "GET", `/customers/lookup?phone=${phone}`)).text();
    for (const banned of ["costPriceSen", "passcode", "techToken", "trackingToken", "9876"]) expect(text).not.toContain(banned);
  });
});

describe("warranty rework", () => {
  let source: RepairDetail;
  const completedAt = new Date(Date.now() - 40 * DAY_MS);
  const atDay = (days: number, extraMs = 0) => new Date(completedAt.getTime() + days * DAY_MS + extraMs);

  beforeAll(async () => {
    source = await makeTicket(counter, { customer, deviceLabel: "Warranty phone", imeiOrSerial: `35${RUN}33333`.slice(0, 15) });
    await complete(source.id, completedAt);
  });

  const rework = (signedAt: Date, over: Record<string, unknown> = {}) =>
    counterCall(counter, "POST", "/repairs", {
      customer,
      deviceLabel: "Warranty phone",
      reportedIssue: "Same fault again",
      signedAt: signedAt.toISOString(),
      reworkOfTicketId: source.id,
      ...over,
    });

  test("lookup offers rework up to day N and not on day N+1", async () => {
    const offer = async (now: Date) =>
      (await lookupCustomer(normPhone, now)).devices.find((d) => d.lastTicket?.id === source.id)?.rework ?? null;
    const inside = await offer(atDay(30));
    expect(inside).toMatchObject({ ticketId: source.id, ticketNumber: source.ticketNumber });
    expect(inside?.expiresAt).toBe(atDay(30).toISOString());
    expect(await offer(atDay(31))).toBeNull();
    await setWarrantyDays(0);
    try {
      expect(await offer(atDay(1))).toBeNull();
    } finally {
      await setWarrantyDays(30);
    }
  });

  test("create checks the window against signedAt", async () => {
    const late = await rework(atDay(30, 1));
    expect(late.status).toBe(409);
    expect(await errorCode(late)).toBe(REWORK_NOT_ELIGIBLE);
    await setWarrantyDays(0);
    try {
      expect((await rework(atDay(1))).status).toBe(409);
    } finally {
      await setWarrantyDays(30);
    }
    const ok = await makeTicket(counter, { customer, deviceLabel: "Warranty phone", signedAt: atDay(30).toISOString(), reworkOfTicketId: source.id });
    expect(ok.reworkOf).toEqual({ id: source.id, ticketNumber: source.ticketNumber });
    const detail = await json<RepairDetail>(await counterCall(counter, "GET", `/repairs/${ok.id}`));
    expect(detail.reworkOf?.ticketNumber).toBe(source.ticketNumber);
    const list = await json<RepairsPage>(await counterCall(counter, "GET", `/repairs?search=${ok.ticketNumber}`));
    expect(list.items.find((i) => i.id === ok.id)?.reworkOf?.id).toBe(source.id);
    const tracked = await json<PublicRepair>(await req("GET", `/api/public/repairs/${ok.trackingToken}`));
    expect(tracked.reworkOfTicketNumber).toBe(source.ticketNumber);
  });

  test("rejects another customer's ticket or one that is not COMPLETED", async () => {
    const mismatch = await rework(atDay(1), { customer: { name: "Someone else", phone: otherPhone } });
    expect(mismatch.status).toBe(409);
    expect(await errorCode(mismatch)).toBe(REWORK_NOT_ELIGIBLE);
    const open = await makeTicket(counter, { customer, deviceLabel: "Open phone" });
    const notDone = await rework(new Date(), { reworkOfTicketId: open.id });
    expect(notDone.status).toBe(409);
  });

  test("a replay of an accepted rework stays idempotent", async () => {
    const clientMutationId = `cm-rework-${RUN}`;
    const first = await makeTicket(counter, { customer, deviceLabel: "Warranty phone", signedAt: atDay(2).toISOString(), reworkOfTicketId: source.id, clientMutationId });
    const replay = await rework(atDay(2), { clientMutationId });
    expect(replay.status).toBe(200);
    expect((await json<RepairDetail>(replay)).id).toBe(first.id);
  });
});
