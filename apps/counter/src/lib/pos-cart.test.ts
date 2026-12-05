import { describe, expect, test } from "bun:test";
import { SEN_MAX } from "@baiki/shared";
import type { CatalogRow, ReadyRepairRow } from "./db";
import {
  buildSalePayload,
  canCheckout,
  cartReduce,
  cartTotals,
  EMPTY_CART,
  hasValidApproval,
  MAX_LINES,
  type CartAction,
  type CartState,
} from "./pos-cart";

const item = (over: Partial<CatalogRow> = {}): CatalogRow => ({
  id: "i1", sku: "S1", barcode: null, name: "Glass", itemType: "RETAIL", categoryId: null, brandId: null, modelId: null,
  sellingPriceSen: 1500, isSerialized: false, trackStock: true, lowStockThreshold: 3, imageKey: null, quantity: 5,
  updatedAt: "2026-01-01T00:00:00.000Z", ...over,
});
const ticket = (over: Partial<ReadyRepairRow> = {}): ReadyRepairRow => ({
  id: "t1", outletId: "o", ticketNumber: "R-2601-0001", customerName: "A", customerPhone: "60123", deviceLabel: "iPhone",
  imeiOrSerial: null, finalTotalSen: 20000, depositPaidSen: 5000, updatedAt: "2026-01-01T00:00:00.000Z", ...over,
});
const run = (cart: CartState, ...actions: CartAction[]) => actions.reduce((c, a) => cartReduce(c, a).cart, cart);

describe("lines", () => {
  test("re-adding a non-serialized item merges quantity", () => {
    const c = run(EMPTY_CART, { type: "ADD_ITEM", item: item(), available: 5 }, { type: "ADD_ITEM", item: item(), available: 5 });
    expect(c.lines).toHaveLength(1);
    expect(c.lines[0]?.quantity).toBe(2);
  });

  test("stocked retail is capped at available and reports what is left", () => {
    const c = run(EMPTY_CART, { type: "ADD_ITEM", item: item(), available: 1 });
    const r = cartReduce(c, { type: "ADD_ITEM", item: item(), available: 1 });
    expect(r.error).toEqual({ code: "onlyLeft", count: 0 });
    expect(r.cart.lines[0]?.quantity).toBe(1);
    const q = cartReduce(c, { type: "SET_QTY", key: "item:i1", quantity: 3, available: 2 });
    expect(q.error).toEqual({ code: "onlyLeft", count: 2 });
  });

  test("services and untracked items are not stock capped; quantity max is 999", () => {
    const svc = item({ id: "s", itemType: "SERVICE", trackStock: false, quantity: null });
    const c = run(EMPTY_CART, { type: "ADD_ITEM", item: svc, available: null });
    expect(cartReduce(c, { type: "SET_QTY", key: "item:s", quantity: 999, available: null }).error).toBeNull();
    expect(cartReduce(c, { type: "SET_QTY", key: "item:s", quantity: 1000, available: null }).error).toEqual({ code: "maxQty" });
  });

  test("serialized unit is quantity 1 and cannot be added twice or resized", () => {
    const unit = { id: "u1", imeiOrSerial: "35000" };
    const ph = item({ id: "ph", isSerialized: true });
    const c = run(EMPTY_CART, { type: "ADD_UNIT", item: ph, unit }, { type: "ADD_UNIT", item: ph, unit });
    expect(c.lines).toHaveLength(1);
    const resized = cartReduce(c, { type: "SET_QTY", key: "unit:u1", quantity: 2, available: null });
    expect(resized.cart.lines[0]?.quantity).toBe(1);
  });

  test("repair ticket charges due amount, no duplicates, rejects negative due", () => {
    const c = run(EMPTY_CART, { type: "ADD_TICKET", ticket: ticket() }, { type: "ADD_TICKET", ticket: ticket() });
    expect(c.lines).toHaveLength(1);
    expect(c.lines[0]?.unitPriceSen).toBe(15000);
    const bad = cartReduce(EMPTY_CART, { type: "ADD_TICKET", ticket: ticket({ depositPaidSen: 30000 }) });
    expect(bad.error).toEqual({ code: "invalidTicket" });
    expect(bad.cart.lines).toHaveLength(0);
  });

  test("50 line cap", () => {
    let c = EMPTY_CART;
    for (let i = 0; i < MAX_LINES; i++) c = run(c, { type: "ADD_ITEM", item: item({ id: `x${i}`, trackStock: false }), available: null });
    const r = cartReduce(c, { type: "ADD_ITEM", item: item({ id: "extra", trackStock: false }), available: null });
    expect(r.error).toEqual({ code: "maxLines" });
    expect(r.cart.lines).toHaveLength(MAX_LINES);
  });

  test("overflowing a line total is rejected", () => {
    const big = item({ trackStock: false, sellingPriceSen: SEN_MAX });
    const c = run(EMPTY_CART, { type: "ADD_ITEM", item: big, available: null });
    expect(cartReduce(c, { type: "SET_QTY", key: "item:i1", quantity: 2, available: null }).error).toEqual({ code: "tooLarge" });
  });
});

describe("discount and payment", () => {
  const base = run(EMPTY_CART, { type: "ADD_ITEM", item: item(), available: 5 }); // subtotal 1500

  test("discount is clamped to the subtotal and reports it", () => {
    const r = cartReduce(base, { type: "SET_DISCOUNT", sen: 9999 });
    expect(r.error).toEqual({ code: "discountExceeds" });
    expect(r.cart.discountSen).toBe(1500);
  });

  test("changing the discount clears approval; approval only matches its amount", () => {
    const d = run(base, { type: "SET_DISCOUNT", sen: 100 }, { type: "APPROVE", pin: "2222", approverName: "M" });
    expect(hasValidApproval(d)).toBe(true);
    const changed = run(d, { type: "SET_DISCOUNT", sen: 200 });
    expect(changed.approval).toBeNull();
    expect(hasValidApproval(changed)).toBe(false);
  });

  test("subtotal dropping below the discount clears discount and approval", () => {
    const d = run(base, { type: "SET_DISCOUNT", sen: 1000 }, { type: "APPROVE", pin: "2222", approverName: "M" });
    const removed = run(d, { type: "REMOVE", key: "item:i1" });
    expect(removed.discountSen).toBe(0);
    expect(removed.approval).toBeNull();
  });

  test("cash change maths and insufficient tender", () => {
    const c = run(base, { type: "SET_TENDERED", sen: 2000 });
    expect(cartTotals(c)).toMatchObject({ subtotalSen: 1500, totalSen: 1500, tenderedSen: 2000, changeSen: 500 });
    expect(canCheckout(c, true, false)).toBe(true);
    expect(canCheckout(run(base, { type: "SET_TENDERED", sen: 1000 }), true, false)).toBe(false);
  });

  test("non-cash tendered always equals the total, change 0", () => {
    const c = run(base, { type: "SET_DISCOUNT", sen: 500 }, { type: "SET_PAYMENT", method: "CARD" });
    expect(cartTotals(c)).toMatchObject({ totalSen: 1000, tenderedSen: 1000, changeSen: 0 });
    const split = run(base, { type: "SET_PAYMENT", method: "SPLIT" });
    expect(buildSalePayload(split, "cmid-12345").amountTenderedSen).toBe(1500);
  });

  test("zero total is allowed", () => {
    const free = run(EMPTY_CART, { type: "ADD_TICKET", ticket: ticket({ depositPaidSen: 20000 }) });
    expect(cartTotals(free).totalSen).toBe(0);
    expect(canCheckout(free, true, false)).toBe(true);
  });

  test("discount checkout needs matching approval and a connection; empty cart and saving block", () => {
    const d = run(base, { type: "SET_PAYMENT", method: "CARD" }, { type: "SET_DISCOUNT", sen: 100 });
    expect(canCheckout(d, true, false)).toBe(false);
    const approved = run(d, { type: "APPROVE", pin: "2222", approverName: "M" });
    expect(canCheckout(approved, true, false)).toBe(true);
    expect(canCheckout(approved, false, false)).toBe(false);
    expect(canCheckout(approved, true, true)).toBe(false);
    expect(canCheckout(EMPTY_CART, true, false)).toBe(false);
  });
});

describe("REPRICE", () => {
  test("item lines take the new price; tickets keep their due amount", () => {
    const c = run(EMPTY_CART, { type: "ADD_ITEM", item: item(), available: 5 }, { type: "ADD_TICKET", ticket: ticket() });
    const r = run(c, { type: "REPRICE", prices: new Map([["i1", 2000], ["t1", 1]]) });
    expect(r.lines.map((l) => l.unitPriceSen)).toEqual([2000, 15000]);
  });
});

describe("buildSalePayload", () => {
  test("sends serializedUnitId only for serialized lines, carries expectedTotalSen, never a PIN", () => {
    const c = run(
      EMPTY_CART,
      { type: "ADD_ITEM", item: item(), available: 5 },
      { type: "ADD_UNIT", item: item({ id: "ph", isSerialized: true }), unit: { id: "u1", imeiOrSerial: "35000" } },
      { type: "SET_DISCOUNT", sen: 100 },
      { type: "APPROVE", pin: "2222", approverName: "M" },
      { type: "SET_PAYMENT", method: "CARD" },
    );
    const p = buildSalePayload(c, "cmid-12345");
    expect(p.lines).toEqual([
      { lineType: "RETAIL", itemId: "i1", quantity: 1 },
      { lineType: "RETAIL", itemId: "ph", quantity: 1, serializedUnitId: "u1" },
    ]);
    expect(p.expectedTotalSen).toBe(2900);
    expect(JSON.stringify(p)).not.toContain("2222");
    expect("managerPin" in p).toBe(false);
  });
});
