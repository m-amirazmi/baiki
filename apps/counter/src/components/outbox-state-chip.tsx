import { Button, StatusChip, useT, type StatusTone } from "@baiki/ui";
import { RotateCcwIcon } from "lucide-react";
import type { OutboxEntry, OutboxStatus } from "../lib/db";
import { processOutbox, retryEntry } from "../lib/outbox";

const TONES: Record<OutboxStatus, StatusTone> = {
  QUEUED: "attention",
  SYNCING: "attention",
  SYNCED: "ok",
  FAILED: "error",
};

/** QUEUED / SYNCING / SYNCED / FAILED with a retry action for failed rows. */
export function OutboxStateChip({ entry }: { entry: OutboxEntry }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <StatusChip tone={TONES[entry.status]}>
        <span data-testid="outbox-state" data-state={entry.status}>
          {t(`outbox.${entry.status}`)}
        </span>
      </StatusChip>
      {entry.error ? <span className="text-sm text-muted-foreground">{entry.error}</span> : null}
      {entry.status === "FAILED" ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryEntry(entry.clientMutationId).then(() => processOutbox())}
        >
          <RotateCcwIcon />
          {t("common.retry")}
        </Button>
      ) : null}
    </div>
  );
}
