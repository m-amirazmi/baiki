import { Button, StatusChip, useT, type StatusTone } from "@baiki/ui";
import { RotateCcwIcon } from "lucide-react";
import type { OutboxEntry, OutboxStatus } from "../lib/db";
import { errorKey } from "../lib/error-keys";
import { dropReworkLink, processOutbox, restampStaff, retryEntry } from "../lib/outbox";
import { canDropReworkLink, isManuallyRetryable } from "../lib/outbox-policy";
import { useSession } from "../lib/session-context";
import { useStaffName } from "../lib/use-staff-name";

const TONES: Record<OutboxStatus, StatusTone> = {
  QUEUED: "attention",
  SYNCING: "attention",
  SYNCED: "ok",
  FAILED: "error",
};

/**
 * QUEUED / SYNCING / SYNCED / FAILED, translated failure cause, retry, "submit as a new repair" for a refused
 * warranty rework, and "sync as me" for another cashier's rows.
 */
export function OutboxStateChip({ entry }: { entry: OutboxEntry }) {
  const { t } = useT();
  const { staff } = useSession();
  const owner = useStaffName(entry);
  const waiting = entry.status === "QUEUED" && entry.staffId !== null && entry.staffId !== staff.id;
  const canTakeOver = waiting && (staff.role === "OWNER" || staff.role === "OUTLET_MANAGER");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <StatusChip tone={TONES[entry.status]}>
        <span data-testid="outbox-state" data-state={entry.status}>
          {t(`outbox.${entry.status}`)}
        </span>
      </StatusChip>
      {entry.errorCode ? (
        <span className="text-sm text-muted-foreground">{t(errorKey(entry.errorCode))}</span>
      ) : entry.error ? (
        <span className="text-sm text-muted-foreground">{entry.error}</span>
      ) : null}
      {waiting ? <span className="text-sm text-muted-foreground">{t("outbox.waitingForStaff", { name: owner })}</span> : null}
      {entry.status === "FAILED" && isManuallyRetryable(entry.errorCode) ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryEntry(entry.clientMutationId).then(() => processOutbox(staff.id))}
        >
          <RotateCcwIcon />
          {t("common.retry")}
        </Button>
      ) : null}
      {canDropReworkLink(entry) ? (
        <Button
          type="button"
          variant="outline"
          data-testid="submit-without-rework"
          onClick={() => void dropReworkLink(entry.clientMutationId).then(() => processOutbox(staff.id))}
        >
          <RotateCcwIcon />
          {t("outbox.submitWithoutRework")}
        </Button>
      ) : null}
      {canTakeOver ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => void restampStaff(entry.clientMutationId, staff.id).then(() => processOutbox(staff.id))}
        >
          {t("outbox.syncAsMe")}
        </Button>
      ) : null}
    </div>
  );
}
