import type {
  AddTechAttachmentInput,
  RepairStatusUpdateInput,
  TechCatalogQuery,
  TechCatalogResult,
  TechTicket,
  TechUnlockResponse,
} from "@baiki/shared";
import { api } from "./api";
import { ApiRequestError, unwrap } from "./api-error";

const ticketApi = (techToken: string) => api.public["tech-tickets"]({ techToken });

export const unlockTech = (techToken: string, pin: string): Promise<TechUnlockResponse> =>
  unwrap(ticketApi(techToken).unlock.post({ pin }));

export const lockTech = async (techToken: string): Promise<void> => {
  await unwrap(ticketApi(techToken).lock.post());
};

export const getTechTicket = (techToken: string): Promise<TechTicket> => unwrap(ticketApi(techToken).get());

export const searchCatalog = (techToken: string, query: TechCatalogQuery): Promise<TechCatalogResult> =>
  unwrap(ticketApi(techToken).catalog.get({ query }));

export const updateStatus = (techToken: string, body: RepairStatusUpdateInput): Promise<TechTicket> =>
  unwrap(ticketApi(techToken).status.patch(body));

export const addItem = (techToken: string, itemId: string, quantity: number): Promise<TechTicket> =>
  unwrap(ticketApi(techToken).items.post({ itemId, quantity }));

export const removeItem = (techToken: string, lineId: string): Promise<TechTicket> =>
  unwrap(ticketApi(techToken).items({ lineId }).delete());

/** Presigns, PUTs the photo straight to RustFS, then attaches it to the ticket. Resolves with the new ticket. */
export async function uploadPhoto(
  techToken: string,
  stage: AddTechAttachmentInput["stage"],
  file: File,
): Promise<TechTicket> {
  const presigned = await unwrap(
    ticketApi(techToken).attachments.presign.post({ contentType: file.type, fileName: file.name }),
  );
  let res: Response;
  try {
    res = await fetch(presigned.uploadUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Upload failed";
    throw new ApiRequestError({ status: 0, code: "NETWORK", message, network: true });
  }
  if (!res.ok) throw new ApiRequestError({ status: res.status, code: "HTTP_ERROR", message: `Upload failed (${res.status})` });
  return unwrap(ticketApi(techToken).attachments.post({ stage, objectKey: presigned.objectKey }));
}
