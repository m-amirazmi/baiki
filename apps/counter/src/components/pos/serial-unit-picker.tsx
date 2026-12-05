import { useQuery } from "@tanstack/react-query";
import { EmptyState, SelectableTile, Skeleton, useOnlineStatus, useT } from "@baiki/ui";
import { SmartphoneIcon } from "lucide-react";
import { api } from "../../lib/api";
import { unwrap } from "../../lib/api-error";
import type { CatalogRow } from "../../lib/db";
import { OfflineNotice } from "../offline-notice";
import { ResponsiveModal } from "../responsive-modal";

interface SerialUnitPickerProps {
  item: CatalogRow | null;
  /** Unit ids already in the cart. */
  excludeIds: ReadonlySet<string>;
  onPick: (item: CatalogRow, unit: { id: string; imeiOrSerial: string }) => void;
  onClose: () => void;
}

/** Online-only: IN_STOCK units of one serialized item at this branch. */
export function SerialUnitPicker({ item, excludeIds, onPick, onClose }: SerialUnitPickerProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  const itemId = item?.id ?? "";
  const units = useQuery({
    queryKey: ["pos", "units", itemId],
    queryFn: () => unwrap(api.inventory.units.get({ query: { itemId } })),
    enabled: item !== null && online,
    networkMode: "online",
  });
  const available = units.data?.filter((unit) => !excludeIds.has(unit.id)) ?? [];
  return (
    <ResponsiveModal
      open={item !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={item ? `${t("pos.serial.pick")}: ${item.name}` : t("pos.serial.pick")}
      description={t("pos.serial.description")}
    >
      {!online ? (
        <OfflineNotice>{t("pos.serial.offline")}</OfflineNotice>
      ) : units.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : available.length === 0 ? (
        <EmptyState>{t("pos.serial.none")}</EmptyState>
      ) : (
        <div className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto">
          {available.map((unit) => (
            <SelectableTile
              key={unit.id}
              icon={<SmartphoneIcon />}
              title={<span className="font-mono">{unit.imeiOrSerial}</span>}
              onClick={() => item && onPick(item, unit)}
            />
          ))}
        </div>
      )}
    </ResponsiveModal>
  );
}
