import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AddTechAttachmentInput, RepairStatusUpdateInput, TechTicket } from "@baiki/shared";
import { addItem, removeItem, updateStatus, uploadPhoto } from "./tech-api";
import { handleSessionError, setOpen } from "./tech-state";

/** Workbench mutations. Each resolves with the fresh ticket (cache updated) and relocks on 401. */
export function useTechActions(techToken: string) {
  const qc = useQueryClient();
  const options = {
    onSuccess: (ticket: TechTicket) => setOpen(qc, techToken, ticket),
    onError: (error: unknown) => handleSessionError(qc, techToken, error),
  };
  return {
    status: useMutation({ mutationFn: (body: RepairStatusUpdateInput) => updateStatus(techToken, body), ...options }),
    addItem: useMutation({
      mutationFn: (v: { itemId: string; quantity: number }) => addItem(techToken, v.itemId, v.quantity),
      ...options,
    }),
    removeItem: useMutation({ mutationFn: (lineId: string) => removeItem(techToken, lineId), ...options }),
    photo: useMutation({
      mutationFn: (v: { stage: AddTechAttachmentInput["stage"]; file: File }) => uploadPhoto(techToken, v.stage, v.file),
      ...options,
    }),
  };
}
