import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useOnlineStatus } from "@baiki/ui";
import { counterDb, type OutboxEntry } from "./db";
import { processOutbox, resetStuckEntries } from "./outbox";

const POLL_MS = 15_000;

/** Live outbox rows, newest first. */
export function useOutboxEntries(): OutboxEntry[] {
  return useLiveQuery(() => counterDb.outbox.orderBy("createdAt").reverse().toArray(), [], []);
}

/** Count of entries still waiting for the server (QUEUED + SYNCING). */
export function usePendingCount(): number {
  return useLiveQuery(() => counterDb.outbox.where("status").anyOf("QUEUED", "SYNCING").count(), [], 0);
}

/** Sales that need the cashier: queued, syncing or failed (paid sales must never silently disappear). */
export function useUnsyncedSaleCount(): number {
  return useLiveQuery(
    async () => (await counterDb.outbox.where("kind").equals("SALE").toArray()).filter((e) => e.status !== "SYNCED").length,
    [],
    0,
  );
}

/** Replays the outbox on mount, on reconnect and on a timer while online. Mount once, in the shell. */
export function useOutboxSync(enabled: boolean, staffId: string | null): void {
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled || !online) return;
    let cancelled = false;
    const run = async () => {
      const synced = await processOutbox(staffId);
      if (synced > 0 && !cancelled) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["repairs"] }),
          queryClient.invalidateQueries({ queryKey: ["pos"] }),
          queryClient.invalidateQueries({ queryKey: ["sales"] }),
        ]);
      }
    };
    resetStuckEntries()
      .then(run)
      .catch((error: unknown) => console.error("[counter] outbox sync failed", error));
    const timer = window.setInterval(() => void run(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, online, queryClient, staffId]);
}
