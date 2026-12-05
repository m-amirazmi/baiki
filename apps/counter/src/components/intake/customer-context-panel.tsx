import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton, useT } from "@baiki/ui";
import { formatSen, type CustomerLookupResult, type CustomerTicketSummary } from "@baiki/shared";
import { AlertTriangleIcon, PhoneIcon, UserPlusIcon } from "lucide-react";
import { useSession } from "../../lib/session-context";
import type { CustomerLookup } from "../../lib/use-customer-lookup";
import type { HandoffTarget } from "../../lib/whatsapp";
import { OfflineNotice } from "../offline-notice";
import { RepairDetailDrawer } from "../repair-detail-drawer";
import { WhatsappHandoffModal } from "../whatsapp-handoff-modal";
import { CustomerTicketRow } from "./customer-ticket-row";

/** What the counter knows about the number typed in: open tickets first, then visits, notes and recent repairs. */
export function CustomerContextPanel({ lookup }: { lookup: CustomerLookup }) {
  const { t } = useT();
  const { terminal, staff } = useSession();
  const [repairId, setRepairId] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffTarget | null>(null);
  // Same scope as the repair detail endpoint: this outlet's tickets, or any for the owner.
  const viewable = (ticket: CustomerTicketSummary) =>
    staff.role === "OWNER" || ticket.outletId === terminal.outlet.id ? () => setRepairId(ticket.id) : undefined;

  const body = () => {
    if (!lookup.online) return <OfflineNotice>{t("intake.lookupOffline")}</OfflineNotice>;
    if (!lookup.valid) return <EmptyState icon={<PhoneIcon />}>{t("intake.phoneFirstHint")}</EmptyState>;
    if (lookup.isError) return <p role="alert" className="text-sm text-destructive">{t("intake.lookupFailed")}</p>;
    if (!lookup.data) return <Skeleton className="h-48 w-full" />;
    if (!lookup.data.customer) return <NewCustomer />;
    return <KnownCustomer result={lookup.data} viewable={viewable} />;
  };

  return (
    <section aria-label={t("common.customer")} className="flex min-w-0 flex-col gap-4">
      {body()}
      <RepairDetailDrawer repairId={repairId} onClose={() => setRepairId(null)} onHandoff={setHandoff} />
      <WhatsappHandoffModal target={handoff} onOpenChange={(open) => (open ? undefined : setHandoff(null))} />
    </section>
  );
}

function NewCustomer() {
  const { t } = useT();
  return (
    <div data-testid="new-customer" className="afix-accent-bar flex items-center gap-4 border bg-card p-4">
      <UserPlusIcon className="size-8 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <span className="text-sm font-bold uppercase tracking-wider">{t("intake.newCustomer")}</span>
        <span className="text-sm text-muted-foreground">{t("intake.newCustomerHint")}</span>
      </div>
    </div>
  );
}

interface KnownCustomerProps {
  result: CustomerLookupResult;
  viewable: (ticket: CustomerTicketSummary) => (() => void) | undefined;
}

function KnownCustomer({ result, viewable }: KnownCustomerProps) {
  const { t } = useT();
  const notes = result.customer?.notes?.trim();
  return (
    <>
      {result.openTickets.length > 0 ? (
        <Card data-testid="open-tickets" className="border-primary">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4 text-primary" aria-hidden="true" />
              {t("intake.openTicketWarning")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {result.openTickets.map((ticket) => (
                <CustomerTicketRow key={ticket.id} ticket={ticket} onView={viewable(ticket)} />
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <dl className="grid grid-cols-2 border bg-card">
        <div className="flex flex-col gap-1 border-r p-4">
          <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("intake.visits")}</dt>
          <dd data-testid="customer-visits" className="font-mono text-xl font-bold">{result.stats.visits}</dd>
        </div>
        <div className="flex flex-col gap-1 p-4">
          <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("intake.totalSpent")}</dt>
          <dd className="font-mono text-xl font-bold">{formatSen(result.stats.totalSpentSen)}</dd>
        </div>
      </dl>
      {notes ? (
        <div className="flex flex-col gap-1 border bg-card p-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("intake.customerNotes")}</span>
          <p className="whitespace-pre-line text-sm">{notes}</p>
        </div>
      ) : null}
      {result.history.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("intake.recentRepairs")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul data-testid="customer-history" className="flex flex-col divide-y">
              {result.history.map((ticket) => (
                <CustomerTicketRow key={ticket.id} ticket={ticket} onView={viewable(ticket)} />
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
