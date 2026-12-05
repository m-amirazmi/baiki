import { useLiveQuery } from "dexie-react-hooks";
import { useT } from "@baiki/ui";
import { counterDb, type OutboxEntry } from "./db";

/** Name of the cashier who queued a row: cached staff first, then the receipt's cashier name. */
export function useStaffName(entry: OutboxEntry): string {
  const { t } = useT();
  const cached = useLiveQuery(async () => (entry.staffId ? (await counterDb.staff.get(entry.staffId))?.name : undefined), [entry.staffId]);
  const fromReceipt = entry.kind === "SALE" ? entry.receipt.cashierName : null;
  return cached ?? fromReceipt ?? t("outbox.anotherCashier");
}
