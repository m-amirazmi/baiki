import type { ReactNode } from "react";
import { BrandLogo, LocaleToggle } from "@baiki/ui";

interface TrackerHeaderProps {
  title: string;
  /** Extra header content under the title (ticket number, status). */
  children?: ReactNode;
}

/** Phone-first header: brand logo + EN/MS toggle, then the page title with the yellow accent bar. */
export function TrackerHeader({ title, children }: TrackerHeaderProps) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <BrandLogo />
        <div className="w-32">
          <LocaleToggle />
        </div>
      </div>
      <div className="afix-accent-bar flex flex-col gap-2 border bg-card p-5">
        <h1 className="text-2xl font-extrabold uppercase tracking-tight">{title}</h1>
        {children}
      </div>
    </header>
  );
}
