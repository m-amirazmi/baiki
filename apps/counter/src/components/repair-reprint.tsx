import { Button, ThermalReceipt80mm, useT } from "@baiki/ui";
import type { RepairDetail } from "@baiki/shared";
import { PrinterIcon } from "lucide-react";
import { repairDetailToReceipt } from "../lib/repair-receipt";
import { useShopSettings } from "../lib/queries";

/** Reprint button plus the 80mm copy preview, built from the server ticket so any terminal of the branch can reprint. */
export function RepairReprint({ repair }: { repair: RepairDetail }) {
  const { t } = useT();
  const shop = useShopSettings();
  if (!shop.data) return null;
  return (
    <>
      <Button type="button" className="print:hidden" onClick={() => window.print()}>
        <PrinterIcon />
        {t("repairs.reprint")}
      </Button>
      <div className="overflow-x-auto">
        <ThermalReceipt80mm
          copy
          shop={shop.data}
          outletName={repair.outletName}
          createdAt={repair.createdAt}
          data={repairDetailToReceipt(repair)}
        />
      </div>
    </>
  );
}
