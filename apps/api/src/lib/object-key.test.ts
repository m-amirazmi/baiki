import { describe, expect, test } from "bun:test";
import { presignUploadSchema } from "@baiki/shared";
import { buildObjectKey, buildPublicUrl, sanitizeFileName } from "./object-key";

describe("sanitizeFileName", () => {
  test("strips paths and unsafe characters", () => {
    expect(sanitizeFileName("../../etc/pass wd.png")).toBe("pass-wd.png");
    expect(sanitizeFileName("C:\\x\\my photo (1).JPG")).toBe("my-photo-1-.JPG");
  });
  test("falls back when empty", () => {
    expect(sanitizeFileName("///")).toBe("upload");
    expect(sanitizeFileName("...")).toBe("upload");
  });
  test("limits length", () => {
    expect(sanitizeFileName(`${"a".repeat(300)}.png`).length).toBeLessThanOrEqual(100);
  });
});

describe("buildObjectKey", () => {
  test("uses folder/uuid-name format", () => {
    expect(buildObjectKey("repairs", "a b.png", "ID1")).toBe("repairs/ID1-a-b.png");
    expect(buildObjectKey("catalog", "x.png")).toMatch(/^catalog\/[0-9a-f-]{36}-x\.png$/);
  });
  test("public url", () => {
    expect(buildPublicUrl("http://h:9000/", "b", "k/x")).toBe("http://h:9000/b/k/x");
  });
});

describe("presignUploadSchema", () => {
  test("accepts valid", () => {
    expect(presignUploadSchema.safeParse({ folder: "repairs", contentType: "image/png", fileName: "a.png" }).success).toBe(true);
  });
  test("rejects non-image and bad folder", () => {
    expect(presignUploadSchema.safeParse({ folder: "repairs", contentType: "text/html", fileName: "a" }).success).toBe(false);
    expect(presignUploadSchema.safeParse({ folder: "other", contentType: "image/png", fileName: "a" }).success).toBe(false);
  });
});
