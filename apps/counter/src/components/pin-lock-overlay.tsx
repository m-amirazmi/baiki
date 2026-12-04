import { useState } from "react";
import { BrandLogo, ConnectionIndicator, PinPad, StatusChip, useOnlineStatus } from "@baiki/ui";
import type { TerminalStateDto } from "@baiki/shared";
import { ApiRequestError } from "../lib/api-error";
import { useUnlock } from "../lib/auth";
import { useTerminalName } from "../lib/session-context";
import { OfflineNotice } from "./offline-notice";

/** Full-screen shift lock. Unlocking is server-only (Argon2id PIN), so offline shows a disabled state. */
export function PinLockOverlay({ terminal }: { terminal: TerminalStateDto }) {
  const online = useOnlineStatus();
  const unlock = useUnlock();
  const terminalName = useTerminalName(terminal.terminalId);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  const submit = (pin: string) => {
    unlock.mutate(pin, {
      onError: (error) => {
        if (error instanceof ApiRequestError && error.status === 429 && error.retryAfterSeconds) {
          setLockedUntil(Date.now() + error.retryAfterSeconds * 1000);
        }
      },
    });
  };

  return (
    <div className="afix-top-bar afix-grid-bg flex min-h-dvh flex-col">
      <div className="flex items-center justify-between gap-4 p-4">
        <StatusChip tone="attention">Counter locked</StatusChip>
        <ConnectionIndicator />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4">
        <BrandLogo className="h-12 self-center" />
        <header className="afix-accent-bar flex flex-col gap-1 border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {terminalName} • {terminal.outlet.code}
          </p>
          <h1 className="text-2xl font-extrabold uppercase tracking-tight">{terminal.outlet.name}</h1>
          <p className="text-sm text-muted-foreground">Enter your 4-digit PIN to start your shift.</p>
        </header>
        <section className="border bg-card p-5">
          {online ? (
            <PinPad
              onComplete={submit}
              disabled={unlock.isPending}
              lockedUntil={lockedUntil}
              error={unlock.error?.message}
            />
          ) : (
            <OfflineNotice>
              PIN unlock needs a network connection. Reconnect to the shop Wi-Fi to unlock this counter.
            </OfflineNotice>
          )}
        </section>
      </main>
    </div>
  );
}
