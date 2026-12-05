import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { SaleDetail, SalesPage } from "@baiki/shared";
import { cleanupStockTestData } from "../inventory/stock-test-utils";
import { cleanup as cleanupStaff, type Jar, json, OWNER_EMAIL, OWNER_PASSWORD, outletIdByCode, resetLimiters, signIn } from "../../test/helpers";
import { cleanupRepairs, counterCall, counterJar } from "../repair/repair-test-utils";
import {
  cash, cleanupSales, errOf, makeReadyTicket, mustCheckout, retail, serializedItem, stockedItem, ticketLine, voidCall,
} from "./sales-test-utils";

let counter: Jar;
let dgnOwner: Jar;
let hqOwner: Jar;
let dgn: string;
let hq: string;
let plain: SaleDetail;
let withTicket: SaleDetail;
let withUnit: SaleDetail;
let voided: SaleDetail;
let dgnSale: SaleDetail;
let ticketNo = "";
let imei = "";
let phone = "";

const list = async (jar: Jar, qs: string) => {
  const res = await counterCall(jar, "GET", `/sales?${qs}`);
  expect(res.status).toBe(200);
  return json<SalesPage>(res);
};
const ids = (p: SalesPage) => p.items.map((i) => i.id);

beforeAll(async () => {
  await resetLimiters();
  counter = await counterJar();
  dgnOwner = await counterJar("1111", "DGN");
  hqOwner = await counterJar("1111", "KT-HQ");
  const owner = await signIn(OWNER_EMAIL, OWNER_PASSWORD);
  hq = await outletIdByCode("KT-HQ");
  dgn = await outletIdByCode("DGN");
  const r = await stockedItem(owner, 10);
  const s = await serializedItem(owner, 1);
  const t = await makeReadyTicket(counter);
  ticketNo = t.ticketNumber;
  phone = t.customerPhone;
  imei = s.units[0]?.imeiOrSerial ?? "";
  plain = await mustCheckout(counter, cash([retail(r.id)]));
  withTicket = await mustCheckout(counter, cash([ticketLine(t.id)]));
  withUnit = await mustCheckout(counter, cash([retail(s.item.id, 1, s.units[0]?.id)]));
  voided = await mustCheckout(counter, cash([retail(r.id)]));
  await voidCall(counter, voided.id, { reason: "history test", managerPin: "2222" });
  const d = await stockedItem(owner, 2, { outlet: "DGN" });
  dgnSale = await mustCheckout(dgnOwner, cash([retail(d.id)]));
});
afterAll(async () => {
  await cleanupSales();
  await cleanupRepairs();
  await cleanupStockTestData();
  await cleanupStaff();
});

describe("sales history", () => {
  test("paginates newest first with stable totals", async () => {
    const p1 = await list(counter, "pageSize=2&page=1");
    const p2 = await list(counter, "pageSize=2&page=2");
    expect(p1.items).toHaveLength(2);
    expect(p1.total).toBeGreaterThanOrEqual(4);
    expect(p2.page).toBe(2);
    const all = await list(counter, "pageSize=100");
    const created = all.items.map((i) => i.createdAt);
    expect([...created].sort().reverse()).toEqual(created);
    expect(ids(p1).some((id) => ids(p2).includes(id))).toBe(false);
  });

  test("non-owners see only their outlet; other outlet filter 403; owner sees all", async () => {
    const mine = await list(counter, "pageSize=100");
    expect(mine.items.every((i) => i.outletId === hq)).toBe(true);
    expect(ids(mine)).not.toContain(dgnSale.id);
    const forbidden = await counterCall(counter, "GET", `/sales?outletId=${dgn}`);
    expect([forbidden.status, (await errOf(forbidden)).code]).toEqual([403, "OUTLET_FORBIDDEN"]);
    const all = await list(hqOwner, "pageSize=100");
    expect(ids(all)).toContain(dgnSale.id);
    expect(ids(await list(hqOwner, `outletId=${dgn}&pageSize=100`))).toContain(dgnSale.id);
  });

  test("filters by status and by half-open [from, to)", async () => {
    const v = await list(counter, "status=VOIDED&pageSize=100");
    expect(ids(v)).toContain(voided.id);
    expect(v.items.every((i) => i.status === "VOIDED")).toBe(true);
    const c = await list(counter, "status=COMPLETED&pageSize=100");
    expect(ids(c)).not.toContain(voided.id);
    const at = plain.createdAt;
    expect(ids(await list(counter, `from=${at}&to=${at}&pageSize=100`))).toEqual([]);
    expect(ids(await list(counter, `from=${at}&pageSize=100`))).toContain(plain.id);
    expect(ids(await list(counter, `to=${at}&pageSize=100`))).not.toContain(plain.id);
  });

  test("search by receipt number, customer phone, ticket number and IMEI", async () => {
    expect(ids(await list(counter, `search=${plain.receiptNumber}`))).toEqual([plain.id]);
    expect(ids(await list(counter, `search=${phone}`))).toContain(withTicket.id);
    expect(ids(await list(counter, `search=${ticketNo}`))).toEqual([withTicket.id]);
    expect(ids(await list(counter, `search=${imei}`))).toEqual([withUnit.id]);
    expect(ids(await list(counter, "search=NO-SUCH-THING-XYZ"))).toEqual([]);
  });

  test("detail carries lines, outlet, shop and names; list items carry lineCount", async () => {
    const res = await counterCall(counter, "GET", `/sales/${withTicket.id}`);
    expect(res.status).toBe(200);
    const d = await json<SaleDetail>(res);
    expect(d.lines[0]?.ticketNumber).toBe(ticketNo);
    expect(d.outlet.code).toBe("KT-HQ");
    expect(d.shop.shopName).toBe("AfixGadget");
    expect(d.shop.currency).toBe("MYR");
    expect(d.cashierName.length).toBeGreaterThan(0);
    expect(d.customer?.phone).toBe(phone);
    const u = await json<SaleDetail>(await counterCall(counter, "GET", `/sales/${withUnit.id}`));
    expect(u.lines[0]?.imeiOrSerial).toBe(imei);
    const item = (await list(counter, `search=${plain.receiptNumber}`)).items[0];
    expect(item?.lineCount).toBe(1);
  });

  test("detail 404 for unknown id and for another outlet's sale; owner can read it", async () => {
    const missing = await counterCall(counter, "GET", `/sales/${crypto.randomUUID()}`);
    expect([missing.status, (await errOf(missing)).code]).toEqual([404, "SALE_NOT_FOUND"]);
    expect((await counterCall(counter, "GET", `/sales/${dgnSale.id}`)).status).toBe(404);
    expect((await counterCall(hqOwner, "GET", `/sales/${dgnSale.id}`)).status).toBe(200);
  });
});
