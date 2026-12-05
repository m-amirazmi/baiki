import type { ReactNode } from "react";
import { Badge, BrandLogo, Button, cn, useIsPhone, useT } from "@baiki/ui";
import { LockIcon } from "lucide-react";
import { useLock } from "../../lib/auth";
import { BottomNavContext, useBottomNavState } from "../../lib/bottom-nav";
import { useOutboxSync } from "../../lib/use-outbox";
import { useSession, useTerminalName } from "../../lib/session-context";
import { StaffMenu } from "../staff-menu";
import { GlobalSearch } from "./global-search";
import { ModeTabs } from "./mode-tabs";
import { RecordsButton } from "./records-button";
import { TOPBAR_SLOT, topbarControl } from "./topbar-control";

/**
 * Counter layout: one top bar (40px controls + 16px padding, about 72px), the scrolling work area, and on
 * phones a bottom bar with the mode tabs. There is no sidebar (docs/design-system.md 1.1).
 */
export function CounterTopBar({ children }: { children: ReactNode }) {
  const { t } = useT();
  const { terminal, staff } = useSession();
  const terminalName = useTerminalName(terminal.terminalId);
  const isPhone = useIsPhone();
  const lock = useLock();
  const bottomNav = useBottomNavState();
  const showBottomNav = isPhone && !bottomNav.hidden;
  useOutboxSync(true, staff.id);

  return (
    <div
      className={cn(
        "afix-top-bar flex h-dvh w-full flex-col overflow-hidden [--bottom-nav-h:0px]",
        showBottomNav && "max-md:[--bottom-nav-h:calc(3rem+env(safe-area-inset-bottom))]",
      )}
    >
      <header data-testid="counter-top-bar" className="flex shrink-0 items-center gap-2 border-b bg-background px-3 py-4">
        <div className="flex min-w-0 shrink items-center gap-2">
          <BrandLogo className="h-7 shrink-0" alt="AfixGadget" />
          <span className="shrink-0 text-sm font-extrabold uppercase tracking-tight max-lg:hidden">{t("shell.appName")}</span>
          <span className="mx-1 h-6 w-px shrink-0 bg-border max-sm:hidden" aria-hidden="true" />
          <Badge className="shrink-0 font-mono max-sm:hidden">{terminal.outlet.code}</Badge>
          <span className="truncate text-sm font-semibold text-muted-foreground max-xl:hidden">{terminal.outlet.name}</span>
          <Badge variant="outline" className="font-mono max-2xl:hidden">
            {terminalName}
          </Badge>
        </div>
        {isPhone ? null : <ModeTabs className="ml-2 shrink-0" />}
        {/* The search fills whatever width the tabs and the right-hand controls leave; on phones it is an icon pushed right. */}
        <div className="flex min-w-0 flex-1 justify-end md:mx-2">
          <GlobalSearch />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <RecordsButton />
          <StaffMenu />
          <Button
            type="button"
            variant="ghost"
            data-slot={TOPBAR_SLOT}
            aria-label={t("shell.lockCounter")}
            disabled={lock.isPending}
            onClick={() => lock.mutate({ terminal, staff })}
            className={cn(topbarControl, "text-destructive max-2xl:w-(--nav-control-h) max-2xl:px-0")}
          >
            <LockIcon />
            <span className="max-2xl:hidden">{t("shell.lockCounter")}</span>
          </Button>
        </div>
      </header>
      <main className="afix-grid-bg min-h-0 flex-1 overflow-y-auto">
        <BottomNavContext.Provider value={bottomNav.setHidden}>{children}</BottomNavContext.Provider>
      </main>
      {showBottomNav ? (
        <div className="shrink-0 border-t bg-background px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))]">
          {/* Height is --bottom-nav-h (48px + safe area); fixed bars such as the POS cart sit on top of it. */}
          <ModeTabs className="justify-around" placement="bottom" />
        </div>
      ) : null}
    </div>
  );
}
