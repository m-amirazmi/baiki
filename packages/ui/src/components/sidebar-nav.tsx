import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export interface NavItem {
  key: string;
  label: string;
  icon: ReactNode;
  href?: string;
  active?: boolean;
  onSelect?: () => void;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Lets apps plug in router links (e.g. TanStack `Link`) without coupling the UI package. */
export type NavLinkRenderer = (props: { item: NavItem; className: string; children: ReactNode }) => ReactNode;

export interface SidebarNavProps {
  groups: NavGroup[];
  /** Icon-rail mode: icons only, labels exposed through aria-label/title. */
  rail?: boolean;
  renderLink?: NavLinkRenderer;
  className?: string;
}

function itemClass(active: boolean | undefined, rail: boolean): string {
  return cn(
    "flex h-(--control-h) select-none items-center gap-3 px-3 text-sm font-semibold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-ring active:bg-sidebar-accent [&_svg]:size-5 [&_svg]:shrink-0",
    rail && "justify-center px-0",
    active
      ? "bg-sidebar-primary text-sidebar-primary-foreground"
      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
  );
}

export function SidebarNav({ groups, rail = false, renderLink, className }: SidebarNavProps) {
  return (
    <nav className={cn("flex flex-col gap-6", className)}>
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-2">
          {rail ? (
            <div className="mx-auto h-px w-6 bg-sidebar-border" />
          ) : (
            <p className="px-3 text-xs font-semibold uppercase tracking-widest text-sidebar-foreground/60">
              {group.label}
            </p>
          )}
          {group.items.map((item) => {
            const linkClass = itemClass(item.active, rail);
            const content = (
              <>
                {item.icon}
                {rail ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
              </>
            );
            if (renderLink) return <span key={item.key}>{renderLink({ item, className: linkClass, children: content })}</span>;
            return item.href ? (
              <a
                key={item.key}
                href={item.href}
                title={item.label}
                aria-current={item.active ? "page" : undefined}
                className={linkClass}
                onClick={item.onSelect}
              >
                {content}
              </a>
            ) : (
              <button
                key={item.key}
                type="button"
                title={item.label}
                aria-current={item.active ? "page" : undefined}
                className={linkClass}
                onClick={item.onSelect}
              >
                {content}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
