import { useState, type ReactNode } from "react";
import {
  Button,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  SummaryPanel,
  useMediaQuery,
  useT,
  type SummaryRow,
} from "@baiki/ui";
import { ChevronUpIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";

interface IntakeSummaryPanelProps {
  rows: SummaryRow[];
  estimateSen: number;
  depositSen: number;
  footer?: ReactNode;
}

/** Fixed right column on desktop (>= 1280px); a bottom-sheet with a summary bar below that. */
export function IntakeSummaryPanel({ rows, estimateSen, depositSen, footer }: IntakeSummaryPanelProps) {
  const { t } = useT();
  const desktop = useMediaQuery("(min-width: 1280px)");
  const [open, setOpen] = useState(false);
  const panel = (className?: string) => (
    <SummaryPanel
      title={t("intake.reviewTitle")}
      rows={rows}
      total={{ label: t("intake.balanceDue"), value: formatSen(Math.max(estimateSen - depositSen, 0)) }}
      footer={footer}
      className={className}
    />
  );

  if (desktop) return panel("sticky top-4");
  return (
    <>
      <div className="flex items-center justify-between gap-3 border bg-card p-3">
        <span className="font-mono text-sm font-semibold">
          {t("intake.balance", { amount: formatSen(Math.max(estimateSen - depositSen, 0)) })}
        </span>
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <ChevronUpIcon />
          {t("intake.review")}
        </Button>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerTitle className="sr-only">{t("intake.reviewTitle")}</DrawerTitle>
          <DrawerDescription className="sr-only">{t("intake.reviewDescription")}</DrawerDescription>
          <div className="overflow-y-auto p-4">{panel("border-0")}</div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
