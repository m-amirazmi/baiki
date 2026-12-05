import { useOnlineStatus } from "../hooks/use-online-status";
import { useT } from "../providers/i18n-provider";
import { StatusChip } from "./status-chip";

export interface ConnectionIndicatorProps {
  /** Pending outbox mutations; shows `SYNCING n` when online with a backlog. */
  pendingCount?: number;
  className?: string;
}

export function ConnectionIndicator({
  pendingCount = 0,
  className,
}: ConnectionIndicatorProps) {
  const { t } = useT();
  const online = useOnlineStatus();
  if (!online) {
    return (
      <StatusChip tone="error" className={className}>
        {t("connection.offline")}
        {pendingCount > 0 ? ` ${pendingCount}` : ""}
      </StatusChip>
    );
  }
  if (pendingCount > 0) {
    return (
      <StatusChip tone="attention" className={className}>
        {t("connection.syncing")} {pendingCount}
      </StatusChip>
    );
  }
  return (
    <StatusChip tone="ok" className={className}>
      {t("connection.online")}
    </StatusChip>
  );
}
