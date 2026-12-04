import { Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button, Skeleton } from "@baiki/ui";
import { RefreshCwIcon } from "lucide-react";
import { meQuery } from "../lib/queries";
import { SessionProvider } from "../lib/session";
import { CounterShell } from "./counter-shell";
import { OfflineNotice } from "./offline-notice";
import { PinLockOverlay } from "./pin-lock-overlay";

/** Gate: unbound terminal -> /bind, locked shift -> PIN overlay, unlocked -> shell. */
export function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: me, error, isPending, refetch, isFetching } = useQuery(meQuery());

  if (pathname === "/bind") return <Outlet />;

  if (isPending) {
    return (
      <div className="afix-top-bar flex min-h-dvh flex-col gap-4 p-6">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-(--control-h) w-64" />
      </div>
    );
  }

  if (error || !me) {
    return (
      <div className="afix-top-bar flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
        <div className="flex w-full max-w-md flex-col gap-4">
          <OfflineNotice>
            This counter has not synced yet and the server is unreachable. Connect to the network once to load the
            branch binding.
          </OfflineNotice>
          <Button type="button" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCwIcon />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!me.terminal) return <Navigate to="/bind" />;
  if (!me.staff) return <PinLockOverlay terminal={me.terminal} />;

  return (
    <SessionProvider value={{ terminal: me.terminal, staff: me.staff }}>
      <CounterShell>
        <Outlet />
      </CounterShell>
    </SessionProvider>
  );
}
