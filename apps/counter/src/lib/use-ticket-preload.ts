import { useEffect, useRef } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useT } from "@baiki/ui";
import type { ReadyRepairRow } from "./db";
import type { CartAction } from "./pos-cart";

interface TicketPreloadOptions {
  /** READY tickets of this branch; `undefined` while still loading. */
  rows: ReadyRepairRow[] | undefined;
  /** Tickets already in the cart or in an unsynced sale on this device. */
  excludeIds: ReadonlySet<string>;
  dispatch: (action: CartAction) => void;
  onNotice: (message: string) => void;
}

/** Collect & pay: puts the `?ticket=` repair in the cart once, then clears the param. */
export function useTicketPreload({ rows, excludeIds, dispatch, onNotice }: TicketPreloadOptions): void {
  const { t } = useT();
  const navigate = useNavigate();
  const ticket = useSearch({ from: "/", select: (s) => s.ticket });
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ticket || rows === undefined || handled.current === ticket) return;
    handled.current = ticket;
    const row = rows.find((r) => r.id === ticket);
    if (!row) onNotice(t("pos.ticketNotReady"));
    else if (excludeIds.has(ticket)) onNotice(t("pos.ticketAlreadyInCart"));
    else dispatch({ type: "ADD_TICKET", ticket: row });
    void navigate({ to: "/", search: {}, replace: true });
  }, [ticket, rows, excludeIds, dispatch, onNotice, navigate, t]);
}
