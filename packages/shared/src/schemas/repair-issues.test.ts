import { describe, expect, test } from "bun:test";
import { createRepairSchema } from "./repair";
import { categoryTreeSchema, updateRepairIssueSchema } from "./taxonomy";

const base = {
  customer: { name: "A", phone: "0123456789" },
  deviceLabel: "Phone",
  customerSignature: "data:image/png;base64,iVBORw0KGgo=",
  signedAt: new Date().toISOString(),
};
const ID = "0190d6a4-0000-7000-8000-000000000001";

describe("createRepairSchema issues", () => {
  test("accepts issues only, text only, or both; rejects neither", () => {
    expect(createRepairSchema.safeParse({ ...base, issueIds: [ID] }).success).toBe(true);
    expect(createRepairSchema.safeParse({ ...base, reportedIssue: "Slow" }).success).toBe(true);
    expect(createRepairSchema.safeParse({ ...base, reportedIssue: "  " }).success).toBe(false);
    expect(createRepairSchema.safeParse(base).success).toBe(false);
  });

  test("an outbox payload queued before issues existed still parses", () => {
    const parsed = createRepairSchema.parse({ ...base, reportedIssue: "Cracked" });
    expect(parsed.issueIds).toEqual([]);
  });
});

describe("taxonomy schemas", () => {
  test("a category tree cached before issues existed parses with issues = []", () => {
    const tree = categoryTreeSchema.parse({ id: ID, name: "Phones", slug: "phones", imageKey: null, sortOrder: 1, scopes: ["REPAIR"], brands: [] });
    expect(tree.issues).toEqual([]);
  });

  test("an issue update without categoryIds leaves them untouched", () => {
    expect(updateRepairIssueSchema.parse({ name: "x" }).categoryIds).toBeUndefined();
  });
});
