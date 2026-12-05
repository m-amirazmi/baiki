import { Link, useRouterState } from "@tanstack/react-router";
import { Button, useT } from "@baiki/ui";
import { ClipboardListIcon, PlusIcon } from "lucide-react";

const SECTIONS = [
  { to: "/intake", label: "repairQueue.newIntake", icon: <PlusIcon /> },
  { to: "/repairs", label: "repairQueue.title", icon: <ClipboardListIcon /> },
] as const;

/** Repair tab sections: New intake first (the default), then the repair list. */
export function RepairSubNav() {
  const { t } = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label={t("repairQueue.sections")} className="flex w-fit flex-wrap gap-2">
      {SECTIONS.map((section) => {
        const active = pathname.startsWith(section.to);
        return (
          <Button key={section.to} asChild variant={active ? "default" : "outline"}>
            <Link to={section.to} aria-current={active ? "page" : undefined}>
              {section.icon}
              {t(section.label)}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
