import { useQuery } from "@tanstack/react-query";
import { useOnlineStatus } from "@baiki/ui";
import { api } from "./api";
import { unwrap } from "./api-error";

/**
 * Repair counts of this terminal's outlet for the intake tiles. Online only and not cached in Dexie:
 * offline, the tiles show the taxonomy counts without stats.
 */
export function useRepairStats(outletId: string) {
  const online = useOnlineStatus();
  return useQuery({
    queryKey: ["repair-stats", outletId],
    queryFn: () => unwrap(api.counter["repair-stats"].get()),
    enabled: online,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
