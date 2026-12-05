import { formatIssueSummary, formatSen } from "@baiki/shared";
import { InfoBadge, useT } from "@baiki/ui";
import { ShieldCheckIcon } from "lucide-react";
import { SignatureThumb } from "./signature-thumb";
import type { IntakeDraft } from "../../lib/intake-draft";

interface SummaryStepProps {
  draft: IntakeDraft;
  deviceLabel: string;
  issueNames: string[];
  techName: string | null;
}

/** Final read-through before CREATE TICKET. The side panel shows the same numbers. */
export function SummaryStep({ draft, deviceLabel, issueNames, techName }: SummaryStepProps) {
  const { t } = useT();
  const rows: [string, string][] = [
    [t("common.device"), deviceLabel],
    [t("common.imei"), draft.imei.trim() || "-"],
    [t("common.issue"), formatIssueSummary(issueNames, draft.reportedIssue)],
    [t("common.customer"), t("intake.customerWithPhone", { name: draft.customerName.trim(), phone: draft.phone })],
    [t("common.technician"), techName ?? t("common.unassigned")],
    [t("common.estimate"), formatSen(draft.estimatedCostSen)],
    [t("common.deposit"), formatSen(draft.depositPaidSen)],
  ];
  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {t("intake.summaryNote")}
      </p>
      {draft.reworkOf ? (
        <InfoBadge
          data-testid="summary-rework-of"
          variant="default"
          className="self-start"
          icon={<ShieldCheckIcon />}
          label="rework"
          value={draft.reworkOf.ticketNumber}
        />
      ) : null}
      <dl className="grid gap-px border bg-border md:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 bg-card p-4 md:last:odd:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-line break-words font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {draft.signature ? (
        <SignatureThumb src={draft.signature} alt={t("intake.signature")} className="h-24 w-48" />
      ) : null}
    </section>
  );
}
