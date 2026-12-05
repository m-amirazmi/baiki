import { createContext, useContext } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { CounterStaffDto, TerminalStateDto } from "@baiki/shared";
import { counterDb, TERMINAL_NAME_KEY } from "./db";

export interface CounterSession {
  terminal: TerminalStateDto;
  staff: CounterStaffDto;
}

export const SessionContext = createContext<CounterSession | null>(null);

/** Only available below an unlocked shift (rendered inside the shell). */
export function useSession(): CounterSession {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession must be used inside an unlocked counter shift");
  return session;
}

/** Local label chosen at bind time, falling back to a short terminal id. */
export function useTerminalName(terminalId: string): string {
  const stored = useLiveQuery(async () => (await counterDb.kv.get(TERMINAL_NAME_KEY))?.value, [], undefined);
  return typeof stored === "string" && stored.length > 0 ? stored : `TERMINAL-${terminalId.slice(-4).toUpperCase()}`;
}
