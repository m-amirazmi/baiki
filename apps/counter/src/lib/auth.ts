import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  authMeSchema,
  type AuthMeDto,
  type CounterStaffDto,
  type TerminalBindInput,
  type TerminalStateDto,
} from "@baiki/shared";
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
      await publishMe(queryClient, { terminal: res.terminal, staff: res.staff, staffExpiresAt: res.expiresAt, lockedStaff: null });
    },
  });
}

/**
 * Locks locally right away. If the server cannot be reached the lock is flushed on reconnect.
 * `handover: true` is "switch staff": logged out, any staff PIN may sign in. Otherwise only the current staff can unlock.
 */
export function useLock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      terminal,
      staff,
      handover = false,
    }: {
      terminal: TerminalStateDto;
      staff: CounterStaffDto;
      handover?: boolean;
    }) => {
      const staffId = staff.id;
      await publishMe(queryClient, { terminal, staff: null, staffExpiresAt: null, lockedStaff: handover ? null : staff });
      try {
        // The staff cookie is still valid here: replay this cashier's queued sales before locking.
        if (navigator.onLine) await processOutbox(staffId);
        await unwrap(handover ? api.auth.pin.switch.post() : api.auth.pin.lock.post());
      } catch (cause) {
        await counterDb.kv.put({ key: PENDING_LOCK_KEY, value: { staffId, handover } });
        console.warn("[counter] lock will sync when online", cause);
      }
    },
  });
}

/** From the lock screen: drops the lock without a PIN so any staff can sign in. Flushed on reconnect if offline. */
export function useSwitchStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (terminal: TerminalStateDto) => {
      await publishMe(queryClient, { terminal, staff: null, staffExpiresAt: null, lockedStaff: null });
      try {
        await unwrap(api.auth.pin.switch.post());
      } catch (cause) {
        await counterDb.kv.put({ key: PENDING_LOCK_KEY, value: { staffId: null, handover: true } });
        console.warn("[counter] switch will sync when online", cause);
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
      await publishMe(queryClient, { terminal: res.terminal, staff: null, staffExpiresAt: null, lockedStaff: null });
    },
  });
}

/** Server-only: removes the terminal and staff cookies from this device, returning it to the bind screen. */
export function useUnbindTerminal() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "online",
    mutationFn: async (staffId: string) => {
      await processOutbox(staffId);
      await unwrap(api.auth.terminal.unbind.post());
      await counterDb.kv.bulkDelete([PENDING_LOCK_KEY, TERMINAL_NAME_KEY]);
      await publishMe(queryClient, { terminal: null, staff: null, staffExpiresAt: null, lockedStaff: null });
    },
  });
}
