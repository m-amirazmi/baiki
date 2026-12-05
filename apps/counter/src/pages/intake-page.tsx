import { useCallback, useMemo, useRef, useState } from "react";
import { Button, PageHeader, Skeleton, StepperTabs, StickyFooterNav, useT } from "@baiki/ui";
import { formatIssueSummary, formatSen, generateRepairToken } from "@baiki/shared";
import { BrandModelStep } from "../components/intake/brand-model-step";
import { CustomerStep } from "../components/intake/customer-step";
import { DeviceTypeStep } from "../components/intake/device-type-step";
import { IntakeReceiptView } from "../components/intake/intake-receipt-view";
import { IntakeSummaryPanel } from "../components/intake/intake-summary-panel";
import { IssueStep } from "../components/intake/issue-step";
import { SummaryStep } from "../components/intake/summary-step";
import { TermsSignatureStep } from "../components/intake/terms-signature-step";
import { OfflineNotice } from "../components/offline-notice";
import { RepairSubNav } from "../components/repairs/repair-sub-nav";
import {
  buildIntakePayload,
  deviceLabel as labelFor,
  EMPTY_DRAFT,
  INTAKE_STEPS,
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
      <div className="flex flex-col">
        <div className="mx-auto w-full max-w-3xl px-4 pt-4 md:px-6 md:pt-6">
          <RepairSubNav />
        </div>
        <IntakeReceiptView clientMutationId={submittedId} shop={shop.data} onNewIntake={reset} />
      </div>
    );
  }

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
        return (
          <TermsSignatureStep draft={draft} onChange={patch} technicians={techs} tncContent={shop.data?.tncContent ?? null} />
        );
      default:
        return <SummaryStep draft={draft} deviceLabel={label} issueNames={issueNames(tree, draft)} techName={tech?.name ?? null} />;
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <PageHeader
          eyebrow={t("intake.eyebrow")}
          title={t("intake.title")}
          description={
            <span className="font-mono text-sm uppercase">{t("intake.stepCounter", { current: step + 1, total: INTAKE_STEPS.length })}</span>
          }
          actions={<RepairSubNav />}
        />
        <StepperTabs steps={INTAKE_STEPS.map((s) => ({ key: s.key, label: t(s.labelKey) }))} current={step} onStepClick={setStep} />
      </div>
      <div className="grid flex-1 content-start gap-6 px-4 pb-6 md:px-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {taxonomy.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : taxonomy.error ? (
            <OfflineNotice>{t("intake.deviceListUnavailable")}</OfflineNotice>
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
                {t("intake.createTicket")}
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
