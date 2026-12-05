import type { CategoryTree, KnownDevice, RepairStats, CounterTechnicianDto } from "@baiki/shared";
import { deviceLabel, issueNames, type IntakeDraft, type IntakeStepKey } from "../../lib/intake-draft";
import type { CustomerLookup } from "../../lib/use-customer-lookup";
import { BrandModelStep } from "./brand-model-step";
import { CustomerStep } from "./customer-step";
import { DeviceTypeStep } from "./device-type-step";
import { IssueStep } from "./issue-step";
import { SummaryStep } from "./summary-step";
import { TermsSignatureStep } from "./terms-signature-step";

interface IntakeStepBodyProps {
  step: IntakeStepKey;
  draft: IntakeDraft;
  onChange: (patch: Partial<IntakeDraft>) => void;
  tree: CategoryTree[];
  stats?: RepairStats;
  lookup: CustomerLookup;
  technicians: CounterTechnicianDto[];
  onPickKnown: (device: KnownDevice) => void;
  onReviewTerms: () => void;
}

/** The form for the current intake step. */
export function IntakeStepBody({
  step,
  draft,
  onChange,
  tree,
  stats,
  lookup,
  technicians,
  onPickKnown,
  onReviewTerms,
}: IntakeStepBodyProps) {
  switch (step) {
    case "customer":
      return <CustomerStep draft={draft} onChange={onChange} lookup={lookup} />;
    case "device":
      return (
        <DeviceTypeStep
          tree={tree}
          stats={stats}
          draft={draft}
          onChange={onChange}
          knownDevices={lookup.data?.devices ?? []}
          onPickKnown={onPickKnown}
        />
      );
    case "model":
      return <BrandModelStep tree={tree} stats={stats} draft={draft} onChange={onChange} />;
    case "issue":
      return <IssueStep tree={tree} draft={draft} onChange={onChange} />;
    case "terms":
      return <TermsSignatureStep draft={draft} onChange={onChange} technicians={technicians} onReviewTerms={onReviewTerms} />;
    case "summary":
      return (
        <SummaryStep
          draft={draft}
          deviceLabel={deviceLabel(tree, draft)}
          issueNames={issueNames(tree, draft)}
          techName={technicians.find((item) => item.id === draft.techId)?.name ?? null}
        />
      );
  }
}
