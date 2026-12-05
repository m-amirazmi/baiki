import { queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import type { TechTicket } from "@baiki/shared";
import { ApiRequestError } from "./api-error";
import { getTechTicket } from "./tech-api";

/** What the workbench can show for a tech token. A missing token (404) surfaces as a query error. */
export type TechState =
  | { kind: "OPEN"; ticket: TechTicket }
  | { kind: "LOCKED"; expired: boolean }
  | { kind: "CLOSED" };


async function loadState(techToken: string): Promise<TechState> {
  try {
    return { kind: "OPEN", ticket: await getTechTicket(techToken) };
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return { kind: "LOCKED", expired: false };
    if (error instanceof ApiRequestError && error.status === 409 && error.code === "TICKET_CLOSED") return { kind: "CLOSED" };
    throw error;
  }
}

const techOptions = (techToken: string) =>
  queryOptions({
    queryKey: ["tech-ticket", techToken],
    queryFn: (): Promise<TechState> => loadState(techToken),
    retry: false,
    staleTime: 30_000,
  });

export const useTechState = (techToken: string, enabled: boolean) => useQuery({ ...techOptions(techToken), enabled });

export const setTechState = (qc: QueryClient, techToken: string, state: TechState): void => {
  qc.setQueryData(techOptions(techToken).queryKey, state);
};

export const setOpen = (qc: QueryClient, techToken: string, ticket: TechTicket): void =>
  setTechState(qc, techToken, { kind: "OPEN", ticket });

/** A 401 from any workbench call means the 8-hour session is gone: go back to the PIN pad. */
export function handleSessionError(qc: QueryClient, techToken: string, error: unknown): void {
  if (error instanceof ApiRequestError && error.status === 401) {
    setTechState(qc, techToken, { kind: "LOCKED", expired: true });
  }
}

