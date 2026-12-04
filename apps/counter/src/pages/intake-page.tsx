import { useCallback, useMemo, useRef, useState } from "react";
import { Button, PageHeader, Skeleton, StepperTabs, StickyFooterNav } from "@baiki/ui";
import { formatSen } from "@baiki/shared";
import { BrandModelStep } from "../components/intake/brand-model-step";
import { CustomerStep } from "../components/intake/customer-step";
import { DeviceTypeStep } from "../components/intake/device-type-step";
import { IntakeReceiptView } from "../components/intake/intake-receipt-view";
import { IntakeSummaryPanel } from "../components/intake/intake-summary-panel";
import { IssueStep } from "../components/intake/issue-step";
import { SummaryStep } from "../components/intake/summary-step";
import { TermsSignatureStep } from "../components/intake/terms-signature-step";
import { OfflineNotice } from "../components/offline-notice";
import {
  buildIntakePayload,
  deviceLabel as labelFor,
  EMPTY_DRAFT,
  INTAKE_STEPS,
  isStepComplete,
  type IntakeDraft,
} from "../lib/intake-draft";
import { enqueueIntake, processOutbox } from "../lib/outbox";
import { useShopSettings, useTaxonomy, useTechnicians } from "../lib/queries";
import { useSession } from "../lib/session-context";
import { uuidv7 } from "../lib/uuid";

export function IntakePage() {
  const { terminal } = useSession();
  const taxonomy = useTaxonomy("REPAIR");
  const shop = useShopSettings();
  const technicians = useTechnicians(terminal.outlet.id);

  const [draft, setDraft] = useState<IntakeDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState(0);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One id per intake draft: replays of this ticket are idempotent server-side.
  const mutationId = useRef(uuidv7());

  const patch = useCallback((change: Partial<IntakeDraft>) => setDraft((current) => ({ ...current, ...change })), []);
  const tree = useMemo(() => taxonomy.data ?? [], [taxonomy.data]);
  const techs = useMemo(() => technicians.data ?? [], [technicians.data]);
  const tech = techs.find((item) => item.id === draft.techId) ?? null;
  const label = labelFor(tree, draft);
  const last = step === INTAKE_STEPS.length - 1;

  const reset = () => {
    setDraft(EMPTY_DRAFT);
    setStep(0);
    setSubmittedId(null);
    setSubmitError(null);
    mutationId.current = uuidv7();
  };

  const submit = async () => {
    const payload = buildIntakePayload(draft, tree, mutationId.current);
    if (!payload || !shop.data) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await enqueueIntake(payload, {
        outletName: terminal.outlet.name,
        customerName: payload.customer.name,
        customerPhone: payload.customer.phone,
        deviceLabel: payload.deviceLabel,
        imeiOrSerial: payload.imeiOrSerial ?? null,
        reportedIssue: payload.reportedIssue,
        estimatedCostSen: payload.estimatedCostSen,
        depositPaidSen: payload.depositPaidSen,
        tncSnapshot: shop.data.tncContent,
        techName: tech?.name ?? null,
        techPhone: tech?.phone ?? null,
      });
      setSubmittedId(payload.clientMutationId);
      if (navigator.onLine) void processOutbox();
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "Could not save the ticket on this device");
    } finally {
      setSaving(false);
    }
  };

  if (submittedId && shop.data) {
    return <IntakeReceiptView clientMutationId={submittedId} shop={shop.data} onNewIntake={reset} />;
  }

  const rows = [
    { label: "Device", value: label || "-" },
    { label: "Issue", value: draft.reportedIssue.trim() || "-" },
    { label: "Customer", value: draft.customerName.trim() || "-" },
    { label: "Estimate", value: formatSen(draft.estimatedCostSen), mono: true },
    { label: "Deposit", value: formatSen(draft.depositPaidSen), mono: true },
  ];

  const body = () => {
    switch (step) {
      case 0:
        return <DeviceTypeStep tree={tree} draft={draft} onChange={patch} />;
      case 1:
        return <BrandModelStep tree={tree} draft={draft} onChange={patch} />;
      case 2:
        return <IssueStep draft={draft} onChange={patch} />;
      case 3:
        return <CustomerStep draft={draft} onChange={patch} />;
      case 4:
        return (
          <TermsSignatureStep draft={draft} onChange={patch} technicians={techs} tncContent={shop.data?.tncContent ?? null} />
        );
      default:
        return <SummaryStep draft={draft} deviceLabel={label} techName={tech?.name ?? null} />;
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <PageHeader
          eyebrow="Counter system • Repair intake"
          title="New repair ticket"
          actions={<span className="font-mono text-sm text-muted-foreground">STEP {step + 1} OF {INTAKE_STEPS.length}</span>}
        />
        <StepperTabs steps={[...INTAKE_STEPS]} current={step} onStepClick={setStep} />
      </div>
      <div className="grid flex-1 content-start gap-6 px-4 pb-6 md:px-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {taxonomy.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : taxonomy.error ? (
            <OfflineNotice>Device list not available yet. Connect to the network once to download it.</OfflineNotice>
          ) : (
            body()
          )}
          {last ? (
            <div className="flex flex-col gap-2">
              {submitError ? (
                <p role="alert" className="text-sm text-destructive">
                  {submitError}
                </p>
              ) : null}
              <Button type="button" size="xl" disabled={saving || !shop.data} onClick={() => void submit()}>
                Create ticket
              </Button>
            </div>
          ) : null}
        </div>
        <IntakeSummaryPanel rows={rows} estimateSen={draft.estimatedCostSen} depositSen={draft.depositPaidSen} />
      </div>
      <StickyFooterNav
        onPrevious={step > 0 ? () => setStep(step - 1) : undefined}
        onNext={!last ? () => setStep(step + 1) : undefined}
        nextDisabled={!isStepComplete(step, draft)}
      />
    </div>
  );
}
