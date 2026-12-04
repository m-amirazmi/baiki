import { formatSen } from "@baiki/shared";
import { ReceiptRow, ReceiptRule } from "./receipt-row";
import type { SaleReceiptData } from "./types";

export function SaleBody({ data }: { data: SaleReceiptData }) {
  return (
    <>
      <p className="text-center font-bold">SALES RECEIPT</p>
      <ReceiptRow label="Receipt" value={data.receiptNumber} bold />
      <ReceiptRow label="Cashier" value={data.cashierName} />
      <ReceiptRule />
      {data.lines.map((line, index) => (
        <div key={index} className="mb-1">
          <p>{line.description}</p>
          <ReceiptRow
            label={`${line.quantity} x ${formatSen(line.unitPriceSen, { symbol: false })}`}
            value={formatSen(line.lineTotalSen, { symbol: false })}
          />
        </div>
      ))}
      <ReceiptRule />
      <ReceiptRow label="Subtotal" value={formatSen(data.subtotalSen)} />
      {data.discountAmountSen > 0 ? (
        <ReceiptRow label="Discount" value={`-${formatSen(data.discountAmountSen)}`} />
      ) : null}
      <ReceiptRow label="TOTAL" value={formatSen(data.totalAmountSen)} bold />
      <ReceiptRule />
      <ReceiptRow label="Payment" value={data.paymentMethod.replaceAll("_", " ")} />
      <ReceiptRow label="Tendered" value={formatSen(data.amountTenderedSen)} />
      <ReceiptRow label="Change" value={formatSen(data.changeGivenSen)} />
    </>
  );
}
