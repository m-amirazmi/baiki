import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { db } from "@baiki/db";
import { repairTickets, sales } from "@baiki/db/schema";
import { eq } from "drizzle-orm";
import type { InventoryItemDto, SaleDetail, SalesPage } from "@baiki/shared";
import { cleanupStockTestData, createTestItem, stockQty } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, bindTerminal, type Jar, json, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, req, resetLimiters, signIn } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar } from "../repair/repair-test-utils";
import {
  cash, checkoutCall, cleanupSales, errOf, makeReadyTicket, mustCheckout, retail, saleMovements, serializedItem,
  service, stockedItem, ticketLine, ticketLogs, ticketRow, unitRow,
} from "./sales-test-utils";

let counter: Jar;
let owner: Jar;
let hq: string;
let dgn: string;

beforeAll(async () => {
  await resetLimiters();
  counter = await counterJar();
  owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
});
afterEach(resetLimiters);
afterAll(async () => {
  await cleanupSales();
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

describe("checkout basics", () => {
  test("retail + service: totals, receipt format, stock deduction and SALE movement", async () => {
    const r = await stockedItem(owner, 5);
    const s = await createTestItem(owner, { itemType: "SERVICE" });
    const sale = await mustCheckout(counter, cash([retail(r.id, 2), service(s.id)], { amountTenderedSen: 5000 }));
    expect(sale.receiptNumber).toMatch(/^S-\d{4}-\d{4}$/);
    expect(sale.subtotalSen).toBe(3000);
    expect(sale.totalAmountSen).toBe(3000);
    expect(sale.changeGivenSen).toBe(2000);
    expect(sale.status).toBe("COMPLETED");
    expect(sale.outletId).toBe(hq);
    expect(sale.lines).toHaveLength(2);
    expect(await stockQty(hq, r.id)).toBe(3);
    const mv = await saleMovements(sale.id);
    expect(mv).toHaveLength(1);
    expect(mv[0]).toMatchObject({ movementType: "SALE", quantityDelta: -2, balanceAfter: 3, referenceType: "SALE" });
  });

  test("done criterion: READY ticket + retail item completes the repair and appears in history", async () => {
    const r = await stockedItem(owner, 3);
    const t = await makeReadyTicket(counter, 20000, 5000);
    const sale = await mustCheckout(counter, cash([ticketLine(t.id), retail(r.id)]));
    expect(sale.subtotalSen).toBe(15000 + 1000);
    const line = sale.lines.find((l) => l.lineType === "REPAIR_TICKET");
    expect(line).toMatchObject({ unitPriceSen: 15000, quantity: 1, itemId: null, repairTicketId: t.id, ticketNumber: t.ticketNumber });
    expect(sale.customer?.phone).toBe(t.customerPhone);
    const row = await ticketRow(t.id);
    expect(row.status).toBe("COMPLETED");
    expect(row.saleId).toBe(sale.id);
    const log = (await ticketLogs(t.id)).at(-1);
    expect(log).toMatchObject({ fromStatus: "READY", toStatus: "COMPLETED", note: `Paid via ${sale.receiptNumber}` });
    expect(await stockQty(hq, r.id)).toBe(2);
    const list = await json<SalesPage>(await counterCall(counter, "GET", `/sales?search=${sale.receiptNumber}`));
    expect(list.items.map((i) => i.id)).toContain(sale.id);
  });

  test("zero-total sale is allowed", async () => {
    const t = await makeReadyTicket(counter, 5000, 5000);
    const sale = await mustCheckout(counter, cash([ticketLine(t.id)], { amountTenderedSen: 0 }));
    expect(sale.totalAmountSen).toBe(0);
  });

  test("locked shift cannot check out", async () => {
    const locked = await bindTerminal("KT-HQ");
    const res = await counterCall(locked, "POST", "/sales", cash([service("0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b")]));
    expect(res.status).toBe(401);
  });
});

describe("repair ticket lines", () => {
  test("not READY -> 409 TICKET_NOT_READY; already settled -> 409; deposit > total -> 409", async () => {
    const inRepair = await makeReadyTicket(counter);
    await db.update(repairTickets).set({ status: "IN_REPAIR" }).where(eq(repairTickets.id, inRepair.id));
    const a = await checkoutCall(counter, cash([ticketLine(inRepair.id)]));
    expect(a.status).toBe(409);
    expect((await errOf(a)).code).toBe("TICKET_NOT_READY");

    const t = await makeReadyTicket(counter);
    await mustCheckout(counter, cash([ticketLine(t.id)]));
    const again = await checkoutCall(counter, cash([ticketLine(t.id)]));
    expect(again.status).toBe(409);
    expect((await errOf(again)).code).toBe("TICKET_NOT_READY");

    const over = await makeReadyTicket(counter, 1000, 5000);
    const o = await checkoutCall(counter, cash([ticketLine(over.id)]));
    expect(o.status).toBe(409);
    expect((await errOf(o)).code).toBe("REPAIR_DEPOSIT_EXCEEDS_TOTAL");
  });

  test("ticket of another outlet is 404 REPAIR_NOT_FOUND", async () => {
    const dgnCounter = await counterJar("1111", "DGN");
    const t = await makeReadyTicket(dgnCounter);
    const res = await checkoutCall(counter, cash([ticketLine(t.id)]));
    expect(res.status).toBe(404);
    expect((await errOf(res)).code).toBe("REPAIR_NOT_FOUND");
    expect(dgn).toBeTruthy();
  });
});

describe("stock and serialized units", () => {
  test("insufficient stock: 409 with available and full rollback", async () => {
    const a = await stockedItem(owner, 5);
    const b = await stockedItem(owner, 1);
    const t = await makeReadyTicket(counter);
    const res = await checkoutCall(counter, cash([ticketLine(t.id), retail(a.id, 2), retail(b.id, 2)]));
    expect(res.status).toBe(409);
    const e = await errOf(res);
    expect(e.code).toBe("INSUFFICIENT_STOCK");
    expect(e.available).toBe(1);
    expect(await stockQty(hq, a.id)).toBe(5);
    expect((await ticketRow(t.id)).status).toBe("READY");
    expect(await saleMovements(t.id)).toHaveLength(0);
  });

  test("serialized: unit required, SOLD with saleItemId, resale 409, wrong outlet/item 409", async () => {
    const { item, units } = await serializedItem(owner, 3);
    const other = await serializedItem(owner, 1);
    const dgnUnits = await serializedItem(owner, 1, "DGN");
    const [u1, u2] = units;
    if (!u1 || !u2) throw new Error("units");
    const none = await checkoutCall(counter, cash([retail(item.id)]));
    expect(none.status).toBe(400);
    expect((await errOf(none)).code).toBe("SERIAL_REQUIRED");

    const sale = await mustCheckout(counter, cash([retail(item.id, 1, u1.id)]));
    const unit = await unitRow(u1.id);
    expect(unit.status).toBe("SOLD");
    expect(unit.saleItemId).toBe(sale.lines[0]?.id ?? "");
    expect(sale.lines[0]?.imeiOrSerial).toBe(u1.imeiOrSerial);
    expect(await stockQty(hq, item.id)).toBe(2);

    const resale = await checkoutCall(counter, cash([retail(item.id, 1, u1.id)]));
    expect(resale.status).toBe(409);
    expect(await errOf(resale)).toMatchObject({ code: "UNIT_NOT_AVAILABLE", conflicts: [u1.id] });

    const wrongItem = await checkoutCall(counter, cash([retail(item.id, 1, other.units[0]?.id)]));
    expect(wrongItem.status).toBe(409);
    const wrongOutlet = await checkoutCall(counter, cash([retail(dgnUnits.item.id, 1, dgnUnits.units[0]?.id)]));
    expect(wrongOutlet.status).toBe(409);
    expect((await unitRow(u2.id)).status).toBe("IN_STOCK");
  });

  test("non-serialized item with a unit id -> 400 SERIALS_NOT_ALLOWED", async () => {
    const r = await stockedItem(owner, 2);
    const { units } = await serializedItem(owner, 1);
    const res = await checkoutCall(counter, cash([retail(r.id, 1, units[0]?.id)]));
    expect(res.status).toBe(400);
    expect((await errOf(res)).code).toBe("SERIALS_NOT_ALLOWED");
  });
});

describe("validation", () => {
  test("zod: duplicate ticket line and serialized qty != 1 -> 400", async () => {
    const t = await makeReadyTicket(counter);
    const dup = await checkoutCall(counter, cash([ticketLine(t.id), ticketLine(t.id)]));
    expect(dup.status).toBe(400);
    const { item, units } = await serializedItem(owner, 1);
    const q = await checkoutCall(counter, cash([retail(item.id, 2, units[0]?.id)]));
    expect(q.status).toBe(400);
  });

  test("wrong item type 400, inactive item 409, unknown item 404, unknown customer 404", async () => {
    const part = await createTestItem(owner, { itemType: "PART" });
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const m1 = await checkoutCall(counter, cash([retail(part.id)]));
    expect([m1.status, (await errOf(m1)).code]).toEqual([400, "ITEM_TYPE_MISMATCH"]);
    const m2 = await checkoutCall(counter, cash([retail(svc.id)]));
    expect([m2.status, (await errOf(m2)).code]).toEqual([400, "ITEM_TYPE_MISMATCH"]);
    const r = await stockedItem(owner, 1);
    const off = await req("PATCH", `/api/inventory/items/${r.id}`, { jar: owner, origin: "http://localhost:14100", body: { isActive: false } });
    expect(off.status).toBe(200);
    const m3 = await checkoutCall(counter, cash([retail(r.id)]));
    expect([m3.status, (await errOf(m3)).code]).toEqual([409, "ITEM_INACTIVE"]);
    const m4 = await checkoutCall(counter, cash([service(Bun.randomUUIDv7())]));
    expect([m4.status, (await errOf(m4)).code]).toEqual([404, "ITEM_NOT_FOUND"]);
    const m5 = await checkoutCall(counter, cash([service(svc.id)], { customerId: Bun.randomUUIDv7() }));
    expect([m5.status, (await errOf(m5)).code]).toEqual([404, "CUSTOMER_NOT_FOUND"]);
  });

  test("prices are frozen on the line when the catalog price changes later", async () => {
    const r = await stockedItem(owner, 2);
    const sale = await mustCheckout(counter, cash([retail(r.id)]));
    const patch = await req("PATCH", `/api/inventory/items/${r.id}`, { jar: owner, origin: "http://localhost:14100", body: { sellingPriceSen: 9999 } });
    expect(patch.status).toBe(200);
    const detail = await json<SaleDetail>(await counterCall(counter, "GET", `/sales/${sale.id}`));
    expect(detail.lines[0]?.unitPriceSen).toBe(1000);
    expect(detail.totalAmountSen).toBe(1000);
  });
});

describe("tender", () => {
  let svc: InventoryItemDto;
  beforeAll(async () => {
    svc = await createTestItem(owner, { itemType: "SERVICE" });
  });

  test("CASH under-tender 400; card mismatch 400; card exact ok with zero change", async () => {
    const lines = [service(svc.id)];
    const a = await checkoutCall(counter, cash(lines, { amountTenderedSen: 999 }));
    expect([a.status, (await errOf(a)).code]).toEqual([400, "TENDER_INSUFFICIENT"]);
    for (const paymentMethod of ["CARD", "QR_DUITNOW", "TRANSFER", "SPLIT"]) {
      const bad = await checkoutCall(counter, { lines, paymentMethod, amountTenderedSen: 2000 });
      expect([bad.status, (await errOf(bad)).code]).toEqual([400, "TENDER_MISMATCH"]);
      const ok = await mustCheckout(counter, { lines, paymentMethod, amountTenderedSen: 1000 });
      expect(ok.changeGivenSen).toBe(0);
    }
  });

  test("absurd quantities are rejected before overflowing", async () => {
    const big = await createTestItem(owner, { itemType: "SERVICE" });
    await req("PATCH", `/api/inventory/items/${big.id}`, { jar: owner, origin: "http://localhost:14100", body: { sellingPriceSen: 2_000_000_000 } });
    const res = await checkoutCall(counter, cash([service(big.id, 2)], { amountTenderedSen: 2_147_483_647 }));
    expect([res.status, (await errOf(res)).code]).toEqual([400, "AMOUNT_TOO_LARGE"]);
  });
});

describe("discount", () => {
  test("needs a PIN; wrong and technician PINs 403; manager PIN approves; over-subtotal 400", async () => {
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const lines = [service(svc.id)];
    const none = await checkoutCall(counter, cash(lines, { discountAmountSen: 100 }));
    expect(none.status).toBe(400);
    for (const managerPin of ["9999", "4444"]) {
      const bad = await checkoutCall(counter, cash(lines, { discountAmountSen: 100, managerPin }));
      expect([bad.status, (await errOf(bad)).code]).toEqual([403, "INVALID_MANAGER_PIN"]);
    }
    const ok = await mustCheckout(counter, cash(lines, { discountAmountSen: 100, managerPin: "2222" }));
    expect(ok.totalAmountSen).toBe(900);
    expect(ok.discountApprovedById).not.toBeNull();
    expect(ok.discountApprovedByName).not.toBeNull();
    const over = await checkoutCall(counter, cash(lines, { discountAmountSen: 1001, managerPin: "2222" }));
    expect([over.status, (await errOf(over)).code]).toEqual([400, "DISCOUNT_EXCEEDS_SUBTOTAL"]);
  });

  test("managerPin is ignored when the discount is 0", async () => {
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const sale = await mustCheckout(counter, cash([service(svc.id)], { managerPin: "0000" }));
    expect(sale.discountApprovedById).toBeNull();
  });
});

describe("idempotency", () => {
  test("same clientMutationId: 201 then 200 with the same sale, one row, one deduction", async () => {
    const r = await stockedItem(owner, 5);
    const clientMutationId = `cm-${Date.now()}-a`;
    const body = cash([retail(r.id)], { clientMutationId });
    const first = await checkoutCall(counter, body);
    expect(first.status).toBe(201);
    const second = await checkoutCall(counter, body);
    expect(second.status).toBe(200);
    expect((await json<SaleDetail>(second)).id).toBe((await json<SaleDetail>(first)).id);
    expect(await stockQty(hq, r.id)).toBe(4);
    const rows = await db.select().from(sales).where(eq(sales.clientMutationId, clientMutationId));
    expect(rows).toHaveLength(1);
  });

  test("clientMutationId used at another outlet -> 409 CLIENT_MUTATION_CONFLICT", async () => {
    const svc = await createTestItem(owner, { itemType: "SERVICE" });
    const clientMutationId = `cm-${Date.now()}-b`;
    await mustCheckout(counter, cash([service(svc.id)], { clientMutationId }));
    const dgnCounter = await counterJar("1111", "DGN");
    const res = await checkoutCall(dgnCounter, cash([service(svc.id)], { clientMutationId }));
    expect([res.status, (await errOf(res)).code]).toEqual([409, "CLIENT_MUTATION_CONFLICT"]);
  });
});
