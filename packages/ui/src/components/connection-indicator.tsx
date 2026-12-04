import { useOnlineStatus } from "../hooks/use-online-status";
import { StatusChip } from "./status-chip";

export interface ConnectionIndicatorProps {
  /** Pending outbox mutations; shows `SYNCING n` when online with a backlog. */
  pendingCount?: number;
  labels?: { online: string; offline: string; syncing: string };
  className?: string;
}

const defaultLabels = { online: "ONLINE", offline: "OFFLINE", syncing: "SYNCING" };

export function ConnectionIndicator({
  pendingCount = 0,
  labels = defaultLabels,
  className,
}: ConnectionIndicatorProps) {
  const online = useOnlineStatus();
  if (!online) {
    return (
      <StatusChip tone="error" className={className}>
        {labels.offline}
        {pendingCount > 0 ? ` ${pendingCount}` : ""}
      </StatusChip>
    );
  }
  if (pendingCount > 0) {
    return (
      <StatusChip tone="attention" className={className}>
        {labels.syncing} {pendingCount}
      </StatusChip>
    );
  }
  return (
    <StatusChip tone="ok" className={className}>
      {labels.online}
    </StatusChip>
  );
}
