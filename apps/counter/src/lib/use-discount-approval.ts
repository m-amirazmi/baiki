import { useCallback, useState } from "react";
import { useT } from "@baiki/ui";
import { api } from "./api";
import { ApiRequestError, unwrap } from "./api-error";
import { errorKey } from "./error-keys";

/**
 * Manager PIN modal state for a discount. `verify` calls the server; the PIN is handed to `onApproved`
 * (held in memory by the cart) and is never persisted.
 */
export function useDiscountApproval(onApproved: (pin: string, approverName: string) => void) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);

  const verify = useCallback(
    async (pin: string) => {
      try {
        const approval = await unwrap(api.auth["manager-pin"].verify.post({ pin }));
        onApproved(pin, approval.approverName);
      } catch (cause) {
        if (!(cause instanceof ApiRequestError)) throw cause;
        if (cause.status === 429) {
          setLockedUntil(Date.now() + (cause.retryAfterSeconds ?? 60) * 1000);
          throw new Error(t(errorKey("PIN_LOCKED")), { cause });
        }
        throw new Error(t(cause.status === 403 ? "pin.rejected" : errorKey(cause.code)), { cause });
      }
    },
    [onApproved, t],
  );

  return { open, setOpen, lockedUntil, setLockedUntil, verify };
}
