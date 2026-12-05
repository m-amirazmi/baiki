import { useState } from "react";
import { Button, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger, useT } from "@baiki/ui";
import { ArrowLeftRightIcon, PackagePlusIcon, SlidersHorizontalIcon } from "lucide-react";
import { MovementLedgerPanel } from "../components/inventory/movement-ledger-panel";
import { StockAdjustmentModal } from "../components/inventory/stock-adjustment-modal";
import { StockInModal } from "../components/inventory/stock-in-modal";
import { StockMatrixPanel } from "../components/inventory/stock-matrix-panel";
import { TransferStockModal } from "../components/inventory/transfer-stock-modal";

type Dialog = "STOCK_IN" | "TRANSFER" | "ADJUST" | null;

export function InventoryPage() {
  const { t } = useT();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = (open: boolean) => (open ? undefined : setDialog(null));
  return (
    <>
      <PageHeader
        eyebrow={t("inv.eyebrow")}
        title={t("inv.title")}
        description={t("inv.description")}
        actions={
          <>
            <Button type="button" onClick={() => setDialog("STOCK_IN")}>
              <PackagePlusIcon />
              {t("inv.stockIn")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setDialog("TRANSFER")}>
              <ArrowLeftRightIcon />
              {t("inv.transfer")}
            </Button>
            <Button type="button" variant="outline" onClick={() => setDialog("ADJUST")}>
              <SlidersHorizontalIcon />
              {t("inv.adjust")}
            </Button>
          </>
        }
      />
      <Tabs defaultValue="matrix">
        <TabsList>
          <TabsTrigger value="matrix">{t("inv.tabMatrix")}</TabsTrigger>
          <TabsTrigger value="ledger">{t("inv.tabLedger")}</TabsTrigger>
        </TabsList>
        <TabsContent value="matrix">
          <StockMatrixPanel />
        </TabsContent>
        <TabsContent value="ledger">
          <MovementLedgerPanel />
        </TabsContent>
      </Tabs>
      <StockInModal open={dialog === "STOCK_IN"} onOpenChange={close} />
      <TransferStockModal open={dialog === "TRANSFER"} onOpenChange={close} />
      <StockAdjustmentModal open={dialog === "ADJUST"} onOpenChange={close} />
    </>
  );
}
