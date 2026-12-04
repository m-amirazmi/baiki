import { cn } from "../lib/utils";
import { BrandLogo } from "./brand-logo";
import { RepairIntakeBody } from "./receipt/repair-intake-body";
import { ReceiptRule } from "./receipt/receipt-row";
import { SaleBody } from "./receipt/sale-body";
import type { ReceiptData, ReceiptShopInfo } from "./receipt/types";

export type * from "./receipt/types";

export interface ThermalReceipt80mmProps {
  shop: ReceiptShopInfo;
  outletName: string;
  /** ISO string or Date. Rendered in local time, so offline receipts print from local data. */
  createdAt: Date | string;
  data: ReceiptData;
  /** Shows the PENDING SYNC mark for outbox items the server has not confirmed yet. */
  pendingSync?: boolean;
  className?: string;
}

/**
 * 80mm thermal receipt. `data-print="receipt-80mm"` is the only element
 * visible under `@media print` (see globals.css). The paper is theme-independent.
 */
export function ThermalReceipt80mm({
  shop,
  outletName,
  createdAt,
  data,
  pendingSync = false,
  className,
}: ThermalReceipt80mmProps) {
  const date = new Date(createdAt);
  return (
    <div
      data-print="receipt-80mm"
      className={cn("w-[80mm] bg-white p-[2mm] font-mono text-xs leading-snug tracking-normal text-black", className)}
    >
      <div className="text-center">
        <BrandLogo variant="black" alt={shop.shopName} className="mx-auto mb-1 h-12" />
        <p className="text-base font-bold">{shop.shopName}</p>
        <p>{outletName}</p>
        {shop.ssmNumber ? <p>SSM {shop.ssmNumber}</p> : null}
        {shop.phone ? <p>Tel {shop.phone}</p> : null}
        {shop.receiptHeader ? <p className="whitespace-pre-line">{shop.receiptHeader}</p> : null}
        <p>{date.toLocaleString("en-MY")}</p>
      </div>
      {pendingSync ? (
        <p className="my-2 border border-current py-1 text-center font-bold">PENDING SYNC</p>
      ) : null}
      <ReceiptRule />
      {data.kind === "REPAIR_INTAKE" ? <RepairIntakeBody data={data} /> : <SaleBody data={data} />}
      <ReceiptRule />
      <p className="whitespace-pre-line text-center">{shop.receiptFooter ?? "Thank you"}</p>
    </div>
  );
}
