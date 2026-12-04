import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { sales } from "@baiki/db/schema";
import type { SaleDetail } from "@baiki/shared";
import { cleanupStockTestData, createTestItem, stockQty } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, type Jar, json, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, resetLimiters, signIn } from "../../test/helpers";
import { cleanupRepairs, counterJar } from "../repair/repair-test-utils";
import {
  cash, checkoutCall, cleanupSales, errOf, makeReadyTicket, retail, serializedItem, service, stockedItem, ticketLine, unitRow,
} from "./sales-test-utils";

let counter: Jar;
let owner: Jar;
let hq: string;

beforeAll(async () => {
  await resetLimiters();
  counter = await counterJar();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
});
afterAll(async () => {
  await cleanupSales();
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

const statuses = (rs: Response[]) => rs.map((r) => r.status).sort();

describe("checkout concurrency", () => {
  test("same clientMutationId in parallel: one 201, the rest 200, a single sale and deduction", async () => {
    const r = await stockedItem(owner, 5);
    const clientMutationId = `cm-${Date.now()}-par`;
    const rs = await Promise.all([1, 2, 3].map(() => checkoutCall(counter, cash([retail(r.id)], { clientMutationId }))));
    expect(statuses(rs)).toEqual([200, 200, 201]);
    const ids = new Set((await Promise.all(rs.map((x) => json<SaleDetail>(x)))).map((s) => s.id));
    expect(ids.size).toBe(1);
    expect(await db.select().from(sales).where(eq(sales.clientMutationId, clientMutationId))).toHaveLength(1);
    expect(await stockQty(hq, r.id)).toBe(4);
  });

  test("same IMEI sold twice in parallel: one 201, one 409 UNIT_NOT_AVAILABLE", async () => {
    const { item, units } = await serializedItem(owner, 1);
    const id = units[0]?.id;
    const rs = await Promise.all([checkoutCall(counter, cash([retail(item.id, 1, id)])), checkoutCall(counter, cash([retail(item.id, 1, id)]))]);
    expect(statuses(rs)).toEqual([201, 409]);
    const loser = rs.find((x) => x.status === 409);
    expect((await errOf(loser as Response)).code).toBe("UNIT_NOT_AVAILABLE");
    expect((await unitRow(id as string)).status).toBe("SOLD");
    expect(await stockQty(hq, item.id)).toBe(0);
  });

  test("one unit of stock, two carts: exactly one wins and stock never goes negative", async () => {
    const r = await stockedItem(owner, 1);
    const rs = await Promise.all([checkoutCall(counter, cash([retail(r.id)])), checkoutCall(counter, cash([retail(r.id)]))]);
    expect(statuses(rs)).toEqual([201, 409]);
    const loser = rs.find((x) => x.status === 409);
    expect((await errOf(loser as Response)).code).toBe("INSUFFICIENT_STOCK");
    expect(await stockQty(hq, r.id)).toBe(0);
  });

  test("parallel checkouts get distinct sequential receipt numbers", async () => {
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const rs = await Promise.all(Array.from({ length: 6 }, () => checkoutCall(counter, cash([service(svc.id)]))));
    expect(statuses(rs)).toEqual([201, 201, 201, 201, 201, 201]);
    const nums = (await Promise.all(rs.map((x) => json<SaleDetail>(x)))).map((s) => Number(s.receiptNumber.slice(-4))).sort((a, b) => a - b);
    expect(new Set(nums).size).toBe(6);
    expect(nums[5]).toBe((nums[0] ?? 0) + 5);
  });

  test("same repair ticket in two parallel checkouts: one 201, one 409 TICKET_NOT_READY", async () => {
    const t = await makeReadyTicket(counter);
    const rs = await Promise.all([checkoutCall(counter, cash([ticketLine(t.id)])), checkoutCall(counter, cash([ticketLine(t.id)]))]);
    expect(statuses(rs)).toEqual([201, 409]);
    const loser = rs.find((x) => x.status === 409);
    expect((await errOf(loser as Response)).code).toBe("TICKET_NOT_READY");
  });
});
