import type { ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

const dotVariants = cva("inline-block size-2 shrink-0", {
  variants: {
    tone: {
      ok: "bg-success",
      attention: "bg-ring",
      error: "bg-destructive",
      neutral: "bg-muted-foreground",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type StatusTone = NonNullable<VariantProps<typeof dotVariants>["tone"]>;

export interface StatusChipProps {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}

/** Square dot + uppercase mono text, e.g. "■ TERMINAL ACTIVE". */
export function StatusChip({ tone, children, className }: StatusChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest",
        className,
      )}
    >
      <span className={dotVariants({ tone })} aria-hidden="true" />
      {children}
    </span>
  );
}
