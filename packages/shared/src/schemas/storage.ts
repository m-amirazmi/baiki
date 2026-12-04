import { z } from "zod/v4";

/** Folders are S3 path segments, so they are lowercase by specification. */
export const STORAGE_FOLDERS = ["taxonomy", "catalog", "repairs"] as const;
export type StorageFolder = (typeof STORAGE_FOLDERS)[number];

export const presignUploadSchema = z.object({
  folder: z.enum(STORAGE_FOLDERS),
  contentType: z.string().regex(/^image\/[a-z0-9.+-]+$/i, "contentType must be image/*"),
  fileName: z.string().trim().min(1).max(255),
});
export type PresignUploadInput = z.infer<typeof presignUploadSchema>;

export const presignUploadResponseSchema = z.object({
  uploadUrl: z.string(),
  objectKey: z.string(),
  publicUrl: z.string(),
});
export type PresignUploadResponse = z.infer<typeof presignUploadResponseSchema>;
