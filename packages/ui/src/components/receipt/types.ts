import type { PaymentMethod } from "@baiki/shared";

export interface ReceiptShopInfo {
  shopName: string;
  ssmNumber?: string | null;
  phone?: string | null;
  receiptHeader?: string | null;
  receiptFooter?: string | null;
}

export interface RepairIntakeReceiptData {
  kind: "REPAIR_INTAKE";
  /** Provisional local number until the server assigns the R-YYMM-XXXX number. */
  ticketNumber: string;
  customerName: string;
  customerPhone: string;
  deviceLabel: string;
  imeiOrSerial?: string | null;
  reportedIssue: string;
  /** Picked predefined issues, printed before the free-text detail. */
  issueNames?: string[];
  estimatedCostSen: number;
  depositPaidSen: number;
  /** Full URL encoded in the QR, e.g. `${VITE_TRACKER_URL}/r/${trackingToken}`. */
  trackingUrl: string;
  /** Frozen shop_settings.tncContent. */
  tncSnapshot: string;
  signatureDataUrl?: string | null;
  /** Ticket number this repair reworks under warranty. */
  reworkOfTicketNumber?: string | null;
}

export interface SaleReceiptLine {
  description: string;
  quantity: number;
  unitPriceSen: number;
  lineTotalSen: number;
  /** Printed under the description, e.g. an IMEI or a repair ticket number. */
  detail?: string | null;
}

export interface SaleReceiptData {
  kind: "SALE";
  /** Provisional local number until the server assigns the S-YYMM-XXXX number. */
  receiptNumber: string;
  cashierName: string;
  lines: SaleReceiptLine[];
  subtotalSen: number;
  discountAmountSen: number;
  totalAmountSen: number;
  paymentMethod: PaymentMethod;
  amountTenderedSen: number;
  changeGivenSen: number;
}

export type ReceiptData = RepairIntakeReceiptData | SaleReceiptData;
