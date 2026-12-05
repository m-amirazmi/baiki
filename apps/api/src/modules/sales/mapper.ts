import type { SaleDetail, SaleLine, SaleListItem } from "@baiki/shared";
import type { outlets, sales, shopSettings } from "@baiki/db/schema";

type SaleRow = typeof sales.$inferSelect;
type OutletRow = typeof outlets.$inferSelect;

export interface CustomerRef {
  id: string;
  name: string;
  phone: string;
}

export const DEFAULT_SHOP: SaleDetail["shop"] = {
  shopName: "AfixGadget",
  ssmNumber: null,
  phone: null,
  receiptHeader: null,
  receiptFooter: null,
  currency: "MYR",
};

export function toShop(s: typeof shopSettings.$inferSelect | undefined): SaleDetail["shop"] {
  if (!s) return DEFAULT_SHOP;
  return {
    shopName: s.shopName,
    ssmNumber: s.ssmNumber,
    phone: s.phone,
    receiptHeader: s.receiptHeader,
    receiptFooter: s.receiptFooter,
    currency: s.currency,
  };
}

export function toListItem(
  s: SaleRow,
  outlet: Pick<OutletRow, "code" | "name">,
  customer: CustomerRef | null,
  cashierName: string,
  lineCount: number,
): SaleListItem {
  return {
    id: s.id,
    receiptNumber: s.receiptNumber,
    outletId: s.outletId,
    outletCode: outlet.code,
    outletName: outlet.name,
    customer,
    subtotalSen: s.subtotalSen,
    discountAmountSen: s.discountAmountSen,
    totalAmountSen: s.totalAmountSen,
    paymentMethod: s.paymentMethod,
    status: s.status,
    cashierId: s.cashierId,
    cashierName,
    lineCount,
    createdAt: s.createdAt.toISOString(),
    voidedAt: s.voidedAt ? s.voidedAt.toISOString() : null,
  };
}

export interface DetailExtras {
  outlet: OutletRow;
  customer: CustomerRef | null;
  cashierName: string;
  discountApproverName: string | null;
  voidApproverName: string | null;
  lines: SaleLine[];
  shop: SaleDetail["shop"];
}

export function toDetail(s: SaleRow, x: DetailExtras): SaleDetail {
  return {
    ...toListItem(s, x.outlet, x.customer, x.cashierName, x.lines.length),
    clientMutationId: s.clientMutationId,
    amountTenderedSen: s.amountTenderedSen,
    changeGivenSen: s.changeGivenSen,
    discountApprovedById: s.discountApprovedById,
    discountApprovedByName: x.discountApproverName,
    voidReason: s.voidReason,
    voidApprovedById: s.voidApprovedById,
    voidApprovedByName: x.voidApproverName,
    lines: x.lines,
    outlet: { code: x.outlet.code, name: x.outlet.name, address: x.outlet.address, phone: x.outlet.phone },
    shop: x.shop,
  };
}
