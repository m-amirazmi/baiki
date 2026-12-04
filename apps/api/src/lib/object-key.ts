import type { StorageFolder } from "@baiki/shared";

const MAX_NAME = 100;

export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[-._]+|[-._]+$/g, "");
  const safe = cleaned.slice(-MAX_NAME).replace(/^[-._]+/, "");
  return safe === "" ? "upload" : safe;
}

export function buildObjectKey(folder: StorageFolder, fileName: string, id: string = Bun.randomUUIDv7()): string {
  return `${folder}/${id}-${sanitizeFileName(fileName)}`;
}

export function buildPublicUrl(endpoint: string, bucket: string, objectKey: string): string {
  return `${endpoint.replace(/\/+$/, "")}/${bucket}/${objectKey}`;
}
