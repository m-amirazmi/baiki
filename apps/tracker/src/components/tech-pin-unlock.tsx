import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PinPad, useOnlineStatus, useT } from "@baiki/ui";
import { ApiRequestError } from "../lib/api-error";
import { unlockTech } from "../lib/tech-api";
import { setOpen, setTechState } from "../lib/tech-state";

/** PIN gate for `/t/$techToken`. 401 shows the attempts left, 429 starts the lockout countdown, 409 means a closed ticket. */
export function TechPinUnlock({ techToken, expired }: { techToken: string; expired: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const unlock = useMutation({
    mutationFn: (pin: string) => unlockTech(techToken, pin),
    onSuccess: (res) => setOpen(qc, techToken, res.ticket),
    onError: (e: unknown) => {
      if (!(e instanceof ApiRequestError)) return setError(t("apiError.UNKNOWN"));
      if (e.status === 409 && e.code === "TICKET_CLOSED") {
        setTechState(qc, techToken, { kind: "CLOSED" });
      } else if (e.status === 429) {
        setLockedUntil(Date.now() + (e.retryAfterSeconds ?? 60) * 1000);
        setError(undefined);
      } else if (e.status === 401) {
        setError(
          e.remainingAttempts === undefined
            ? t("tech.error.INVALID_PIN")
            : t("tech.invalidPin", { remaining: e.remainingAttempts }),
        );
      } else {
        setError(e.network ? t("apiError.NETWORK") : t("apiError.UNKNOWN"));
      }
    },
  });
  return (
    <section data-testid="tech-unlock" className="flex flex-col gap-4 border bg-card p-5">
      <h2 className="text-lg font-bold">{t("tech.unlockTitle")}</h2>
      <p className="text-sm text-muted-foreground">{expired ? t("tech.expired") : t("tech.unlockBody")}</p>
      {online ? null : <p role="status" className="text-sm font-bold text-destructive">{t("tech.offline")}</p>}
      <PinPad
        onComplete={(pin) => {
          setError(undefined);
          unlock.mutate(pin);
        }}
        disabled={unlock.isPending || !online}
        error={error}
        lockedUntil={lockedUntil}
      />
    </section>
  );
}
