import { describe, expect, test } from "bun:test";
import { checkoutSchema, voidSaleSchema } from "./sales";

const id1 = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const id2 = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c";
const base = { paymentMethod: "CASH" as const, amountTenderedSen: 1000 };

const issuePaths = (input: unknown) => {
  const r = checkoutSchema.safeParse(input);
  return r.success ? null : r.error.issues.map((i) => i.path.join("."));
};

describe("checkoutSchema", () => {
  test("accepts a mixed cart and defaults discount to 0", () => {
    const r = checkoutSchema.safeParse({
      ...base,
      lines: [
        { lineType: "RETAIL", itemId: id1, quantity: 2 },
        { lineType: "SERVICE", itemId: id2, quantity: 1 },
        { lineType: "REPAIR_TICKET", repairTicketId: id1 },
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.discountAmountSen).toBe(0);
  });

  test("rejects empty carts, >50 lines and quantity >999", () => {
    expect(issuePaths({ ...base, lines: [] })).not.toBeNull();
    const many = Array.from({ length: 51 }, () => ({ lineType: "SERVICE", itemId: id1, quantity: 1 }));
    expect(issuePaths({ ...base, lines: many })).not.toBeNull();
    expect(issuePaths({ ...base, lines: [{ lineType: "RETAIL", itemId: id1, quantity: 1000 }] })).not.toBeNull();
  });

  test("serialized line needs quantity 1 and unique units", () => {
    expect(
      issuePaths({ ...base, lines: [{ lineType: "RETAIL", itemId: id1, quantity: 2, serializedUnitId: id2 }] }),
    ).toContain("lines.0.quantity");
    expect(
      issuePaths({
        ...base,
        lines: [
          { lineType: "RETAIL", itemId: id1, quantity: 1, serializedUnitId: id2 },
          { lineType: "RETAIL", itemId: id1, quantity: 1, serializedUnitId: id2 },
        ],
      }),
    ).toContain("lines.1.serializedUnitId");
  });

  test("duplicate repair tickets are rejected", () => {
    expect(
      issuePaths({
        ...base,
        lines: [
          { lineType: "REPAIR_TICKET", repairTicketId: id1 },
          { lineType: "REPAIR_TICKET", repairTicketId: id1 },
        ],
      }),
    ).toContain("lines.1.repairTicketId");
  });

  test("discount requires a manager PIN", () => {
    const lines = [{ lineType: "SERVICE", itemId: id1, quantity: 1 }];
    expect(issuePaths({ ...base, lines, discountAmountSen: 100 })).toContain("managerPin");
    expect(checkoutSchema.safeParse({ ...base, lines, discountAmountSen: 100, managerPin: "2222" }).success).toBe(true);
  });
});

describe("voidSaleSchema", () => {
  test("bounds the reason", () => {
    expect(voidSaleSchema.safeParse({ reason: "ab", managerPin: "2222" }).success).toBe(false);
    expect(voidSaleSchema.safeParse({ reason: "x".repeat(501), managerPin: "2222" }).success).toBe(false);
    expect(voidSaleSchema.safeParse({ reason: "wrong item", managerPin: "2222" }).success).toBe(true);
  });
});

describe("expectedTotalSen", () => {
  test("is optional and must be a non-negative integer sen", () => {
    const body = {
      lines: [{ lineType: "REPAIR_TICKET" as const, repairTicketId: "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b" }],
      paymentMethod: "CASH" as const,
      amountTenderedSen: 100,
    };
    expect(checkoutSchema.safeParse(body).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...body, expectedTotalSen: 100 }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...body, expectedTotalSen: 1.5 }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...body, expectedTotalSen: -1 }).success).toBe(false);
  });
});
