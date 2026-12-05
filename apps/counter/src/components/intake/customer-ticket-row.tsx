import { Button, StatusBadge, useT } from "@baiki/ui";
import type { CustomerTicketSummary } from "@baiki/shared";
import { formatDate } from "../../lib/format";

interface CustomerTicketRowProps {
  ticket: CustomerTicketSummary;
  /** Opens the repair drawer; omitted when the ticket is outside this terminal's scope. */
  onView?: () => void;
}

/** One ticket from a customer's history: number, device, outlet, date, status. Summaries only, no money. */
export function CustomerTicketRow({ ticket, onView }: CustomerTicketRowProps) {
  const { t, locale } = useT();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold">{ticket.ticketNumber}</span>
          <StatusBadge status={ticket.status} />
        </span>
        <span className="truncate text-sm font-semibold">{ticket.deviceLabel}</span>
        <span className="text-xs text-muted-foreground">
          {ticket.outletName} · {formatDate(ticket.completedAt ?? ticket.createdAt, locale)}
        </span>
      </div>
      {onView ? (
        <Button type="button" variant="outline" onClick={onView}>
          {t("intake.viewTicket")}
        </Button>
      ) : null}
    </li>
  );
}
