import { describe, expect, test } from "bun:test";
import type { CategoryTree } from "@baiki/shared";
import { buildIntakePayload, EMPTY_DRAFT, isStepComplete, issueNames } from "./intake-draft";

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
    expect(isStepComplete(2, EMPTY_DRAFT)).toBe(false);
    expect(isStepComplete(2, { ...EMPTY_DRAFT, issueIds: ["i1"] })).toBe(true);
    expect(isStepComplete(2, { ...EMPTY_DRAFT, reportedIssue: "  no power " })).toBe(true);
    expect(isStepComplete(2, { ...EMPTY_DRAFT, reportedIssue: "   " })).toBe(false);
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
