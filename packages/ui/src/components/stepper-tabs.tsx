import type { CSSProperties } from "react";
import { CheckIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";

export interface StepperStep {
  key: string;
  label: string;
}

export interface StepperTabsProps {
  steps: StepperStep[];
  /** Zero-based index of the current step. */
  current: number;
  onStepClick?: (index: number) => void;
  className?: string;
}

/**
 * Numbered step boxes: current (subtle primary tint), complete (check), upcoming (muted).
 * Full width with equal columns: 3 per row on phones (< 768px), one row of every step from 768px up. Labels wrap.
 */
export function StepperTabs({ steps, current, onStepClick, className }: StepperTabsProps) {
  const { t } = useT();
  return (
    <ol
      className={cn("grid grid-cols-3 gap-2 md:grid-cols-[repeat(var(--steps),minmax(0,1fr))]", className)}
      style={{ "--steps": steps.length } as CSSProperties} aria-label={t("nav.stepOf", { current: current + 1, total: steps.length })}>
      {steps.map((step, index) => {
        const complete = index < current;
        const isCurrent = index === current;
        return (
          <li key={step.key} className="min-w-0">
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              disabled={!onStepClick || index > current}
              onClick={() => onStepClick?.(index)}
              className={cn(
                "flex h-(--control-h) w-full select-none items-center gap-2 border px-2 text-left text-xs font-semibold uppercase xl:gap-3 xl:px-3 xl:text-sm xl:tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-default",
                isCurrent && "border-primary/60 bg-primary/15 text-foreground",
                complete && "bg-card/60 text-foreground",
                !isCurrent && !complete && "bg-muted/50 text-muted-foreground",
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center border font-mono text-xs xl:size-7">
                {complete ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className="min-w-0 leading-tight">{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
