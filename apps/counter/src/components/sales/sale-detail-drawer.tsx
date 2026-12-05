import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, Skeleton, StatusBadge, ThermalReceipt80mm, useIsPhone, useOnlineStatus, useT } from "@baiki/ui";
import { PrinterIcon, BanIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import { formatDateTime } from "../../lib/format";
import { saleDetailToReceipt } from "../../lib/sale-receipt";
import { OfflineNotice } from "../offline-notice";
import { VoidSaleDialog } from "./void-sale-dialog";

interface SaleDetailDrawerProps {
  saleId: string | null;
  onClose: () => void;
  onVoided: () => void;
}

export function SaleDetailDrawer({ saleId, onClose, onVoided }: SaleDetailDrawerProps) {
  const { t, locale } = useT();
  const isPhone = useIsPhone();
  const online = useOnlineStatus();
  const [voiding, setVoiding] = useState(false);
  const detail = useQuery({
    queryKey: ["sales", "detail", saleId],
    queryFn: () => unwrap(api.sales({ id: saleId ?? "" }).get()),
    enabled: saleId !== null && online,
    networkMode: "online",
  });
  const sale = detail.data;
  const receipt = sale ? saleDetailToReceipt(sale) : null;

  return (
    <Sheet open={saleId !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side={isPhone ? "full" : "right"} className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="font-mono">{sale?.receiptNumber ?? t("sales.detailTitle")}</SheetTitle>
          <SheetDescription>{sale ? formatDateTime(sale.createdAt, locale) : t("sales.loadingDetails")}</SheetDescription>
        </SheetHeader>
        {!online && !sale ? <OfflineNotice>{t("sales.offlineNote")}</OfflineNotice> : null}
        {detail.isPending && online ? <Skeleton className="h-48 w-full" /> : null}
        {detail.error ? (
          <p role="alert" className="text-sm text-destructive">
            {detail.error.message}
          </p>
        ) : null}
        {sale && receipt ? (
          <div className="flex flex-col gap-4">
            <StatusBadge status={sale.status} className="self-start" />
            <ul className="flex flex-col divide-y border">
              {sale.lines.map((line) => (
                <li key={line.id} className="flex justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0">
                    {line.description}
                    {line.imeiOrSerial ?? line.ticketNumber ? (
                      <span className="block font-mono text-xs text-muted-foreground">{line.imeiOrSerial ?? line.ticketNumber}</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-mono">
                    {line.quantity} x {formatSen(line.unitPriceSen)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="font-mono text-lg font-bold">{formatSen(sale.totalAmountSen)}</p>
            {sale.discountApprovedByName ? (
              <p className="text-sm text-muted-foreground">{t("sales.discountApprovedBy", { name: sale.discountApprovedByName })}</p>
            ) : null}
            {sale.status === "VOIDED" ? (
              <p className="text-sm text-muted-foreground">
                {t("sales.voidedBy", { name: sale.voidApprovedByName ?? "-" })}
                {sale.voidReason ? ` · ${t("sales.voidReasonLine", { reason: sale.voidReason })}` : ""}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button type="button" onClick={() => window.print()}>
                <PrinterIcon />
                {t("sales.reprint")}
              </Button>
              <Button type="button" variant="destructive" disabled={!online || sale.status === "VOIDED"} onClick={() => setVoiding(true)}>
                <BanIcon />
                {t("sales.void")}
              </Button>
            </div>
            {!online ? <OfflineNotice>{t("sales.voidOffline")}</OfflineNotice> : null}
            <div className="overflow-x-auto">
              <ThermalReceipt80mm shop={receipt.shop} outletName={sale.outlet.name} createdAt={sale.createdAt} data={receipt.data} />
            </div>
          </div>
        ) : null}
        <VoidSaleDialog saleId={voiding ? saleId : null} onClose={() => setVoiding(false)} onVoided={onVoided} />
      </SheetContent>
    </Sheet>
  );
}
