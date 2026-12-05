import { SEN_MAX, type CheckoutLine, type PaymentMethod } from "@baiki/shared";
import type { CatalogRow, ReadyRepairRow, SalePayload } from "./db";

export const MAX_LINES = 50;
export const MAX_QTY = 999;

export type CartLine =
  | {
      key: string;
      lineType: "RETAIL";
      itemId: string;
      name: string;
      unitPriceSen: number;
      quantity: number;
      trackStock: boolean;
      serializedUnitId: string | null;
      imei: string | null;
    }
  | { key: string; lineType: "SERVICE"; itemId: string; name: string; unitPriceSen: number; quantity: number }
  | {
      key: string;
      lineType: "REPAIR_TICKET";
      repairTicketId: string;
      ticketNumber: string;
      name: string;
      unitPriceSen: number;
      quantity: 1;
    };

/** Manager approval held in memory only. The PIN is re-sent with the checkout and never persisted. */
export interface DiscountApproval {
  pin: string;
  approverName: string;
  amountSen: number;
}

export interface CartState {
  lines: CartLine[];
  discountSen: number;
  approval: DiscountApproval | null;
  paymentMethod: PaymentMethod;
  /** Cash tendered. Ignored for non-cash methods, where tendered always equals the total. */
  tenderedSen: number;
}

export const EMPTY_CART: CartState = { lines: [], discountSen: 0, approval: null, paymentMethod: "CASH", tenderedSen: 0 };

export type CartError =
  | { code: "maxLines" }
  | { code: "maxQty" }
  | { code: "onlyLeft"; count: number }
  | { code: "tooLarge" }
  | { code: "invalidTicket" }
  | { code: "discountExceeds" };

export type CartAction =
  | { type: "ADD_ITEM"; item: CatalogRow; available: number | null }
  | { type: "ADD_UNIT"; item: CatalogRow; unit: { id: string; imeiOrSerial: string } }
  | { type: "ADD_TICKET"; ticket: ReadyRepairRow }
  | { type: "SET_QTY"; key: string; quantity: number; available: number | null }
  | { type: "REMOVE"; key: string }
  | { type: "SET_DISCOUNT"; sen: number }
  | { type: "APPROVE"; pin: string; approverName: string }
  | { type: "SET_PAYMENT"; method: PaymentMethod }
  | { type: "SET_TENDERED"; sen: number }
  | { type: "REPRICE"; prices: ReadonlyMap<string, number> }
  | { type: "CLEAR" };

export interface CartResult {
  cart: CartState;
  error: CartError | null;
}

export const ticketDueSen = (t: Pick<ReadyRepairRow, "finalTotalSen" | "depositPaidSen">): number =>
  t.finalTotalSen - t.depositPaidSen;

const lineTotal = (l: CartLine): number => l.unitPriceSen * l.quantity;
const lineOk = (l: CartLine): boolean => {
  const total = lineTotal(l);
  return Number.isSafeInteger(total) && total <= SEN_MAX;
};

export interface CartTotals {
  subtotalSen: number;
  discountSen: number;
  totalSen: number;
  tenderedSen: number;
  changeSen: number;
  /** A line or the subtotal exceeds the integer-sen ceiling. */
  overflow: boolean;
}

export function cartTotals(cart: CartState): CartTotals {
  let subtotalSen = 0;
  let overflow = false;
  for (const l of cart.lines) {
    if (!lineOk(l)) overflow = true;
    subtotalSen += lineTotal(l);
    if (!Number.isSafeInteger(subtotalSen) || subtotalSen > SEN_MAX) overflow = true;
  }
  const discountSen = Math.min(cart.discountSen, subtotalSen);
  const totalSen = subtotalSen - discountSen;
  const cash = cart.paymentMethod === "CASH";
  const tenderedSen = cash ? cart.tenderedSen : totalSen;
  return { subtotalSen, discountSen, totalSen, tenderedSen, changeSen: cash ? Math.max(tenderedSen - totalSen, 0) : 0, overflow };
}

export const hasValidApproval = (cart: CartState): boolean =>
  cart.discountSen > 0 && cart.approval !== null && cart.approval.amountSen === cart.discountSen;

export function canCheckout(cart: CartState, online: boolean, saving: boolean): boolean {
  if (saving || cart.lines.length === 0) return false;
  const totals = cartTotals(cart);
  if (totals.overflow) return false;
  if (cart.paymentMethod === "CASH" && totals.tenderedSen < totals.totalSen) return false;
  if (cart.discountSen > 0 && !(hasValidApproval(cart) && online)) return false;
  return true;
}

/** Drops the discount (and its approval) when the subtotal fell below it. */
function settle(cart: CartState): CartState {
  const { subtotalSen } = cartTotals({ ...cart, discountSen: 0 });
  return cart.discountSen > subtotalSen ? { ...cart, discountSen: 0, approval: null } : cart;
}

const ok = (cart: CartState): CartResult => ({ cart: settle(cart), error: null });
const fail = (cart: CartState, error: CartError): CartResult => ({ cart, error });

function upsert(cart: CartState, line: CartLine, cap: number | null): CartResult {
  const existing = cart.lines.find((l) => l.key === line.key);
  if (!existing) {
    if (cart.lines.length >= MAX_LINES) return fail(cart, { code: "maxLines" });
    if (cap !== null && cap < line.quantity) return fail(cart, { code: "onlyLeft", count: Math.max(cap, 0) });
    if (!lineOk(line)) return fail(cart, { code: "tooLarge" });
    return ok({ ...cart, lines: [...cart.lines, line] });
  }
  if (cap !== null && cap < line.quantity) return fail(cart, { code: "onlyLeft", count: Math.max(cap, 0) });
  const quantity = existing.quantity + line.quantity;
  return setQuantity(cart, existing.key, quantity, cap === null ? null : cap + existing.quantity);
}

function setQuantity(cart: CartState, key: string, quantity: number, available: number | null): CartResult {
  const line = cart.lines.find((l) => l.key === key);
  if (!line || line.lineType === "REPAIR_TICKET" || (line.lineType === "RETAIL" && line.serializedUnitId)) {
    return { cart, error: null };
  }
  if (quantity < 1) return fail(cart, { code: "maxQty" });
  if (quantity > MAX_QTY) return fail(cart, { code: "maxQty" });
  if (available !== null && quantity > available) return fail(cart, { code: "onlyLeft", count: Math.max(available, 0) });
  const next = { ...line, quantity };
  if (!lineOk(next)) return fail(cart, { code: "tooLarge" });
  return ok({ ...cart, lines: cart.lines.map((l) => (l.key === key ? next : l)) });
}

export function cartReduce(cart: CartState, action: CartAction): CartResult {
  switch (action.type) {
    case "ADD_ITEM": {
      const { item, available } = action;
      const key = `item:${item.id}`;
      const inCart = cart.lines.find((l) => l.key === key)?.quantity ?? 0;
      if (item.itemType === "SERVICE") {
        return upsert(cart, { key, lineType: "SERVICE", itemId: item.id, name: item.name, unitPriceSen: item.sellingPriceSen, quantity: 1 }, null);
      }
      const line: CartLine = {
        key,
        lineType: "RETAIL",
        itemId: item.id,
        name: item.name,
        unitPriceSen: item.sellingPriceSen,
        quantity: 1,
        trackStock: item.trackStock,
        serializedUnitId: null,
        imei: null,
      };
      return upsert(cart, line, item.trackStock && available !== null ? available - inCart : null);
    }
    case "ADD_UNIT": {
      const key = `unit:${action.unit.id}`;
      if (cart.lines.some((l) => l.key === key)) return { cart, error: null };
      const { item, unit } = action;
      return upsert(
        cart,
        {
          key,
          lineType: "RETAIL",
          itemId: item.id,
          name: item.name,
          unitPriceSen: item.sellingPriceSen,
          quantity: 1,
          trackStock: item.trackStock,
          serializedUnitId: unit.id,
          imei: unit.imeiOrSerial,
        },
        null,
      );
    }
    case "ADD_TICKET": {
      const { ticket } = action;
      const due = ticketDueSen(ticket);
      if (due < 0) return fail(cart, { code: "invalidTicket" });
      const key = `ticket:${ticket.id}`;
      if (cart.lines.some((l) => l.key === key)) return { cart, error: null };
      return upsert(
        cart,
        {
          key,
          lineType: "REPAIR_TICKET",
          repairTicketId: ticket.id,
          ticketNumber: ticket.ticketNumber,
          name: `${ticket.ticketNumber} - ${ticket.deviceLabel}`,
          unitPriceSen: due,
          quantity: 1,
        },
        null,
      );
    }
    case "SET_QTY":
      return setQuantity(cart, action.key, action.quantity, action.available);
    case "REMOVE":
      return ok({ ...cart, lines: cart.lines.filter((l) => l.key !== action.key) });
    case "SET_DISCOUNT": {
      const { subtotalSen } = cartTotals({ ...cart, discountSen: 0 });
      const sen = Math.max(0, action.sen);
      if (sen > subtotalSen) return fail({ ...cart, discountSen: subtotalSen, approval: null }, { code: "discountExceeds" });
      return { cart: { ...cart, discountSen: sen, approval: null }, error: null };
    }
    case "APPROVE":
      return {
        cart: { ...cart, approval: { pin: action.pin, approverName: action.approverName, amountSen: cart.discountSen } },
        error: null,
      };
    case "SET_PAYMENT":
      return { cart: { ...cart, paymentMethod: action.method }, error: null };
    case "SET_TENDERED":
      return { cart: { ...cart, tenderedSen: Math.min(Math.max(0, action.sen), SEN_MAX) }, error: null };
    case "REPRICE":
      // Item lines take the refreshed catalog price (after PRICE_CHANGED). Repair tickets keep their due amount.
      return ok({
        ...cart,
        lines: cart.lines.map((l) => {
          const price = l.lineType === "REPAIR_TICKET" ? undefined : action.prices.get(l.itemId);
          return price === undefined ? l : { ...l, unitPriceSen: price };
        }),
      });
    case "CLEAR":
      return { cart: { ...EMPTY_CART, paymentMethod: cart.paymentMethod }, error: null };
  }
}

const toCheckoutLine = (l: CartLine): CheckoutLine => {
  if (l.lineType === "REPAIR_TICKET") return { lineType: "REPAIR_TICKET", repairTicketId: l.repairTicketId };
  if (l.lineType === "SERVICE") return { lineType: "SERVICE", itemId: l.itemId, quantity: l.quantity };
  return {
    lineType: "RETAIL",
    itemId: l.itemId,
    quantity: l.quantity,
    ...(l.serializedUnitId ? { serializedUnitId: l.serializedUnitId } : {}),
  };
};

/** Checkout body without any manager PIN (the type forbids it). */
export function buildSalePayload(cart: CartState, clientMutationId: string): SalePayload {
  const totals = cartTotals(cart);
  return {
    clientMutationId,
    lines: cart.lines.map(toCheckoutLine),
    discountAmountSen: totals.discountSen,
    paymentMethod: cart.paymentMethod,
    amountTenderedSen: totals.tenderedSen,
    expectedTotalSen: totals.totalSen,
  };
}

export const hasSerializedLine = (cart: CartState): boolean =>
  cart.lines.some((l) => l.lineType === "RETAIL" && l.serializedUnitId !== null);

export const cartQuantity = (cart: CartState): number => cart.lines.reduce((n, l) => n + l.quantity, 0);
