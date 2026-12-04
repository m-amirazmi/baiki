import type { ReactNode } from "react";
import { SessionContext, type CounterSession } from "./session-context";

export function SessionProvider({ value, children }: { value: CounterSession; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
