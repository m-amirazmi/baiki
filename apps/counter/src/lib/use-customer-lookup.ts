import { useQuery } from "@tanstack/react-query";
import { useOnlineStatus } from "@baiki/ui";
import { api } from "./api";
import { unwrap } from "./api-error";
import { isValidPhone } from "./intake-draft";

/**
 * Returning-customer context for intake: name, known devices, open tickets, history. Server-only, so offline (or with
 * an incomplete number) it stays idle and `data` is undefined. One query shared by every intake step.
 */
export function useCustomerLookup(phone: string) {
  const online = useOnlineStatus();
  const valid = isValidPhone(phone);
  const query = useQuery({
    queryKey: ["customer", "lookup", phone],
    queryFn: () => unwrap(api.customers.lookup.get({ query: { phone } })),
    enabled: online && valid,
    networkMode: "online",
    // A miss is never cached: the customer may be created by an intake moments later.
    staleTime: (state) => (state.state.data?.customer ? 60_000 : 0),
  });
  return { ...query, online, valid, data: online && valid ? query.data : undefined };
}

export type CustomerLookup = ReturnType<typeof useCustomerLookup>;
