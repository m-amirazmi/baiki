import { createApiClient } from "@baiki/api-client";
import { publicRepairSchema, type PublicRepair } from "@baiki/shared";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:14000";

export const { api } = createApiClient(apiUrl);

export type PublicRepairResult = { kind: "FOUND"; repair: PublicRepair } | { kind: "SYNCING" };

/** A well-formed token the server does not know yet is an offline intake still syncing (SYNCING). */
export async function fetchPublicRepair(trackingToken: string): Promise<PublicRepairResult> {
  const { data, error } = await api.public.repairs({ trackingToken }).get();
  if (error) {
    if (error.status === 404) return { kind: "SYNCING" };
    throw new Error(`Request failed (${String(error.status)})`);
  }
  return { kind: "FOUND", repair: publicRepairSchema.parse(data) };
}
