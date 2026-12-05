import { myPhoneSchema, type CategoryTree, type KnownDevice, type TranslationKey } from "@baiki/shared";
import type { IntakePayload } from "./db";

export const INTAKE_STEPS = [
  { key: "customer", labelKey: "intake.step.customer" },
  { key: "device", labelKey: "intake.step.device" },
  { key: "model", labelKey: "intake.step.model" },
  { key: "issue", labelKey: "intake.step.issue" },
  { key: "terms", labelKey: "intake.step.terms" },
  { key: "summary", labelKey: "intake.step.summary" },
] as const satisfies readonly { key: string; labelKey: TranslationKey }[];

export type IntakeStepKey = (typeof INTAKE_STEPS)[number]["key"];

export const stepIndex = (key: IntakeStepKey): number => INTAKE_STEPS.findIndex((s) => s.key === key);

/** Index of the Tech & terms step; the T&C dialog opens when leaving the step before it. */
export const TERMS_STEP = stepIndex("terms");

export interface IntakeDraft {
  categoryId: string | null;
  brandId: string | null;
  modelId: string | null;
  imei: string;
  passcode: string;
  /** Predefined issues (`category.issues`) picked for the device. */
  issueIds: string[];
  /** Free-text detail; required only when no predefined issue is picked. */
  reportedIssue: string;
  estimatedCostSen: number;
  depositPaidSen: number;
  phone: string;
  customerName: string;
  techId: string | null;
  signature: string | null;
  accepted: boolean;
}

export const EMPTY_DRAFT: IntakeDraft = {
  categoryId: null,
  brandId: null,
  modelId: null,
  imei: "",
  passcode: "",
  issueIds: [],
  reportedIssue: "",
  estimatedCostSen: 0,
  depositPaidSen: 0,
  phone: "",
  customerName: "",
  techId: null,
  signature: null,
  accepted: false,
};

export const isValidPhone = (phone: string): boolean => myPhoneSchema.safeParse(phone).success;

/** Whether the user may leave the step. */
export function isStepComplete(key: IntakeStepKey, draft: IntakeDraft): boolean {
  switch (key) {
    case "customer":
      return draft.customerName.trim() !== "" && isValidPhone(draft.phone);
    case "device":
      return draft.categoryId !== null;
    case "model":
      return draft.brandId !== null && draft.modelId !== null;
    case "issue":
      return draft.issueIds.length > 0 || draft.reportedIssue.trim() !== "";
    case "terms":
      return draft.accepted;
    case "summary":
      return true;
  }
}

/**
 * Picking a known device: prefill what still exists in this counter's taxonomy and say where to go next.
 * A full match skips to Issues; a device whose model was removed keeps its IMEI and continues to the pickers.
 */
export function knownDevicePatch(
  tree: CategoryTree[],
  draft: IntakeDraft,
  device: KnownDevice,
): { patch: Partial<IntakeDraft>; next: IntakeStepKey } {
  const category = tree.find((c) => c.id === device.categoryId);
  const brand = category?.brands.find((b) => b.id === device.brandId);
  const model = brand?.models.find((m) => m.id === device.modelId);
  const imei = device.imeiOrSerial ?? draft.imei;
  // Issues belong to a category: keep the picks only when the category stays the same.
  const issueIds = category && category.id === draft.categoryId ? draft.issueIds : [];
  if (category && brand && model) {
    return {
      patch: { categoryId: category.id, brandId: brand.id, modelId: model.id, imei, issueIds },
      next: "issue",
    };
  }
  if (category) {
    return {
      patch: { categoryId: category.id, brandId: brand?.id ?? null, modelId: null, imei, issueIds },
      next: "model",
    };
  }
  return { patch: { imei }, next: "device" };
}

/** Whether the draft already holds this known device (for the tile's selected state). */
export function isKnownDeviceSelected(draft: IntakeDraft, device: KnownDevice): boolean {
  if (device.imeiOrSerial) return draft.imei.trim() === device.imeiOrSerial;
  return device.modelId !== null && draft.modelId === device.modelId;
}

export function findSelection(tree: CategoryTree[], draft: IntakeDraft) {
  const category = tree.find((c) => c.id === draft.categoryId);
  const brand = category?.brands.find((b) => b.id === draft.brandId);
  const model = brand?.models.find((m) => m.id === draft.modelId);
  return { category, brand, model };
}

/** Names of the picked issues, in the category's order. */
export function issueNames(tree: CategoryTree[], draft: IntakeDraft): string[] {
  const issues = findSelection(tree, draft).category?.issues ?? [];
  return issues.filter((i) => draft.issueIds.includes(i.id)).map((i) => i.name);
}

export function deviceLabel(tree: CategoryTree[], draft: IntakeDraft): string {
  const { brand, model } = findSelection(tree, draft);
  const modelName = model?.name ?? "";
  return [brand?.name, modelName].filter((part): part is string => Boolean(part)).join(" ");
}

/** Builds the API payload. `signedAt` is the moment the customer accepted the T&C, i.e. now; the signature is optional. */
export function buildIntakePayload(
  draft: IntakeDraft,
  tree: CategoryTree[],
  clientMutationId: string,
  trackingToken: string,
): IntakePayload | null {
  if (!draft.accepted) return null;
  const imei = draft.imei.trim();
  const passcode = draft.passcode.trim();
  return {
    clientMutationId,
    trackingToken,
    customer: { name: draft.customerName.trim(), phone: draft.phone },
    brandId: draft.brandId,
    modelId: draft.modelId,
    assignedTechId: draft.techId,
    deviceLabel: deviceLabel(tree, draft),
    imeiOrSerial: imei === "" ? null : imei,
    passcode: passcode === "" ? null : passcode,
    reportedIssue: draft.reportedIssue.trim(),
    issueIds: draft.issueIds,
    estimatedCostSen: draft.estimatedCostSen,
    depositPaidSen: draft.depositPaidSen,
    customerSignature: draft.signature,
    signedAt: new Date().toISOString(),
  };
}
