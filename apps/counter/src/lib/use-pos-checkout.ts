import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOnlineStatus, useT } from "@baiki/ui";
import type { CartAction, CartState } from "./pos-cart";
import { canCheckout } from "./pos-cart";
import { errorKey } from "./error-keys";
import { refreshCatalog } from "./pos-queries";
import { submitSale } from "./sale-submit";
import { uuidv7 } from "./uuid";

interface CheckoutContext {
  cart: CartState;
  dispatch: (action: CartAction) => void;
  staffId: string;
  cashierName: string;
  outletId: string;
  outletName: string;
  /** Server rejected the manager PIN: reopen the PIN modal. */
  onPinRejected: (lockedUntil: number | null) => void;
}

/** Checkout state machine. One clientMutationId per cart, kept across retries so replays are idempotent. */
export function usePosCheckout(ctx: CheckoutContext) {
  const { t } = useT();
  const online = useOnlineStatus();
  const queryClient = useQueryClient();
  const mutationId = useRef(uuidv7());
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { cart, dispatch, outletId, onPinRejected } = ctx;

  const submit = async () => {
    if (!canCheckout(cart, online, saving)) return;
    setSaving(true);
    setNotice(null);
    try {
      const result = await submitSale(cart, { ...ctx, clientMutationId: mutationId.current, online });
      switch (result.kind) {
        case "QUEUED":
        case "DIRECT":
          setSubmittedId(mutationId.current);
          break;
        case "CONNECTION_LOST":
          setNotice(t("pos.connectionLost"));
          break;
        case "PIN_REJECTED":
          setNotice(t(errorKey("INVALID_MANAGER_PIN")));
          onPinRejected(result.lockedUntil);
          break;
        case "PRICE_CHANGED": {
          const fresh = await refreshCatalog(outletId, queryClient);
          dispatch({ type: "REPRICE", prices: new Map(fresh.items.map((i) => [i.id, i.sellingPriceSen])) });
          setNotice(t("pos.priceUpdated"));
          break;
        }
        case "ERROR":
          setNotice(t(errorKey(result.code)));
          break;
      }
    } catch (cause) {
      console.error("[counter] checkout failed", cause);
      setNotice(t(errorKey("UNKNOWN")));
    } finally {
      setSaving(false);
    }
  };

  const startNewSale = useCallback(() => {
    mutationId.current = uuidv7();
    setSubmittedId(null);
    setNotice(null);
    dispatch({ type: "CLEAR" });
  }, [dispatch]);

  return { submittedId, saving, notice, setNotice, submit, startNewSale, online };
}
