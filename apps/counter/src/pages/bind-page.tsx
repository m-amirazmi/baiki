import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BrandLogo, ConnectionIndicator, Skeleton, StatusChip, useT } from "@baiki/ui";
import { BindForm } from "../components/bind-form";
import { BindStatusCards } from "../components/bind-status-cards";
import { OfflineNotice } from "../components/offline-notice";
import { meQuery, outletsQuery } from "../lib/queries";

export function BindPage() {
  const { t } = useT();
  const outlets = useQuery(outletsQuery());
  const me = useQuery(meQuery());
  const [outletId, setOutletId] = useState("");
  const terminal = me.data?.terminal ?? null;

  return (
    <div className="afix-top-bar afix-grid-bg flex min-h-dvh flex-col">
      <div className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-10 p-6 lg:grid-cols-2">
        <section className="flex flex-col justify-center gap-6">
          <BrandLogo className="h-14 self-start" />
          <StatusChip tone="attention">{t("bind.eyebrow")}</StatusChip>
          <h1 className="text-4xl font-extrabold uppercase leading-none tracking-tight md:text-6xl">
            {t("bind.titleLine1")}
            <br />
            {t("bind.titleLine2")}
          </h1>
          <p className="max-w-md text-muted-foreground">
            {t("bind.subtitle")}
          </p>
          <BindStatusCards terminal={terminal} outlets={outlets.data ?? []} selectedOutletId={outletId} />
        </section>
        <section className="relative isolate flex flex-col justify-center">
          <div
            aria-hidden="true"
            data-testid="bind-diagonal"
            className="absolute -inset-6 -z-10 bg-sidebar-primary [clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)] max-lg:hidden"
          />
          {outlets.isPending ? (
            <Skeleton className="h-96 w-full" />
          ) : outlets.data ? (
            <BindForm outlets={outlets.data} outletId={outletId} onOutletChange={setOutletId} />
          ) : (
            <OfflineNotice>{t("bind.branchesUnavailable")}</OfflineNotice>
          )}
        </section>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4 font-mono text-xs text-muted-foreground">
        <span className="uppercase">{t("bind.version")}</span>
        <ConnectionIndicator />
        <span className="uppercase">{t("bind.submitHint")}</span>
      </footer>
    </div>
  );
}
