import { useState, type ReactNode } from "react";
import { ChevronsLeftIcon, ChevronsRightIcon, MenuIcon } from "lucide-react";
import { useIsPhone, useMediaQuery } from "../hooks/use-media-query";
import { cn } from "../lib/utils";
import { SidebarNav, type NavGroup, type NavLinkRenderer } from "./sidebar-nav";
import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./ui/sheet";

export interface AppShellProps {
  nav: NavGroup[];
  renderLink?: NavLinkRenderer;
  brand?: ReactNode;
  /** Left of the header: branch name, terminal badge, HQ badge. */
  headerLeft?: ReactNode;
  /** Right of the header: connection indicator, staff dropdown, lock button. */
  headerRight?: ReactNode;
  /** Sidebar footer: EN/MS + DARK/LIGHT toggles. Receives `{ rail }` when a function. */
  sidebarFooter?: ReactNode | ((ctx: { rail: boolean }) => ReactNode);
  labels?: { collapse: string; expand: string; menu: string };
  children: ReactNode;
}

const defaultLabels = { collapse: "Collapse menu", expand: "Expand menu", menu: "Menu" };

/**
 * 4px yellow top bar, header, and a sidebar that is full (>= 1280px),
 * an icon rail (768-1279px) or an off-canvas drawer (< 768px).
 */
export function AppShell({
  nav,
  renderLink,
  brand,
  headerLeft,
  headerRight,
  sidebarFooter,
  labels = defaultLabels,
  children,
}: AppShellProps) {
  const isPhone = useIsPhone();
  const isDesktop = useMediaQuery("(min-width: 1280px)");
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const rail = !isDesktop || collapsed;

  const sidebar = (inRail: boolean) => (
    <div className="flex h-full flex-col gap-6 bg-sidebar p-3 text-sidebar-foreground">
      <div className={cn("flex h-(--control-h) items-center px-2 font-extrabold uppercase tracking-tight", inRail && "justify-center px-0")}>
        {brand}
      </div>
      {/* On phones the drawer closes as soon as a nav item is chosen. */}
      <div className="flex min-h-0 flex-1 flex-col" onClick={() => (isPhone ? setDrawerOpen(false) : undefined)}>
        <SidebarNav groups={nav} rail={inRail} renderLink={renderLink} className="flex-1 overflow-y-auto" />
      </div>
      {sidebarFooter ? (
        <div className="flex flex-col gap-2">
          {typeof sidebarFooter === "function" ? sidebarFooter({ rail: inRail }) : sidebarFooter}
        </div>
      ) : null}
      {isDesktop ? (
        <Button
          type="button"
          variant="ghost"
          size={inRail ? "icon" : "default"}
          aria-label={collapsed ? labels.expand : labels.collapse}
          onClick={() => setCollapsed((value) => !value)}
          className="justify-start text-sidebar-foreground hover:bg-sidebar-accent"
        >
          {collapsed ? <ChevronsRightIcon /> : <ChevronsLeftIcon />}
          {inRail ? null : labels.collapse}
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="afix-top-bar flex h-dvh w-full flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1">
        {isPhone ? (
          <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
            <SheetContent side="left" className="w-72 max-w-[85vw] gap-0 bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">{labels.menu}</SheetTitle>
              <SheetDescription className="sr-only">{labels.menu}</SheetDescription>
              {sidebar(false)}
            </SheetContent>
          </Sheet>
        ) : (
          <aside className={cn("shrink-0 border-r border-sidebar-border", rail ? "w-20" : "w-64")}>{sidebar(rail)}</aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b bg-card px-4">
            <div className="flex min-w-0 items-center gap-3">
              {isPhone ? (
                <Button type="button" variant="ghost" size="icon" aria-label={labels.menu} onClick={() => setDrawerOpen(true)}>
                  <MenuIcon />
                </Button>
              ) : null}
              {headerLeft}
            </div>
            <div className="flex items-center gap-3">{headerRight}</div>
          </header>
          <main className="afix-grid-bg min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </div>
  );
}
