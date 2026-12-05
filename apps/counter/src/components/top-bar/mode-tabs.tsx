import { Link, useRouterState } from "@tanstack/react-router";
import { Badge, Button, cn, useT } from "@baiki/ui";
import { TOPBAR_SLOT, topbarControl, topbarUnderline, topbarUnderlineActive } from "./topbar-control";

interface Mode {
  key: string;
  to: "/" | "/intake";
  label: "nav.sell" | "nav.repair";
  match: (pathname: string) => boolean;
}

const MODES: readonly Mode[] = [
  { key: "sell", to: "/", label: "nav.sell", match: (p) => p === "/" },
  { key: "repair", to: "/intake", label: "nav.repair", match: (p) => p.startsWith("/repairs") || p.startsWith("/intake") },
];


/** Sell | Repair | Trade-in (soon). Rendered in the header on tablet/desktop and in the bottom bar on phones. */
export function ModeTabs({ className, placement = "header" }: { className?: string; placement?: keyof typeof topbarUnderline }) {
  const { t } = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label={t("nav.modes")} className={cn("flex items-center gap-1", className)}>
      {MODES.map((mode) => {
        const active = mode.match(pathname);
        return (
          <Button
            key={mode.key}
            asChild
            variant="ghost"
            data-slot={TOPBAR_SLOT}
            className={cn(topbarControl, topbarUnderline[placement], "font-semibold", active ? cn("text-foreground", topbarUnderlineActive) : "text-muted-foreground")}
          >
            <Link to={mode.to} aria-current={active ? "page" : undefined}>
              {t(mode.label)}
            </Link>
          </Button>
        );
      })}
      <Button type="button" variant="ghost" disabled data-slot={TOPBAR_SLOT} className={cn(topbarControl, "font-semibold text-muted-foreground")}>
        {t("nav.tradeIn")}
        <Badge variant="outline" className="px-1 py-0 text-[0.625rem]">
          {t("nav.soon")}
        </Badge>
      </Button>
    </nav>
  );
}
