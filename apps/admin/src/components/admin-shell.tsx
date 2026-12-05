import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AppShell, Badge, BrandLogo, Button, ConnectionIndicator, LocaleToggle, useT, type NavGroup } from "@baiki/ui";
import { BoxesIcon, LogOutIcon, SettingsIcon, TagsIcon, UsersIcon } from "lucide-react";
import { useAdmin } from "../lib/admin-context";
import { useSignOut } from "../lib/auth";
import { ThemeToggle } from "./theme-toggle";

const TARGETS = { inventory: "/inventory", catalog: "/catalog", staff: "/staff", settings: "/settings" } as const;

const renderFooter = ({ rail }: { rail: boolean }) => (
  <>
    <LocaleToggle rail={rail} />
    <ThemeToggle rail={rail} />
  </>
);

function useNav(): NavGroup[] {
  const { t } = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const item = (key: keyof typeof TARGETS, label: string, icon: ReactNode) => ({
    key,
    label,
    icon,
    href: TARGETS[key],
    active: pathname.startsWith(TARGETS[key]),
  });
  return [
    {
      label: t("nav.stock"),
      items: [item("inventory", t("nav.inventory"), <BoxesIcon />), item("catalog", t("nav.catalog"), <TagsIcon />)],
    },
    {
      label: t("nav.administration"),
      items: [item("staff", t("nav.staff"), <UsersIcon />), item("settings", t("nav.settings"), <SettingsIcon />)],
    },
  ];
}

/** Backoffice frame: nav, scope badge (branch or all branches) and sign-out. Online-only. */
export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const admin = useAdmin();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const nav = useNav();

  return (
    <AppShell
      nav={nav}
      // The sidebar is dark in both themes, so the white artwork is always the legible one here.
      brand={<BrandLogo variant="white" alt="AfixGadget Baiki" />}
      renderLink={({ item, className, children: content }) => (
        <Link
          to={TARGETS[item.key as keyof typeof TARGETS]}
          title={item.label}
          className={className}
          aria-current={item.active ? "page" : undefined}
        >
          {content}
        </Link>
      )}
      sidebarFooter={renderFooter}
      headerLeft={
        <div className="flex min-w-0 items-center gap-2">
          <Badge className="shrink-0 font-mono">{admin.outlet?.code ?? t("shell.allBranches")}</Badge>
          <span className="truncate text-base font-extrabold uppercase tracking-tight">{admin.outlet?.name ?? t(`role.${admin.role}`)}</span>
        </div>
      }
      headerRight={
        <>
          <ConnectionIndicator />
          <div className="flex min-w-0 flex-col text-right max-md:hidden">
            <span className="max-w-40 truncate text-sm font-bold">{admin.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{t(`role.${admin.role}`)}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            aria-label={t("shell.signOut")}
            disabled={signOut.isPending}
            onClick={() => signOut.mutate(undefined, { onSettled: () => void navigate({ to: "/login", search: {} }) })}
          >
            <LogOutIcon />
            <span className="max-lg:hidden">{t("shell.signOut")}</span>
          </Button>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">{children}</div>
    </AppShell>
  );
}
