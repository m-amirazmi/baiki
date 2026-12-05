import { describe, expect, test } from "bun:test";
import type { CategoryTree, KnownDevice } from "@baiki/shared";
import {
  applyDraftChange,
  buildIntakePayload,
  EMPTY_DRAFT,
  INTAKE_STEPS,
  isKnownDeviceSelected,
  isStepComplete,
  issueNames,
  intakeReceiptSnapshot,
  knownDevicePatch,
  reworkChoicePatch,
  TERMS_STEP,
  type IntakeDraft,
} from "./intake-draft";

const tree: CategoryTree[] = [
  {
    id: "c1",
    name: "Smartphones",
    slug: "smartphones",
    imageKey: null,
    sortOrder: 1,
    scopes: ["REPAIR"],
    brands: [
      {
        id: "b1",
        name: "Apple",
        logoKey: null,
        sortOrder: 1,
        models: [{ id: "m1", name: "iPhone 14", imageKey: null, sortOrder: 1 }],
      },
    ],
    issues: [
      { id: "i1", slug: "screen-crack", name: "Screen crack", sortOrder: 1 },
      { id: "i2", slug: "battery", name: "Battery", sortOrder: 2 },
    ],
  },
];

describe("intake draft issues", () => {
  test("issue step completes with a picked issue or with text", () => {
    expect(isStepComplete("issue", EMPTY_DRAFT)).toBe(false);
    expect(isStepComplete("issue", { ...EMPTY_DRAFT, issueIds: ["i1"] })).toBe(true);
    expect(isStepComplete("issue", { ...EMPTY_DRAFT, reportedIssue: "  no power " })).toBe(true);
    expect(isStepComplete("issue", { ...EMPTY_DRAFT, reportedIssue: "   " })).toBe(false);
  });

  test("issue names follow the category order", () => {
    const draft = { ...EMPTY_DRAFT, categoryId: "c1", issueIds: ["i2", "i1"] };
    expect(issueNames(tree, draft)).toEqual(["Screen crack", "Battery"]);
  });

  test("payload carries the issue ids", () => {
    const draft = {
      ...EMPTY_DRAFT,
      categoryId: "c1",
      brandId: "b1",
      modelId: "m1",
      issueIds: ["i1"],
      customerName: "Ali",
      phone: "0123456789",
      signature: "data:image/png;base64,AAA",
      accepted: true,
    };
    const payload = buildIntakePayload(draft, tree, "mut", "tok");
    expect(payload?.issueIds).toEqual(["i1"]);
    expect(payload?.reportedIssue).toBe("");
    expect(payload?.deviceLabel).toBe("Apple iPhone 14");
  });
});

describe("intake step order", () => {
  test("customer comes first and terms follow issues", () => {
    expect(INTAKE_STEPS.map((s) => s.key)).toEqual(["customer", "device", "model", "issue", "terms", "summary"]);
    expect(INTAKE_STEPS[TERMS_STEP - 1]?.key).toBe("issue");
  });

  test("customer step needs a valid phone and a name", () => {
    expect(isStepComplete("customer", EMPTY_DRAFT)).toBe(false);
    expect(isStepComplete("customer", { ...EMPTY_DRAFT, phone: "0123456789" })).toBe(false);
    expect(isStepComplete("customer", { ...EMPTY_DRAFT, phone: "12", customerName: "Ali" })).toBe(false);
    expect(isStepComplete("customer", { ...EMPTY_DRAFT, phone: "0123456789", customerName: "Ali" })).toBe(true);
  });
});

const known = (patch: Partial<KnownDevice>): KnownDevice => ({
  key: "356938035643825",
  source: "REPAIR",
  categoryId: "c1",
  brandId: "b1",
  modelId: "m1",
  deviceLabel: "Apple iPhone 14",
  imeiOrSerial: "356938035643825",
  lastSeenAt: "2026-11-01T00:00:00.000Z",
  purchasedAt: null,
  lastTicket: null,
  rework: null,
  ...patch,
});

describe("known device pick", () => {
  test("a device in the taxonomy fills the pickers and skips to issues", () => {
    const { patch, next } = knownDevicePatch(tree, EMPTY_DRAFT, known({}));
    expect(next).toBe("issue");
    expect(patch).toEqual({ categoryId: "c1", brandId: "b1", modelId: "m1", imei: "356938035643825", issueIds: [] });
  });

  test("issues picked for the same category are kept", () => {
    const draft = { ...EMPTY_DRAFT, categoryId: "c1", issueIds: ["i1"] };
    expect(knownDevicePatch(tree, draft, known({})).patch.issueIds).toEqual(["i1"]);
  });

  test("a deleted model keeps the IMEI and continues to the model picker", () => {
    const { patch, next } = knownDevicePatch(tree, EMPTY_DRAFT, known({ modelId: null }));
    expect(next).toBe("model");
    expect(patch).toEqual({ categoryId: "c1", brandId: "b1", modelId: null, imei: "356938035643825", issueIds: [] });
  });

  test("an unknown category only prefills the IMEI", () => {
    const { patch, next } = knownDevicePatch(tree, EMPTY_DRAFT, known({ categoryId: "gone", brandId: null, modelId: null }));
    expect(next).toBe("device");
    expect(patch).toEqual({ imei: "356938035643825" });
  });

  test("selected by IMEI, or by model when the device has no IMEI", () => {
    expect(isKnownDeviceSelected({ ...EMPTY_DRAFT, imei: "356938035643825" }, known({}))).toBe(true);
    expect(isKnownDeviceSelected({ ...EMPTY_DRAFT, modelId: "m1" }, known({}))).toBe(false);
    expect(isKnownDeviceSelected({ ...EMPTY_DRAFT, modelId: "m1" }, known({ imeiOrSerial: null }))).toBe(true);
  });
});

describe("warranty rework", () => {
  const underWarranty = known({
    rework: {
      ticketId: "0193f1a0-0000-7000-8000-000000000042",
      ticketNumber: "R-2611-0042",
      completedAt: "2026-11-25T00:00:00.000Z",
      expiresAt: "2026-12-25T00:00:00.000Z",
    },
  });
  const linked: IntakeDraft = {
    ...EMPTY_DRAFT,
    phone: "0137770101",
    categoryId: "c1",
    brandId: "b1",
    modelId: "m1",
    estimatedCostSen: 15000,
    reworkOf: { id: "0193f1a0-0000-7000-8000-000000000042", ticketNumber: "R-2611-0042" },
  };

  test("choosing rework links the ticket and prefills the estimate to 0", () => {
    expect(reworkChoicePatch(underWarranty, true)).toEqual({
      reworkOf: { id: "0193f1a0-0000-7000-8000-000000000042", ticketNumber: "R-2611-0042" },
      estimatedCostSen: 0,
    });
  });

  test("a new repair, or a device with no warranty, clears the link and keeps the estimate", () => {
    expect(reworkChoicePatch(underWarranty, false)).toEqual({ reworkOf: null });
    expect(reworkChoicePatch(known({}), true)).toEqual({ reworkOf: null });
  });

  test("the estimate stays editable after choosing rework", () => {
    expect(applyDraftChange(linked, { estimatedCostSen: 5000 })).toMatchObject({ estimatedCostSen: 5000, reworkOf: linked.reworkOf });
  });

  test("changing the phone or the device by hand drops the link", () => {
    expect(applyDraftChange(linked, { phone: "0123456789" }).reworkOf).toBeNull();
    expect(applyDraftChange(linked, { categoryId: "c2", brandId: null, modelId: null }).reworkOf).toBeNull();
    expect(applyDraftChange(linked, { modelId: "m2" }).reworkOf).toBeNull();
  });

  test("re-sending the same device or editing other fields keeps the link", () => {
    expect(applyDraftChange(linked, { categoryId: "c1", brandId: "b1", modelId: "m1" }).reworkOf).toEqual(linked.reworkOf);
    expect(applyDraftChange(linked, { imei: "123", passcode: "0000" }).reworkOf).toEqual(linked.reworkOf);
  });

  test("the payload and the receipt carry the link", () => {
    const draft = { ...linked, customerName: "Zarina", issueIds: ["i1"], accepted: true };
    const payload = buildIntakePayload(draft, tree, "mut", "tok");
    expect(payload?.reworkOfTicketId).toBe("0193f1a0-0000-7000-8000-000000000042");
    expect(buildIntakePayload({ ...draft, reworkOf: null }, tree, "mut", "tok")?.reworkOfTicketId).toBeNull();
    if (!payload) throw new Error("payload expected");
    const receipt = intakeReceiptSnapshot(payload, draft, { tree, outletName: "KT", tncSnapshot: "T&C", tech: null });
    expect(receipt.reworkOfTicketNumber).toBe("R-2611-0042");
    expect(receipt.issueNames).toEqual(["Screen crack"]);
  });
});
