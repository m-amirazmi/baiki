import { useQuery } from "@tanstack/react-query";
import { useAdmin } from "./admin-context";
import { outletsQuery } from "./queries";

/**
 * Active outlets, plus the subset this admin may act on: owners everywhere,
 * managers only at their own branch (the API enforces the same rule).
 */
export function useOutlets() {
  const admin = useAdmin();
  const { data = [], isPending } = useQuery(outletsQuery(false));
  const actionable = admin.role === "OWNER" ? data : data.filter((outlet) => outlet.id === admin.outletId);
  return { outlets: data, actionable, isPending, isOwner: admin.role === "OWNER", defaultOutletId: admin.outletId ?? "" };
}
