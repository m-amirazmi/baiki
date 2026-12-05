import type { RepairStatus } from "@baiki/shared";
import { useT } from "@baiki/ui";
import { formatDateTime } from "../lib/format";

interface LogEntry {
  fromStatus: RepairStatus | null;
  toStatus: RepairStatus;
  note: string | null;
  createdAt: string;
}

/** Newest-first list of status changes. Shared by the customer tracker and the technician workbench. */
export function StatusTimeline({ logs }: { logs: LogEntry[] }) {
  const { t, locale } = useT();
  const ordered = [...logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <section data-testid="tracking-timeline" className="flex flex-col gap-3 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.timeline")}</h2>
      <ol className="flex flex-col gap-3 border-l-2 border-primary pl-4">
        {ordered.map((log) => (
          <li key={`${log.toStatus}-${log.createdAt}`} className="flex flex-col">
            <span className="font-bold">{t(`status.${log.toStatus}`)}</span>
            <span className="text-sm text-muted-foreground">{formatDateTime(log.createdAt, locale)}</span>
            {log.note ? <span className="text-sm">{log.note}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
