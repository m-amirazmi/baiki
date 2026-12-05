import { cn, useOnlineStatus, useT } from "@baiki/ui";

/** Connection status as a single dot (green online, yellow syncing, red offline); the text is for screen readers and hover. */
export function ConnectionDot({ pendingCount }: { pendingCount: number }) {
  const { t } = useT();
  const online = useOnlineStatus();
  const tone = !online ? "bg-destructive" : pendingCount > 0 ? "bg-ring" : "bg-success";
  const label = !online
    ? `${t("connection.offline")}${pendingCount > 0 ? ` ${pendingCount}` : ""}`
    : pendingCount > 0
      ? `${t("connection.syncing")} ${pendingCount}`
      : t("connection.online");
  return (
    <span data-testid="connection-dot" data-state={!online ? "OFFLINE" : pendingCount > 0 ? "SYNCING" : "ONLINE"} title={label} className="inline-flex shrink-0 items-center">
      <span aria-hidden="true" className={cn("size-2.5", tone, !online && "animate-pulse")} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
