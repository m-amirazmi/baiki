import { formatSen } from "@baiki/shared";
import type { IntakeDraft } from "../../lib/intake-draft";

interface SummaryStepProps {
  draft: IntakeDraft;
  deviceLabel: string;
  techName: string | null;
}

/** Final read-through before CREATE TICKET. The side panel shows the same numbers. */
export function SummaryStep({ draft, deviceLabel, techName }: SummaryStepProps) {
  const rows: [string, string][] = [
    ["Device", deviceLabel],
    ["IMEI / serial", draft.imei.trim() || "-"],
    ["Issue", draft.reportedIssue.trim()],
    ["Customer", `${draft.customerName.trim()} (+${draft.phone})`],
    ["Technician", techName ?? "Unassigned"],
    ["Estimate", formatSen(draft.estimatedCostSen)],
    ["Deposit", formatSen(draft.depositPaidSen)],
  ];
  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Check the details with the customer. The ticket is saved on this device first and synced when online.
      </p>
      <dl className="grid gap-px border bg-border md:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 bg-card p-4">
            <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-line break-words font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {draft.signature ? (
        <img src={draft.signature} alt="Customer signature" className="h-24 w-48 border bg-white object-contain" />
      ) : null}
    </section>
  );
}
