import { useState, type ComponentProps, type ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { cn } from "../lib/utils";

export interface SelectableTileProps extends Omit<ComponentProps<"button">, "title"> {
  icon?: ReactNode;
  /** Image URL shown in the icon box. Falls back to `icon` when empty or if it fails to load. */
  imageSrc?: string | null;
  title: ReactNode;
  subtitle?: ReactNode;
  selected?: boolean;
  /** `lg`: taller tile with a 64px image box and larger title, for primary pickers (intake device steps). */
  size?: "default" | "lg";
  /** Small stat line under the subtitle (mono, muted). */
  meta?: ReactNode;
}

/** Large tap target picker. Prefer over radios/selects for 12 options or fewer. */
export function SelectableTile({
  icon,
  imageSrc,
  title,
  subtitle,
  selected = false,
  size = "default",
  meta,
  className,
  type = "button",
  ...props
}: SelectableTileProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(imageSrc) && imageSrc !== failedSrc;
  const lg = size === "lg";
  return (
    <button
      type={type}
      role="radio"
      aria-checked={selected}
      className={cn(
        lg ? "min-h-28 p-4" : "min-h-16 p-3",
        "flex w-full select-none items-center gap-4 border bg-card text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 active:bg-muted disabled:opacity-50",
        selected ? "border-primary bg-muted" : "border-border hover:bg-muted",
        className,
      )}
      {...props}
    >
      {showImage || icon ? (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center overflow-hidden border bg-field",
            lg ? "size-16 [&_svg]:size-8" : "size-12 [&_svg]:size-6",
          )}
        >
          {showImage ? (
            <img
              src={imageSrc ?? undefined}
              alt=""
              loading="lazy"
              className="size-full object-contain"
              onError={() => setFailedSrc(imageSrc ?? null)}
            />
          ) : (
            icon
          )}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("truncate font-bold uppercase tracking-tight", lg ? "text-lg" : "text-base")}>{title}</span>
        {subtitle ? <span className="truncate text-sm text-muted-foreground">{subtitle}</span> : null}
        {meta ? (
          <span className="mt-1 flex min-w-0 flex-wrap gap-x-3 font-mono text-xs text-muted-foreground">{meta}</span>
        ) : null}
      </span>
      {selected ? <CheckIcon className="size-6 shrink-0 text-primary" aria-hidden="true" /> : null}
    </button>
  );
}
