import { useCallback, useMemo, useRef, useState } from "react";
import { PageHeader, Skeleton, StepProgress, StepperTabs, StickyFooterNav, useT } from "@baiki/ui";
import { formatIssueSummary, formatSen, generateRepairToken, type KnownDevice } from "@baiki/shared";
import { IntakeReceiptView } from "../components/intake/intake-receipt-view";
import { IntakeReviewButton } from "../components/intake/intake-review-button";
import { IntakeStepBody } from "../components/intake/intake-step-body";
import { IntakeSummaryPanel } from "../components/intake/intake-summary-panel";
import { ReworkChoiceDialog } from "../components/intake/rework-choice-dialog";
import { StepSkeleton } from "../components/intake/step-skeleton";
import { TermsDialog } from "../components/intake/terms-dialog";
import { OfflineNotice } from "../components/offline-notice";
import {
  applyDraftChange,
  buildIntakePayload,
  deviceLabel as labelFor,
  EMPTY_DRAFT,
  INTAKE_STEPS,
  TERMS_STEP,
  intakeReceiptSnapshot,
  isStepComplete,
  issueNames,
  knownDevicePatch,
  reworkChoicePatch,
  stepIndex,
  type IntakeDraft,
} from "../lib/intake-draft";
import { enqueueIntake, processOutbox } from "../lib/outbox";
import { useShopSettings, useTaxonomy, useTechnicians } from "../lib/queries";
import { useHideBottomNav } from "../lib/bottom-nav";
import { useCustomerLookup } from "../lib/use-customer-lookup";
import { useIntakePhoneParam } from "../lib/use-intake-phone-param";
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
  const [reviewOpen, setReviewOpen] = useState(false);
  // A known device still under warranty waits here until staff choose rework or a new repair.
  const [reworkDevice, setReworkDevice] = useState<KnownDevice | null>(null);
  // One id per intake draft: replays of this ticket are idempotent server-side.
  const mutationId = useRef(uuidv7());
  // Generated here so the receipt QR is final even when printed offline.
  const trackingToken = useRef(generateRepairToken());

  const patch = useCallback((change: Partial<IntakeDraft>) => setDraft((current) => applyDraftChange(current, change)), []);
  const tree = useMemo(() => taxonomy.data ?? [], [taxonomy.data]);
  const techs = useMemo(() => technicians.data ?? [], [technicians.data]);
  const tech = techs.find((item) => item.id === draft.techId) ?? null;
  const label = labelFor(tree, draft);
  const stepKey = INTAKE_STEPS[step]?.key ?? "summary";
  const last = stepKey === "summary";
  const lookup = useCustomerLookup(draft.phone);
  // Phones drop the mode tabs once a ticket is under way, so the form gets the height; an empty form keeps them.
  const inProgress = !submittedId && (step > 0 || draft.phone.trim() !== "" || draft.customerName.trim() !== "");
  useHideBottomNav(inProgress);

  // A fresh draft, optionally for a phone handed over by global search.
  const reset = useCallback((phone = "") => {
    setDraft({ ...EMPTY_DRAFT, phone });
    setStep(0);
    setSubmittedId(null);
    setSubmitError(null);
    setTermsOpen(false);
    setReviewOpen(false);
    setReworkDevice(null);
    mutationId.current = uuidv7();
    trackingToken.current = generateRepairToken();
  }, []);
  useIntakePhoneParam(reset);

  const submit = async () => {
    const payload = buildIntakePayload(draft, tree, mutationId.current, trackingToken.current);
    if (!payload || !shop.data) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const receipt = intakeReceiptSnapshot(payload, draft, {
        tree,
        outletName: terminal.outlet.name,
        tncSnapshot: shop.data.tncContent,
        tech,
      });
      await enqueueIntake(payload, receipt, staff.id);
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
      <IntakeReceiptView clientMutationId={submittedId} shop={shop.data} onNewIntake={() => reset()} />
    );
  }

  // A known device fills the pickers it can and jumps past them (to Issues when the model still exists).
  // One under warranty first asks whether this is a rework of its last repair.
  const applyKnown = (device: KnownDevice, rework: boolean) => {
    const picked = knownDevicePatch(tree, draft, device);
    patch({ ...picked.patch, ...reworkChoicePatch(device, rework) });
    setReworkDevice(null);
    setStep(stepIndex(picked.next));
  };
  const pickKnown = (device: KnownDevice) => (device.rework ? setReworkDevice(device) : applyKnown(device, false));

  // Leaving the issues step asks the customer to accept the T&C (and sign) before technician assignment.
  const next = () => {
    if (step === TERMS_STEP - 1 && !isStepComplete("terms", draft)) setTermsOpen(true);
    else setStep(step + 1);
  };

  const stepItems = INTAKE_STEPS.map((s) => ({ key: s.key, label: t(s.labelKey) }));
  const rows = [
    ...(draft.reworkOf ? [{ label: t("label.rework"), value: draft.reworkOf.ticketNumber, mono: true }] : []),
    { label: t("common.customer"), value: draft.customerName.trim() || "-" },
    { label: t("common.device"), value: label || "-" },
    { label: t("common.issue"), value: formatIssueSummary(issueNames(tree, draft), draft.reportedIssue) || "-" },
    { label: t("common.estimate"), value: formatSen(draft.estimatedCostSen), mono: true },
    { label: t("common.deposit"), value: formatSen(draft.depositPaidSen), mono: true },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-6 p-4 max-md:gap-0 md:p-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          <PageHeader
            className="max-md:hidden"
            eyebrow={t("intake.eyebrow")}
            title={t("intake.title")}
            description={
              <span className="font-mono text-sm uppercase">{t("intake.stepCounter", { current: step + 1, total: INTAKE_STEPS.length })}</span>
            }
          />
          <StepperTabs className="max-md:hidden" steps={stepItems} current={step} onStepClick={setStep} />
          <StepProgress className="md:hidden" steps={stepItems} current={step} onStepClick={setStep} />
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {termsOpen ? (
              <StepSkeleton />
            ) : stepKey !== "customer" && taxonomy.isPending ? (
              <Skeleton className="h-64 w-full" />
            ) : stepKey !== "customer" && taxonomy.error ? (
              <OfflineNotice>{t("intake.deviceListUnavailable")}</OfflineNotice>
            ) : (
              <IntakeStepBody
                step={stepKey}
                draft={draft}
                onChange={patch}
                tree={tree}
                stats={stats}
                lookup={lookup}
                technicians={techs}
                onPickKnown={pickKnown}
                onReviewTerms={() => setTermsOpen(true)}
              />
            )}
            {last && submitError ? (
              <p role="alert" className="text-sm text-destructive">
                {submitError}
              </p>
            ) : null}
          </div>
        </div>
        <IntakeSummaryPanel
          rows={rows}
          estimateSen={draft.estimatedCostSen}
          depositSen={draft.depositPaidSen}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
        />
      </div>
      <StickyFooterNav
        className="shrink-0"
        onPrevious={step > 0 ? () => setStep(step - 1) : undefined}
        onNext={last ? () => void submit() : next}
        nextLabel={last ? t("intake.createTicket") : undefined}
        nextDisabled={last ? saving || !shop.data : !isStepComplete(stepKey, draft)}
        middle={
          <IntakeReviewButton
            estimateSen={draft.estimatedCostSen}
            depositSen={draft.depositPaidSen}
            onClick={() => setReviewOpen(true)}
          />
        }
      />
      <ReworkChoiceDialog device={reworkDevice} onChoose={applyKnown} onCancel={() => setReworkDevice(null)} />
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
