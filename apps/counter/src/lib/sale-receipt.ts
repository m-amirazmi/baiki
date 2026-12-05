import type { SaleDetail } from "@baiki/shared";
import type { ReceiptShopInfo, SaleReceiptData } from "@baiki/ui";
import type { CartLine, CartState } from "./pos-cart";
import { cartTotals } from "./pos-cart";
import type { SaleReceiptSnapshot } from "./db";

const lineDetail = (l: CartLine): string | null =>
  l.lineType === "REPAIR_TICKET" ? l.ticketNumber : l.lineType === "RETAIL" ? l.imei : null;

/** Frozen at ring-up so the receipt prints from local data, offline included. */
export function cartToReceiptSnapshot(
  cart: CartState,
  ctx: { outletName: string; cashierName: string },
): SaleReceiptSnapshot {
  const totals = cartTotals(cart);
  return {
    outletName: ctx.outletName,
    cashierName: ctx.cashierName,
    lines: cart.lines.map((l) => ({
      description: l.name,
      detail: lineDetail(l),
      quantity: l.quantity,
      unitPriceSen: l.unitPriceSen,
      lineTotalSen: l.unitPriceSen * l.quantity,
    })),
    subtotalSen: totals.subtotalSen,
    discountAmountSen: totals.discountSen,
    totalAmountSen: totals.totalSen,
    paymentMethod: cart.paymentMethod,
    amountTenderedSen: totals.tenderedSen,
    changeGivenSen: totals.changeSen,
    approverName: cart.approval?.approverName ?? null,
  };
}

/** Receipt data for a server sale (history reprint). Lines show the IMEI or ticket number as detail. */
export function saleDetailToReceipt(detail: SaleDetail): { shop: ReceiptShopInfo; data: SaleReceiptData } {
  return {
    shop: detail.shop,
    data: {
      kind: "SALE",
      receiptNumber: detail.receiptNumber,
      cashierName: detail.cashierName,
      lines: detail.lines.map((l) => ({
        description: l.description,
        detail: l.imeiOrSerial ?? l.ticketNumber,
        quantity: l.quantity,
        unitPriceSen: l.unitPriceSen,
        lineTotalSen: l.lineTotalSen,
      })),
      subtotalSen: detail.subtotalSen,
      discountAmountSen: detail.discountAmountSen,
      totalAmountSen: detail.totalAmountSen,
      paymentMethod: detail.paymentMethod,
      amountTenderedSen: detail.amountTenderedSen,
      changeGivenSen: detail.changeGivenSen,
    },
  };
}
