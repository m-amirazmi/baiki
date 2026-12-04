import { describe, expect, test } from "bun:test";
import { buildTree } from "./tree";

describe("buildTree", () => {
  test("nests brands and models and sorts by sortOrder then name", () => {
    const tree = buildTree(
      [
        { id: "c2", name: "Tablet", slug: "tablet", imageKey: null, sortOrder: 2 },
        { id: "c1", name: "Phone", slug: "phone", imageKey: null, sortOrder: 1 },
      ],
      [
        { categoryId: "c1", scope: "REPAIR" },
        { categoryId: "c1", scope: "POS" },
      ],
      [
        { id: "b2", categoryId: "c1", name: "Samsung", logoKey: null, sortOrder: 2 },
        { id: "b1", categoryId: "c1", name: "Apple", logoKey: null, sortOrder: 2 },
        { id: "b0", categoryId: "c1", name: "Zed", logoKey: null, sortOrder: 1 },
      ],
      [
        { id: "m2", brandId: "b1", name: "iPhone 15", imageKey: null, sortOrder: 2 },
        { id: "m1", brandId: "b1", name: "iPhone 14", imageKey: null, sortOrder: 1 },
      ],
    );
    expect(tree.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(tree[0]?.scopes).toEqual(["REPAIR", "POS"]);
    expect(tree[0]?.brands.map((b) => b.name)).toEqual(["Zed", "Apple", "Samsung"]);
    expect(tree[0]?.brands[1]?.models.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(tree[1]?.brands).toEqual([]);
  });
});
