import { LockIcon } from "lucide-react";
import { formatIssueSummary, type TechTicket } from "@baiki/shared";
import { Button, useT } from "@baiki/ui";
import { useTechActions } from "../lib/use-tech-actions";
import { StatusTimeline } from "./status-timeline";
import { TechItemsSection } from "./tech-items-section";
import { TechNotesForm } from "./tech-notes-form";
import { TechPhotos } from "./tech-photos";
import { TechStatusActions } from "./tech-status-actions";

interface Props {
  techToken: string;
  ticket: TechTicket;
  onLock: () => void;
}

/** Technician workbench: ticket summary, notes, status, photos, parts/services and history. Online-only. */
export function TechTicketWorkbench({ techToken, ticket, onLock }: Props) {
  const { t } = useT();
  const actions = useTechActions(techToken);
  return (
    <div data-testid="tech-workbench" className="flex flex-col gap-4">
      <section className="flex flex-col gap-2 border bg-card p-5">
        <p className="font-mono text-xl font-bold">{ticket.ticketNumber}</p>
        <dl className="flex flex-col gap-1 text-sm">
          <dt className="text-muted-foreground">{t("common.device")}</dt>
          <dd className="font-bold">{ticket.deviceLabel}</dd>
          {ticket.imeiOrSerial ? (
            <>
              <dt className="mt-2 text-muted-foreground">{t("common.imei")}</dt>
              <dd className="font-mono font-bold">{ticket.imeiOrSerial}</dd>
            </>
          ) : null}
          {ticket.passcode ? (
            <>
              <dt className="mt-2 text-muted-foreground">{t("tech.passcode")}</dt>
              <dd className="font-mono font-bold">{ticket.passcode}</dd>
            </>
          ) : null}
          <dt className="mt-2 text-muted-foreground">{t("common.issue")}</dt>
          <dd className="whitespace-pre-wrap">{formatIssueSummary(ticket.issues.map((i) => i.name), ticket.reportedIssue)}</dd>
        </dl>
        {ticket.editable ? null : <p className="text-sm text-muted-foreground">{t("tech.readOnly")}</p>}
      </section>
      <TechStatusActions ticket={ticket} actions={actions} />
      <TechNotesForm key={ticket.updatedAt} ticket={ticket} actions={actions} />
      <TechPhotos ticket={ticket} actions={actions} />
      <TechItemsSection techToken={techToken} ticket={ticket} actions={actions} />
      <StatusTimeline logs={ticket.statusLogs} />
      <Button type="button" variant="outline" onClick={onLock}>
        <LockIcon />
        {t("tech.lock")}
      </Button>
    </div>
  );
}
