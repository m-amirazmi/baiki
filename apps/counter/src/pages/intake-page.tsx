import { useCallback, useMemo, useRef, useState } from "react";
import { PageHeader, Skeleton, StepperTabs, StickyFooterNav, useT } from "@baiki/ui";
import { formatIssueSummary, formatSen, generateRepairToken } from "@baiki/shared";
import { BrandModelStep } from "../components/intake/brand-model-step";
import { CustomerStep } from "../components/intake/customer-step";
import { DeviceTypeStep } from "../components/intake/device-type-step";
import { IntakeReceiptView } from "../components/intake/intake-receipt-view";
import { IntakeSummaryPanel } from "../components/intake/intake-summary-panel";
import { IssueStep } from "../components/intake/issue-step";
import { StepSkeleton } from "../components/intake/step-skeleton";
import { SummaryStep } from "../components/intake/summary-step";
import { TermsDialog } from "../components/intake/terms-dialog";
import { TermsSignatureStep } from "../components/intake/terms-signature-step";
import { OfflineNotice } from "../components/offline-notice";
import {
  buildIntakePayload,
  deviceLabel as labelFor,
  EMPTY_DRAFT,
  INTAKE_STEPS,
  TERMS_STEP,
  isStepComplete,
  issueNames,
  type IntakeDraft,
} from "../lib/intake-draft";
import { enqueueIntake, processOutbox } from "../lib/outbox";
import { useShopSettings, useTaxonomy, useTechnicians } from "../lib/queries";
import { useRepairStats } from "../lib/use-repair-stats";
import { useSession } from "../lib/session-context";
import { uuidv7 } from "../lib/uuid";

export function IntakePage() {
  const { t } = useT();
  const { terminal, staff } = useSession();
  const taxonomy = useTaxonomy("REPAIR");
  const shop = useShopSettings();
  const technicians = useTechnicians(terminal.outlet.id);
  const stats = useRepairStats(terminal.outlet.id).data;

  const [draft, setDraft] = useState<IntakeDraft>(EMPTY_DRAFT);
  const [step, setStep] = useState(0);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  // One id per intake draft: replays of this ticket are idempotent server-side.
  const mutationId = useRef(uuidv7());
  // Generated here so the receipt QR is final even when printed offline.
  const trackingToken = useRef(generateRepairToken());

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
    setTermsOpen(false);
    mutationId.current = uuidv7();
    trackingToken.current = generateRepairToken();
  };

  const submit = async () => {
    const payload = buildIntakePayload(draft, tree, mutationId.current, trackingToken.current);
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
        issueNames: issueNames(tree, draft),
        estimatedCostSen: payload.estimatedCostSen,
        depositPaidSen: payload.depositPaidSen,
        tncSnapshot: shop.data.tncContent,
        techName: tech?.name ?? null,
        techPhone: tech?.phone ?? null,
      }, staff.id);
      setSubmittedId(payload.clientMutationId);
      if (navigator.onLine) void processOutbox(staff.id);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : t("intake.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  if (submittedId && shop.data) {
    return (
      <IntakeReceiptView clientMutationId={submittedId} shop={shop.data} onNewIntake={reset} />
    );
  }

  // Leaving the customer step asks the customer to accept the T&C (and sign) before technician assignment.
  const next = () => {
    if (step === TERMS_STEP - 1 && !isStepComplete(TERMS_STEP, draft)) setTermsOpen(true);
    else setStep(step + 1);
  };

  const rows = [
    { label: t("common.device"), value: label || "-" },
    { label: t("common.issue"), value: formatIssueSummary(issueNames(tree, draft), draft.reportedIssue) || "-" },
    { label: t("common.customer"), value: draft.customerName.trim() || "-" },
    { label: t("common.estimate"), value: formatSen(draft.estimatedCostSen), mono: true },
    { label: t("common.deposit"), value: formatSen(draft.depositPaidSen), mono: true },
  ];

  const body = () => {
    switch (step) {
      case 0:
        return <DeviceTypeStep tree={tree} stats={stats} draft={draft} onChange={patch} />;
      case 1:
        return <BrandModelStep tree={tree} stats={stats} draft={draft} onChange={patch} />;
      case 2:
        return <IssueStep tree={tree} draft={draft} onChange={patch} />;
      case 3:
        return <CustomerStep draft={draft} onChange={patch} />;
      case 4:
        return <TermsSignatureStep draft={draft} onChange={patch} technicians={techs} onReviewTerms={() => setTermsOpen(true)} />;
      default:
        return <SummaryStep draft={draft} deviceLabel={label} issueNames={issueNames(tree, draft)} techName={tech?.name ?? null} />;
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-6 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <PageHeader
            eyebrow={t("intake.eyebrow")}
            title={t("intake.title")}
            description={
              <span className="font-mono text-sm uppercase">{t("intake.stepCounter", { current: step + 1, total: INTAKE_STEPS.length })}</span>
            }
          />
          <StepperTabs steps={INTAKE_STEPS.map((s) => ({ key: s.key, label: t(s.labelKey) }))} current={step} onStepClick={setStep} />
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {termsOpen ? (
              <StepSkeleton />
            ) : taxonomy.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : taxonomy.error ? (
              <OfflineNotice>{t("intake.deviceListUnavailable")}</OfflineNotice>
            ) : (
              body()
            )}
            {last && submitError ? (
              <p role="alert" className="text-sm text-destructive">
                {submitError}
              </p>
            ) : null}
          </div>
        </div>
        <IntakeSummaryPanel rows={rows} estimateSen={draft.estimatedCostSen} depositSen={draft.depositPaidSen} />
      </div>
      <StickyFooterNav
        className="shrink-0"
        onPrevious={step > 0 ? () => setStep(step - 1) : undefined}
        onNext={last ? () => void submit() : next}
        nextLabel={last ? t("intake.createTicket") : undefined}
        nextDisabled={last ? saving || !shop.data : !isStepComplete(step, draft)}
      />
      {termsOpen ? (
        <TermsDialog
          open
          onOpenChange={setTermsOpen}
          tncContent={shop.data?.tncContent ?? null}
          accepted={draft.accepted}
          onAccept={(signature) => {
            patch({ signature, accepted: true });
            setTermsOpen(false);
            setStep(TERMS_STEP);
          }}
        />
      ) : null}
    </div>
  );
}
