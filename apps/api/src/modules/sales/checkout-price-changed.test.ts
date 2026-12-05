import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { count, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { catalogItems, sales } from "@baiki/db/schema";
import { cleanup as cleanupStaff, type Jar, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, resetLimiters, signIn } from "../../test/helpers";
import { cleanupStockTestData, stockQty } from "../inventory/stock-test-utils";
import { cleanupRepairs, counterJar } from "../repair/repair-test-utils";
import { cash, checkoutCall, cleanupSales, errOf, mustCheckout, retail, stockedItem } from "./sales-test-utils";

let counter: Jar;
let owner: Jar;
let hq: string;

beforeAll(async () => {
  await resetLimiters();
  counter = await counterJar();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
});
afterEach(resetLimiters);
afterAll(async () => {
  await cleanupSales();
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

const cmid = () => `price-${crypto.randomUUID()}`;
const salesWith = async (clientMutationId: string) =>
  (await db.select({ n: count() }).from(sales).where(eq(sales.clientMutationId, clientMutationId)))[0]?.n ?? 0;

describe("expectedTotalSen / PRICE_CHANGED", () => {
  test("matching expected total succeeds with 201", async () => {
    const item = await stockedItem(owner, 3); // sells at 1000
    const sale = await mustCheckout(counter, cash([retail(item.id, 2)], { amountTenderedSen: 2000, expectedTotalSen: 2000 }));
    expect(sale.totalAmountSen).toBe(2000);
  });

  test("mismatch (price rose) is 409 PRICE_CHANGED with the new total; no sale row; stock unchanged", async () => {
    const item = await stockedItem(owner, 3);
    await db.update(catalogItems).set({ sellingPriceSen: 1500 }).where(eq(catalogItems.id, item.id));
    const id = cmid();
    // Tendered equals the stale total, so without the early check this would be TENDER_INSUFFICIENT.
    const res = await checkoutCall(
      counter,
      { ...cash([retail(item.id, 2)], { amountTenderedSen: 2000, expectedTotalSen: 2000 }), clientMutationId: id },
    );
    expect(res.status).toBe(409);
    const e = (await errOf(res)) as { code: string; totalSen?: number };
    expect(e.code).toBe("PRICE_CHANGED");
    expect(e.totalSen).toBe(3000);
    expect(await salesWith(id)).toBe(0);
    expect(await stockQty(hq, item.id)).toBe(3);
  });

  test("replay of a successful sale ignores a stale expectedTotalSen", async () => {
    const item = await stockedItem(owner, 3);
    const id = cmid();
    const body = { ...cash([retail(item.id)], { amountTenderedSen: 1000, expectedTotalSen: 1000 }), clientMutationId: id };
    expect((await checkoutCall(counter, body)).status).toBe(201);
    await db.update(catalogItems).set({ sellingPriceSen: 2500 }).where(eq(catalogItems.id, item.id));
    const again = await checkoutCall(counter, body);
    expect(again.status).toBe(200);
    expect(await stockQty(hq, item.id)).toBe(2);
  });

  test("omitting expectedTotalSen keeps the old behaviour", async () => {
    const item = await stockedItem(owner, 1);
    const sale = await mustCheckout(counter, cash([retail(item.id)]));
    expect(sale.totalAmountSen).toBe(1000);
  });
});
