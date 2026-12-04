import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { db } from "@baiki/db";
import { outletStock, stockMovements } from "@baiki/db/schema";
import type { SaleDetail } from "@baiki/shared";
import { cleanupStockTestData, stockQty } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, type Jar, json, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, resetLimiters, signIn } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar } from "../repair/repair-test-utils";
import {
  cash, checkoutCall, cleanupSales, errOf, makeReadyTicket, mustCheckout, retail, saleMovements, serializedItem,
  stockedItem, ticketLine, ticketLogs, ticketRow, unitRow, voidCall,
} from "./sales-test-utils";

let counter: Jar;
let owner: Jar;
let hq: string;
const REASON = "Customer changed mind";
const ok = { reason: REASON, managerPin: "2222" };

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

describe("void", () => {
  test("restocks stock, serialized unit and repair ticket; records approver and ledger", async () => {
    const r = await stockedItem(owner, 5);
    const { item, units } = await serializedItem(owner, 1);
    const t = await makeReadyTicket(counter);
    const unitId = units[0]?.id as string;
    const sale = await mustCheckout(counter, cash([ticketLine(t.id), retail(r.id, 2), retail(item.id, 1, unitId)]));
    expect(await stockQty(hq, r.id)).toBe(3);

    const res = await voidCall(counter, sale.id, ok);
    expect(res.status).toBe(200);
    const voided = await json<SaleDetail>(res);
    expect(voided).toMatchObject({ status: "VOIDED", voidReason: REASON });
    expect(voided.voidApprovedById).not.toBeNull();
    expect(voided.voidApprovedByName).not.toBeNull();
    expect(voided.voidedAt).not.toBeNull();

    expect(await stockQty(hq, r.id)).toBe(5);
    expect(await stockQty(hq, item.id)).toBe(1);
    const unit = await unitRow(unitId);
    expect([unit.status, unit.saleItemId]).toEqual(["IN_STOCK", null]);
    const row = await ticketRow(t.id);
    expect([row.status, row.saleId]).toEqual(["READY", null]);
    const log = (await ticketLogs(t.id)).at(-1);
    expect(log).toMatchObject({ fromStatus: "COMPLETED", toStatus: "READY", note: `Sale ${sale.receiptNumber} voided: ${REASON}` });

    const back = (await saleMovements(sale.id)).filter((m) => m.referenceType === "SALE_VOID");
    expect(back).toHaveLength(2);
    for (const m of back) {
      expect(m).toMatchObject({ movementType: "ADJUSTMENT", reason: `${sale.receiptNumber} void: ${REASON}` });
      expect(m.quantityDelta).toBeGreaterThan(0);
      expect(m.approvedById).toBe(voided.voidApprovedById as string);
    }
  });

  test("outlet_stock equals the movement sum after checkout + void", async () => {
    const r = await stockedItem(owner, 4);
    const sale = await mustCheckout(counter, cash([retail(r.id, 3)]));
    await voidCall(counter, sale.id, ok);
    const mv = await db.select().from(stockMovements).where(eq(stockMovements.itemId, r.id));
    const sum = mv.reduce((n, m) => n + m.quantityDelta, 0);
    expect(sum).toBe(await stockQty(hq, r.id));
    expect(sum).toBe(4);
    const [row] = await db.select().from(outletStock).where(and(eq(outletStock.itemId, r.id), eq(outletStock.outletId, hq)));
    expect(row?.quantity).toBe(4);
  });

  test("double void 409; concurrent voids: one 200, one 409, restocked once", async () => {
    const r = await stockedItem(owner, 3);
    const a = await mustCheckout(counter, cash([retail(r.id, 1)]));
    expect((await voidCall(counter, a.id, ok)).status).toBe(200);
    const again = await voidCall(counter, a.id, ok);
    expect([again.status, (await errOf(again)).code]).toEqual([409, "SALE_ALREADY_VOIDED"]);

    const b = await mustCheckout(counter, cash([retail(r.id, 1)]));
    const rs = await Promise.all([voidCall(counter, b.id, ok), voidCall(counter, b.id, ok)]);
    expect(rs.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await stockQty(hq, r.id)).toBe(3);
  });

  test("wrong PIN is 403 and leaves everything unchanged", async () => {
    const r = await stockedItem(owner, 2);
    const sale = await mustCheckout(counter, cash([retail(r.id)]));
    for (const managerPin of ["9999", "3333"]) {
      const res = await voidCall(counter, sale.id, { reason: REASON, managerPin });
      expect([res.status, (await errOf(res)).code]).toEqual([403, "INVALID_MANAGER_PIN"]);
    }
    const detail = await json<SaleDetail>(await counterCall(counter, "GET", `/sales/${sale.id}`));
    expect(detail.status).toBe("COMPLETED");
    expect(await stockQty(hq, r.id)).toBe(1);
  });

  test("a voided sale can be re-checked out (stock, unit and ticket are reusable)", async () => {
    const { item, units } = await serializedItem(owner, 1);
    const t = await makeReadyTicket(counter);
    const unitId = units[0]?.id as string;
    const lines = [ticketLine(t.id), retail(item.id, 1, unitId)];
    const first = await mustCheckout(counter, cash(lines));
    await voidCall(counter, first.id, ok);
    const second = await checkoutCall(counter, cash(lines));
    expect(second.status).toBe(201);
    expect((await unitRow(unitId)).status).toBe("SOLD");
    expect((await ticketRow(t.id)).status).toBe("COMPLETED");
  });

  test("other outlet is 404 for non-owners; missing id 404; reason too long 400", async () => {
    const dgnOwner = await counterJar("1111", "DGN");
    const r = await stockedItem(owner, 1, { outlet: "DGN" });
    const sale = await mustCheckout(dgnOwner, cash([retail(r.id)]));
    const res = await voidCall(counter, sale.id, ok);
    expect([res.status, (await errOf(res)).code]).toEqual([404, "SALE_NOT_FOUND"]);
    const missing = await voidCall(counter, Bun.randomUUIDv7(), ok);
    expect(missing.status).toBe(404);
    const long = await voidCall(dgnOwner, sale.id, { reason: "x".repeat(501), managerPin: "2222" });
    expect(long.status).toBe(400);
  });
});
