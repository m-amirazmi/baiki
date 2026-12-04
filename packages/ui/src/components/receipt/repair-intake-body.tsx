import { QRCodeSVG } from "qrcode.react";
import { formatSen } from "@baiki/shared";
import { ReceiptRow, ReceiptRule } from "./receipt-row";
import type { RepairIntakeReceiptData } from "./types";

export function RepairIntakeBody({ data }: { data: RepairIntakeReceiptData }) {
  return (
    <>
      <p className="text-center font-bold">REPAIR INTAKE</p>
      <ReceiptRow label="Ticket" value={data.ticketNumber} bold />
      <ReceiptRule />
      <ReceiptRow label="Customer" value={data.customerName} />
      <ReceiptRow label="Phone" value={data.customerPhone} />
      <ReceiptRow label="Device" value={data.deviceLabel} />
      {data.imeiOrSerial ? <ReceiptRow label="IMEI/SN" value={data.imeiOrSerial} /> : null}
      <p className="mt-1">Issue: {data.reportedIssue}</p>
      <ReceiptRule />
      <ReceiptRow label="Estimate" value={formatSen(data.estimatedCostSen)} />
      <ReceiptRow label="Deposit" value={formatSen(data.depositPaidSen)} />
      <ReceiptRule />
      <div className="flex flex-col items-center gap-1">
        <QRCodeSVG value={data.trackingUrl} size={120} marginSize={1} />
        <p className="text-center">Scan to track your repair</p>
      </div>
      <ReceiptRule />
      <p className="whitespace-pre-line text-[10px] leading-tight">{data.tncSnapshot}</p>
      {data.signatureDataUrl ? (
        <div className="mt-2">
          <img src={data.signatureDataUrl} alt="Customer signature" className="h-16 w-full border object-contain" />
          <p className="text-center text-[10px]">Customer signature</p>
        </div>
      ) : null}
    </>
  );
}
