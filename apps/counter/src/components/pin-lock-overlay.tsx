import { useState } from "react";
import { BrandLogo, Button, ConnectionIndicator, PinPad, StatusChip, useOnlineStatus, useT } from "@baiki/ui";
import { UsersIcon } from "lucide-react";
import type { CounterStaffDto, TerminalStateDto } from "@baiki/shared";
import { ApiRequestError } from "../lib/api-error";
import { useSwitchStaff, useUnlock } from "../lib/auth";
import { useTerminalName } from "../lib/session-context";
import { OfflineNotice } from "./offline-notice";

/** Full-screen shift lock. Unlocking is server-only (Argon2id PIN), so offline shows a disabled state. */
export function PinLockOverlay({
  terminal,
  lockedStaff,
}: {
  terminal: TerminalStateDto;
  lockedStaff: CounterStaffDto | null;
}) {
  const { t } = useT();
  const online = useOnlineStatus();
  const unlock = useUnlock();
  const switchStaff = useSwitchStaff();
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
    <div data-testid="pin-lock" className="afix-top-bar afix-grid-bg flex min-h-dvh flex-col">
      <div className="flex items-center justify-between gap-4 p-4">
        <StatusChip tone="attention">{t("pin.lockedTitle")}</StatusChip>
        <ConnectionIndicator />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4">
        <BrandLogo className="h-12 self-center" />
        <header className="afix-accent-bar flex flex-col gap-1 border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {terminalName} • {terminal.outlet.code}
          </p>
          <h1 className="text-2xl font-extrabold uppercase tracking-tight">{lockedStaff?.name ?? terminal.outlet.name}</h1>
          <p className="text-sm text-muted-foreground">
            {lockedStaff ? t("pin.lockedBy", { name: lockedStaff.name }) : t("pin.enterPin")}
          </p>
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
            <OfflineNotice>{t("pin.unlockOffline")}</OfflineNotice>
          )}
        </section>
        {lockedStaff ? (
          <Button type="button" variant="outline" disabled={switchStaff.isPending} onClick={() => switchStaff.mutate(terminal)}>
            <UsersIcon />
            {t("shell.switchStaff")}
          </Button>
        ) : null}
      </main>
    </div>
  );
}
