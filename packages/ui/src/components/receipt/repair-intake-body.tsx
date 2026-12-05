import { QRCodeSVG } from "qrcode.react";
import { formatIssueSummary, formatSen } from "@baiki/shared";
import { useT } from "../../providers/i18n-provider";
import { ReceiptRow, ReceiptRule } from "./receipt-row";
import type { RepairIntakeReceiptData } from "./types";

export function RepairIntakeBody({ data }: { data: RepairIntakeReceiptData }) {
  const { t } = useT();
  return (
    <>
      <p className="text-center font-bold uppercase">{t("receipt.repairIntake")}</p>
      <ReceiptRow label={t("receipt.ticket")} value={data.ticketNumber} bold />
      {data.reworkOfTicketNumber ? (
        <div data-testid="receipt-rework-of">
          <ReceiptRow label={t("receipt.reworkOf")} value={data.reworkOfTicketNumber} />
        </div>
      ) : null}
      <ReceiptRule />
      <ReceiptRow label={t("receipt.customer")} value={data.customerName} />
      <ReceiptRow label={t("receipt.phone")} value={data.customerPhone} />
      <ReceiptRow label={t("receipt.device")} value={data.deviceLabel} />
      {data.imeiOrSerial ? <ReceiptRow label={t("receipt.imei")} value={data.imeiOrSerial} /> : null}
      <p className="mt-1">{t("receipt.issue", { issue: formatIssueSummary(data.issueNames ?? [], data.reportedIssue) })}</p>
      <ReceiptRule />
      <ReceiptRow label={t("receipt.estimate")} value={formatSen(data.estimatedCostSen)} />
      <ReceiptRow label={t("receipt.deposit")} value={formatSen(data.depositPaidSen)} />
      <ReceiptRule />
      <div className="flex flex-col items-center gap-1">
        <div data-testid="tracking-qr" data-tracking-url={data.trackingUrl}>
          <QRCodeSVG value={data.trackingUrl} size={120} marginSize={1} />
        </div>
        <p className="text-center">{t("receipt.scanToTrack")}</p>
      </div>
      <ReceiptRule />
      <p className="whitespace-pre-line text-[10px] leading-tight">{data.tncSnapshot}</p>
      {data.signatureDataUrl ? (
        <div className="mt-2">
          <img src={data.signatureDataUrl} alt={t("receipt.signature")} className="h-16 w-full border object-contain" />
          <p className="text-center text-[10px]">{t("receipt.signature")}</p>
        </div>
      ) : null}
    </>
  );
}
