import type { ComponentProps, ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { cn } from "../lib/utils";

export interface SelectableTileProps extends Omit<ComponentProps<"button">, "title"> {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  selected?: boolean;
}

/** Large tap target picker. Prefer over radios/selects for 12 options or fewer. */
export function SelectableTile({
  icon,
  title,
  subtitle,
  selected = false,
  className,
  type = "button",
  ...props
}: SelectableTileProps) {
  return (
    <button
      type={type}
      role="radio"
      aria-checked={selected}
      className={cn(
        "flex min-h-16 w-full select-none items-center gap-4 border bg-card p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 active:bg-muted disabled:opacity-50",
        selected ? "border-foreground bg-muted" : "border-border hover:bg-muted/50",
        className,
      )}
      {...props}
    >
      {icon ? (
        <span className="flex size-12 shrink-0 items-center justify-center border bg-field [&_svg]:size-6">{icon}</span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-bold uppercase tracking-tight">{title}</span>
        {subtitle ? <span className="truncate text-sm text-muted-foreground">{subtitle}</span> : null}
      </span>
      {selected ? <CheckIcon className="size-6 shrink-0" aria-hidden="true" /> : null}
    </button>
  );
}
