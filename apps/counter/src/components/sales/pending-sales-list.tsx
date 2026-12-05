import { useT } from "@baiki/ui";
import { formatSen } from "@baiki/shared";
import { formatDateTime } from "../../lib/format";
import { useOutboxEntries } from "../../lib/use-outbox";
import { OutboxStateChip } from "../outbox-state-chip";

/** Sales on this device the server has not confirmed. FAILED rows stay here: the customer already paid. */
export function PendingSalesList() {
  const { t, locale } = useT();
  const pending = useOutboxEntries().filter((e) => e.kind === "SALE" && e.status !== "SYNCED");
  if (pending.length === 0) return null;
  return (
    <section data-testid="pending-sales" className="flex flex-col gap-3 border bg-card p-4">
      <h2 className="text-sm font-bold uppercase tracking-wider">{t("sales.pendingTitle")}</h2>
      <ul className="flex flex-col divide-y">
        {pending.map((entry) =>
          entry.kind === "SALE" ? (
            <li key={entry.clientMutationId} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold">{entry.provisionalNumber}</span>
                <span className="font-mono">{formatSen(entry.receipt.totalAmountSen)}</span>
              </div>
              <span className="text-xs text-muted-foreground">{formatDateTime(entry.createdAt, locale)}</span>
              <OutboxStateChip entry={entry} />
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}
