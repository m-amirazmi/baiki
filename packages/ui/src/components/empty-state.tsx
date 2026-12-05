import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export interface EmptyStateProps {
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function EmptyState({ icon, children, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 border border-dashed p-8 text-center text-muted-foreground [&_svg]:size-8",
        className,
      )}
    >
      {icon}
      <p className="text-sm">{children}</p>
    </div>
  );
}
