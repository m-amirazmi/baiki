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

/** Count of entries still waiting for the server (QUEUED + SYNCING + FAILED needing attention is excluded). */
export function usePendingCount(): number {
  return useLiveQuery(() => counterDb.outbox.where("status").anyOf("QUEUED", "SYNCING").count(), [], 0);
}

/** Replays the outbox on mount, on reconnect and on a timer while online. Mount once, in the shell. */
export function useOutboxSync(enabled: boolean): void {
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!enabled || !online) return;
    let cancelled = false;
    const run = async () => {
      const synced = await processOutbox();
      if (synced > 0 && !cancelled) await queryClient.invalidateQueries({ queryKey: ["repairs"] });
    };
    resetStuckEntries()
      .then(run)
      .catch((error: unknown) => console.error("[counter] outbox sync failed", error));
    const timer = window.setInterval(() => void run(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [enabled, online, queryClient]);
}
