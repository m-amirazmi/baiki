import { Link, useRouterState } from "@tanstack/react-router";
import { Button, cn, useT } from "@baiki/ui";
import { ClipboardListIcon } from "lucide-react";
import { useUnsyncedSaleCount } from "../../lib/use-outbox";
import { TOPBAR_SLOT, topbarControl, topbarUnderline, topbarUnderlineActive } from "./topbar-control";

/** Records (sales + repair history). Icon-only below xl; carries the unsynced-sales count. */
export function RecordsButton() {
  const { t } = useT();
  const unsyncedSales = useUnsyncedSaleCount();
  const active = useRouterState({ select: (s) => s.location.pathname.startsWith("/records") });
  return (
    <Button
      asChild
      variant="ghost"
      data-slot={TOPBAR_SLOT}
      className={cn(
        topbarControl,
        topbarUnderline.header,
        "max-xl:w-(--nav-control-h) max-xl:px-0",
        active ? cn("text-foreground", topbarUnderlineActive) : "text-muted-foreground",
      )}
    >
      <Link to="/records" aria-label={t("nav.records")} aria-current={active ? "page" : undefined}>
        <ClipboardListIcon />
        <span className="max-xl:hidden">{t("nav.records")}</span>
        {unsyncedSales > 0 ? (
          <span
            data-testid="unsynced-sales"
            className="absolute top-0 right-0 bg-destructive px-1 font-mono text-xs font-bold text-destructive-foreground"
          >
            {unsyncedSales}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
