import { Button, EmptyState, useT } from "@baiki/ui";

export function InvalidState() {
  const { t } = useT();
  return (
    <div data-testid="tracking-invalid" className="flex flex-col gap-2">
      <h2 className="text-lg font-bold">{t("track.invalidTitle")}</h2>
      <EmptyState>{t("track.invalidBody")}</EmptyState>
    </div>
  );
}

interface RetryProps {
  refetching: boolean;
  onRetry: () => void;
}

export function ErrorState({ refetching, onRetry }: RetryProps) {
  const { t } = useT();
  return (
    <div data-testid="tracking-error" className="flex flex-col gap-3">
      <EmptyState>{t("track.errorBody")}</EmptyState>
      <Button type="button" onClick={onRetry} disabled={refetching}>
        {t("track.checkAgain")}
      </Button>
    </div>
  );
}

export function SyncingState({ refetching, onRetry, stale, checkedAt }: RetryProps & { stale: boolean; checkedAt: number }) {
  const { t, locale } = useT();
  return (
    <div data-testid="tracking-syncing" className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("track.syncingTitle")}</h2>
      <EmptyState>{t("track.syncingBody")}</EmptyState>
      {stale ? <p className="text-sm font-bold">{t("track.syncingStale")}</p> : null}
      <p className="text-sm text-muted-foreground">
        {t("track.lastChecked", { time: new Date(checkedAt).toLocaleTimeString(locale === "MS" ? "ms-MY" : "en-MY") })}
      </p>
      <Button type="button" onClick={onRetry} disabled={refetching}>
        {t("track.checkAgain")}
      </Button>
    </div>
  );
}
