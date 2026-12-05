import { useQuery } from "@tanstack/react-query";
import { Skeleton, useOnlineStatus, useT } from "@baiki/ui";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import type { CatalogRow } from "../../lib/db";
import { OfflineNotice } from "../offline-notice";
import { ResponsiveModal } from "../responsive-modal";

interface CrossBranchStockDrawerProps {
  item: CatalogRow | null;
  onClose: () => void;
}

/** Live stock of one item at every branch. Server-only, so offline shows an explicit notice. */
export function CrossBranchStockDrawer({ item, onClose }: CrossBranchStockDrawerProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const itemId = item?.id ?? "";
  const matrix = useQuery({
    queryKey: ["pos", "cross-branch", itemId],
    queryFn: () => unwrap(api.inventory.stock.get({ query: { itemId, page: 1, pageSize: 1 } })),
    enabled: item !== null && online,
    networkMode: "online",
  });
  const row = matrix.data?.rows[0];
  return (
    <ResponsiveModal
      open={item !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={item?.name ?? t("pos.crossBranch.title")}
      description={t("pos.crossBranch.description")}
    >
      {!online ? (
        <OfflineNotice>{t("pos.crossBranch.offline")}</OfflineNotice>
      ) : matrix.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : matrix.error ? (
        <p role="alert" className="text-sm text-destructive">
          {matrix.error.message}
        </p>
      ) : (
        <ul className="flex flex-col divide-y border">
          {matrix.data?.outlets.map((outlet) => (
            <li key={outlet.id} className="flex items-center justify-between gap-3 p-3" data-testid="branch-stock">
              <span className="min-w-0 truncate">
                <span className="font-mono font-bold">{outlet.code}</span> {outlet.name}
              </span>
              <span className="font-mono text-lg font-bold">{row?.levels.find((l) => l.outletId === outlet.id)?.quantity ?? 0}</span>
            </li>
          ))}
        </ul>
      )}
    </ResponsiveModal>
  );
}
