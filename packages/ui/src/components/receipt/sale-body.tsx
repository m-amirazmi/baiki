import { formatSen } from "@baiki/shared";
import { useT } from "../../providers/i18n-provider";
import { ReceiptRow, ReceiptRule } from "./receipt-row";
import type { SaleReceiptData } from "./types";

export function SaleBody({ data }: { data: SaleReceiptData }) {
  const { t } = useT();
  return (
    <>
      <p className="text-center font-bold uppercase">{t("receipt.salesReceipt")}</p>
      <ReceiptRow label={t("receipt.receiptNo")} value={data.receiptNumber} bold />
      <ReceiptRow label={t("receipt.cashier")} value={data.cashierName} />
      <ReceiptRule />
      {data.lines.map((line, index) => (
        <div key={index} className="mb-1">
          <p>{line.description}</p>
          {line.detail ? <p>{line.detail}</p> : null}
          <ReceiptRow
            label={`${line.quantity} x ${formatSen(line.unitPriceSen, { symbol: false })}`}
            value={formatSen(line.lineTotalSen, { symbol: false })}
          />
        </div>
      ))}
      <ReceiptRule />
      <ReceiptRow label={t("receipt.subtotal")} value={formatSen(data.subtotalSen)} />
      {data.discountAmountSen > 0 ? (
        <ReceiptRow label={t("receipt.discount")} value={`-${formatSen(data.discountAmountSen)}`} />
      ) : null}
      <ReceiptRow label={<span className="uppercase">{t("receipt.total")}</span>} value={formatSen(data.totalAmountSen)} bold />
      <ReceiptRule />
      <ReceiptRow label={t("receipt.payment")} value={t(`payment.${data.paymentMethod}`)} />
      <ReceiptRow label={t("receipt.tendered")} value={formatSen(data.amountTenderedSen)} />
      <ReceiptRow label={t("receipt.change")} value={formatSen(data.changeGivenSen)} />
    </>
  );
}
