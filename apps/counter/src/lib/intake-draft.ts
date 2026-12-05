import { myPhoneSchema, type CategoryTree, type TranslationKey } from "@baiki/shared";
import type { IntakePayload } from "./db";

export const INTAKE_STEPS = [
  { key: "device", labelKey: "intake.step.device" },
  { key: "model", labelKey: "intake.step.model" },
  { key: "issue", labelKey: "intake.step.issue" },
  { key: "customer", labelKey: "intake.step.customer" },
  { key: "terms", labelKey: "intake.step.terms" },
  { key: "summary", labelKey: "intake.step.summary" },
] as const satisfies readonly { key: string; labelKey: TranslationKey }[];

export interface IntakeDraft {
  categoryId: string | null;
  brandId: string | null;
  modelId: string | null;
  /** True when the model is not in the picker; `customDevice` then holds the free text. */
  otherModel: boolean;
  customDevice: string;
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
  otherModel: false,
  customDevice: "",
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

/** Whether the user may leave step `index`. */
export function isStepComplete(index: number, draft: IntakeDraft): boolean {
  switch (index) {
    case 0:
      return draft.categoryId !== null;
    case 1:
      return draft.brandId !== null && (draft.modelId !== null || (draft.otherModel && draft.customDevice.trim() !== ""));
    case 2:
      return draft.issueIds.length > 0 || draft.reportedIssue.trim() !== "";
    case 3:
      return draft.customerName.trim() !== "" && isValidPhone(draft.phone);
    case 4:
      return draft.signature !== null && draft.accepted;
    default:
      return true;
  }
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
  const modelName = model?.name ?? (draft.otherModel ? draft.customDevice.trim() : "");
  return [brand?.name, modelName].filter((part): part is string => Boolean(part)).join(" ");
}

/** Builds the API payload. `signedAt` is the moment the customer signed, i.e. now. */
export function buildIntakePayload(
  draft: IntakeDraft,
  tree: CategoryTree[],
  clientMutationId: string,
  trackingToken: string,
): IntakePayload | null {
  if (!draft.signature) return null;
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
