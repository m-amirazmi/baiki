import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { Button, EmptyState, ThermalReceipt80mm, useT, type ReceiptShopInfo } from "@baiki/ui";
import { PlusIcon, PrinterIcon } from "lucide-react";
import { counterDb } from "../../lib/db";
import { OutboxStateChip } from "../outbox-state-chip";

interface SaleReceiptViewProps {
  clientMutationId: string;
  shop: ReceiptShopInfo;
  onNewSale: () => void;
}

/** Prints from the local outbox row, so it works offline. The server number replaces LOCAL-S-xxxxxx once synced. */
export function SaleReceiptView({ clientMutationId, shop, onNewSale }: SaleReceiptViewProps) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const row = useLiveQuery(() => counterDb.outbox.get(clientMutationId), [clientMutationId]);
  const entry = row?.kind === "SALE" ? row : undefined;
  const synced = entry?.status === "SYNCED";

  useEffect(() => {
    if (!synced) return;
    void queryClient.invalidateQueries({ queryKey: ["pos"] });
    void queryClient.invalidateQueries({ queryKey: ["sales"] });
  }, [synced, queryClient]);

  if (!entry) return <EmptyState>{t("pos.loadingReceipt")}</EmptyState>;
  const { receipt, result } = entry;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6">
      <header className="afix-accent-bar flex flex-col gap-3 border bg-card p-5">
        <h1 className="text-2xl font-extrabold uppercase tracking-tight">{t("pos.saleComplete")}</h1>
        <OutboxStateChip entry={entry} />
        {!synced ? <p className="text-sm text-muted-foreground">{t("pos.savedOnDevice")}</p> : null}
      </header>
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button type="button" onClick={() => window.print()}>
          <PrinterIcon />
          {t("pos.print")}
        </Button>
        <Button type="button" variant="outline" data-testid="new-sale" onClick={onNewSale}>
          <PlusIcon />
          {t("pos.newSale")}
        </Button>
      </div>
      <div className="overflow-x-auto">
        <ThermalReceipt80mm
          shop={shop}
          outletName={receipt.outletName}
          createdAt={new Date(entry.createdAt)}
          pendingSync={!synced}
          data={{
            kind: "SALE",
            receiptNumber: result?.receiptNumber ?? entry.provisionalNumber,
            cashierName: receipt.cashierName,
            lines: receipt.lines,
            subtotalSen: receipt.subtotalSen,
            discountAmountSen: receipt.discountAmountSen,
            totalAmountSen: receipt.totalAmountSen,
            paymentMethod: receipt.paymentMethod,
            amountTenderedSen: receipt.amountTenderedSen,
            changeGivenSen: receipt.changeGivenSen,
          }}
        />
      </div>
    </div>
  );
}
