import type { StorageFolder } from "@baiki/shared";
import { api } from "./api";
import { ApiRequestError, unwrap } from "./api-error";

/** Presigns, then PUTs the image straight to RustFS. Resolves with the stored `objectKey`. */
export async function uploadImage(folder: StorageFolder, file: File): Promise<string> {
  const presigned = await unwrap(
    api.storage["presign-upload"].post({ folder, contentType: file.type, fileName: file.name }),
  );
  let res: Response;
  try {
    res = await fetch(presigned.uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Upload failed";
    throw new ApiRequestError({ status: 0, code: "NETWORK", message, network: true });
  }
  if (!res.ok) throw new ApiRequestError({ status: res.status, code: "HTTP_ERROR", message: `Upload failed (${res.status})` });
  return presigned.objectKey;
}
