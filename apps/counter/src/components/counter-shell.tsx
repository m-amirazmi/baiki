import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { AppShell, Badge, BrandLogo, Button, ConnectionIndicator, LocaleToggle, useT, type NavGroup } from "@baiki/ui";
import { ClipboardListIcon, LockIcon, ReceiptIcon, ShoppingCartIcon, WrenchIcon } from "lucide-react";
import { useLock } from "../lib/auth";
import { usePendingCount, useOutboxSync, useUnsyncedSaleCount } from "../lib/use-outbox";
import { useSession, useTerminalName } from "../lib/session-context";
import { StaffMenu } from "./staff-menu";
import { ThemeToggle } from "./theme-toggle";

const renderFooter = ({ rail }: { rail: boolean }) => (
  <>
    <LocaleToggle rail={rail} />
    <ThemeToggle rail={rail} />
  </>
);

const TARGETS = { pos: "/", sales: "/sales", intake: "/intake", repairs: "/repairs" } as const;

function useNav(): NavGroup[] {
  const { t } = useT();
  const unsyncedSales = useUnsyncedSaleCount();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));
  return [
    {
      label: t("nav.operations"),
      items: [
        { key: "pos", label: t("nav.pos"), icon: <ShoppingCartIcon />, href: TARGETS.pos, active: active(TARGETS.pos) },
        {
          key: "sales",
          label: t("nav.sales"),
          icon: (
            <span className="relative inline-flex">
              <ReceiptIcon />
              {unsyncedSales > 0 ? (
                <span data-testid="unsynced-sales" className="absolute -top-2 -right-2 bg-destructive px-1 font-mono text-xs font-bold text-destructive-foreground">
                  {unsyncedSales}
                </span>
              ) : null}
            </span>
          ),
          href: TARGETS.sales,
          active: active(TARGETS.sales),
        },
        { key: "intake", label: t("nav.intake"), icon: <WrenchIcon />, href: TARGETS.intake, active: active(TARGETS.intake) },
        { key: "repairs", label: t("nav.repairs"), icon: <ClipboardListIcon />, href: TARGETS.repairs, active: active(TARGETS.repairs) },
      ],
    },
  ];
}

export function CounterShell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const { terminal, staff } = useSession();
  const terminalName = useTerminalName(terminal.terminalId);
  const nav = useNav();
  const lock = useLock();
  const pending = usePendingCount();
  useOutboxSync(true, staff.id);

  return (
    <AppShell
      nav={nav}
      // The sidebar is dark in both themes, so the white artwork is always the legible one here.
      brand={<BrandLogo variant="white" alt="AfixGadget Baiki" />}
      renderLink={({ item, className, children: content }) => {
        const to = TARGETS[item.key as keyof typeof TARGETS];
        return (
          <Link to={to} title={item.label} className={className} aria-current={item.active ? "page" : undefined}>
            {content}
          </Link>
        );
      }}
      sidebarFooter={renderFooter}
      headerLeft={
        <div className="flex min-w-0 items-center gap-2">
          <Badge className="shrink-0 font-mono">{terminal.outlet.code}</Badge>
          <span className="truncate text-base font-extrabold uppercase tracking-tight">{terminal.outlet.name}</span>
          <Badge variant="outline" className="font-mono max-sm:hidden">
            {terminalName}
          </Badge>
        </div>
      }
      headerRight={
        <>
          <ConnectionIndicator pendingCount={pending} />
          <StaffMenu />
          <Button
            type="button"
            variant="destructive"
            aria-label={t("shell.lockCounter")}
            disabled={lock.isPending}
            onClick={() => lock.mutate({ terminal, staffId: staff.id })}
          >
            <LockIcon />
            <span className="max-lg:hidden">{t("shell.lockCounter")}</span>
          </Button>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
