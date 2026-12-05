import { getRouteApi } from "@tanstack/react-router";
import { BrandLogo, ConnectionIndicator, StatusChip, useT } from "@baiki/ui";
import { LoginForm } from "../components/login-form";

const route = getRouteApi("/login");

export function LoginPage() {
  const { t } = useT();
  const { reason } = route.useSearch();
  return (
    <div className="afix-top-bar afix-grid-bg flex min-h-dvh flex-col">
      <div className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-10 p-6 lg:grid-cols-2">
        <section className="flex flex-col justify-center gap-6">
          <BrandLogo className="h-14 self-start" />
          <StatusChip tone="attention">{t("login.eyebrow")}</StatusChip>
          <h1 className="text-4xl font-extrabold uppercase leading-none tracking-tight md:text-6xl">
            {t("login.titleLine1")}
            <br />
            {t("login.titleLine2")}
          </h1>
          <p className="max-w-md text-muted-foreground">{t("login.subtitle")}</p>
        </section>
        <section className="relative isolate flex flex-col justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-6 -z-10 bg-sidebar-primary [clip-path:polygon(18%_0,100%_0,100%_100%,0_100%)] max-lg:hidden"
          />
          <LoginForm forbidden={reason === "forbidden"} />
        </section>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4 font-mono text-xs text-muted-foreground">
        <span className="uppercase">{t("login.version")}</span>
        <ConnectionIndicator />
        <span className="uppercase">{t("login.submitHint")}</span>
      </footer>
    </div>
  );
}
