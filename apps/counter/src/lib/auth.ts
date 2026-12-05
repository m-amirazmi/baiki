import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authMeSchema, type AuthMeDto, type TerminalBindInput, type TerminalStateDto } from "@baiki/shared";
import { api } from "./api";
import { unwrap } from "./api-error";
import { counterDb, ME_KEY, PENDING_LOCK_KEY, TERMINAL_NAME_KEY } from "./db";
import { processOutbox } from "./outbox";
import { meQuery } from "./queries";

const ME_QUERY_KEY = meQuery().queryKey;

async function publishMe(queryClient: ReturnType<typeof useQueryClient>, me: AuthMeDto): Promise<void> {
  await counterDb.kv.put({ key: ME_KEY, value: authMeSchema.parse(me) });
  queryClient.setQueryData(ME_QUERY_KEY, me);
}

/** Server-only: sets the staff cookie and mirrors the session so the shift survives going offline. */
export function useUnlock() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "online",
    mutationFn: async (pin: string) => {
      const res = await unwrap(api.auth.pin.unlock.post({ pin }));
      await counterDb.kv.delete(PENDING_LOCK_KEY);
      await publishMe(queryClient, { terminal: res.terminal, staff: res.staff, staffExpiresAt: res.expiresAt });
    },
  });
}

/** Locks locally right away. If the server cannot be reached the lock is flushed on reconnect. */
export function useLock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ terminal, staffId }: { terminal: TerminalStateDto; staffId: string }) => {
      await publishMe(queryClient, { terminal, staff: null, staffExpiresAt: null });
      try {
        // The staff cookie is still valid here: replay this cashier's queued sales before locking.
        if (navigator.onLine) await processOutbox(staffId);
        await unwrap(api.auth.pin.lock.post());
      } catch (cause) {
        await counterDb.kv.put({ key: PENDING_LOCK_KEY, value: { staffId } });
        console.warn("[counter] lock will sync when online", cause);
      }
    },
  });
}

export function useBindTerminal() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "online",
    mutationFn: async (input: TerminalBindInput & { terminalName: string }) => {
      const { terminalName, ...credentials } = input;
      const res = await unwrap(api.auth.terminal.bind.post(credentials));
      await counterDb.kv.put({ key: TERMINAL_NAME_KEY, value: terminalName.trim() });
      await counterDb.kv.delete(PENDING_LOCK_KEY);
      await publishMe(queryClient, { terminal: res.terminal, staff: null, staffExpiresAt: null });
    },
  });
}
