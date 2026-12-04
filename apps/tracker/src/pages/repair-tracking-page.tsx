import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { REPAIR_TOKEN_REGEX } from "@baiki/shared";
import { Button, EmptyState, StatusBadge, useT } from "@baiki/ui";
import { fetchPublicRepair } from "../lib/api";

const route = getRouteApi("/r/$trackingToken");
const POLL_MS = 15_000;
const POLL_WINDOW_MS = 10 * 60_000;

export function RepairTrackingPage() {
  const { t } = useT();
  const { trackingToken } = route.useParams();
  const [startedAt] = useState(() => Date.now());
  const valid = REPAIR_TOKEN_REGEX.test(trackingToken);
  const query = useQuery({
    queryKey: ["public-repair", trackingToken],
    queryFn: () => fetchPublicRepair(trackingToken),
    enabled: valid,
    retry: false,
    refetchInterval: (q) =>
      q.state.data?.kind === "SYNCING" && q.state.dataUpdatedAt - startedAt < POLL_WINDOW_MS ? POLL_MS : false,
  });

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 p-4 md:p-6">
      <header className="afix-accent-bar flex flex-col gap-1 border bg-card p-5">
        <h1 className="text-2xl font-extrabold uppercase tracking-tight">{t("track.title")}</h1>
      </header>
      <TrackingBody
        valid={valid}
        loading={query.isPending}
        error={query.isError}
        data={query.data}
        refetching={query.isFetching}
        stale={query.data?.kind === "SYNCING" && query.dataUpdatedAt - startedAt >= POLL_WINDOW_MS}
        checkedAt={query.dataUpdatedAt}
        onRetry={() => void query.refetch()}
      />
    </main>
  );
}

interface TrackingBodyProps {
  valid: boolean;
  loading: boolean;
  error: boolean;
  data: Awaited<ReturnType<typeof fetchPublicRepair>> | undefined;
  refetching: boolean;
  stale: boolean;
  checkedAt: number;
  onRetry: () => void;
}

function TrackingBody({ valid, loading, error, data, refetching, stale, checkedAt, onRetry }: TrackingBodyProps) {
  const { t } = useT();
  if (!valid) {
    return (
      <div data-testid="tracking-invalid" className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{t("track.invalidTitle")}</h2>
        <EmptyState>{t("track.invalidBody")}</EmptyState>
      </div>
    );
  }
  if (loading) return <EmptyState>{t("track.loading")}</EmptyState>;
  if (error || !data) {
    return (
      <div data-testid="tracking-error" className="flex flex-col gap-3">
        <EmptyState>{t("track.errorBody")}</EmptyState>
        <Button type="button" onClick={onRetry} disabled={refetching}>
          {t("track.checkAgain")}
        </Button>
      </div>
    );
  }
  if (data.kind === "SYNCING") {
    return (
      <div data-testid="tracking-syncing" className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("track.syncingTitle")}</h2>
        <EmptyState>{t("track.syncingBody")}</EmptyState>
        {stale ? <p className="text-sm font-bold">{t("track.syncingStale")}</p> : null}
        <p className="text-sm text-muted-foreground">
          {t("track.lastChecked", { time: new Date(checkedAt).toLocaleTimeString() })}
        </p>
        <Button type="button" onClick={onRetry} disabled={refetching}>
          {t("track.checkAgain")}
        </Button>
      </div>
    );
  }
  const { repair } = data;
  return (
    <section data-testid="tracking-found" className="flex flex-col gap-3 border bg-card p-5">
      <p data-testid="tracking-ticket-number" className="font-mono text-xl font-bold">
        {repair.ticketNumber}
      </p>
      <StatusBadge status={repair.status} className="self-start" />
      <dl className="flex flex-col gap-1 text-sm">
        <dt className="text-muted-foreground">{t("track.outlet")}</dt>
        <dd className="font-bold">{repair.outletName}</dd>
        <dt className="mt-2 text-muted-foreground">{t("common.device")}</dt>
        <dd className="font-bold">{repair.deviceLabel}</dd>
      </dl>
    </section>
  );
}
