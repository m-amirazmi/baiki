import { useEffect, useRef } from "react";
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
 * Numbered step boxes: current (accent), complete (check), upcoming (muted).
 * Phones (< 768px) show every step in a 3-column grid with wrapping labels; wider screens use one scrolling row.
 */
export function StepperTabs({ steps, current, onStepClick, className }: StepperTabsProps) {
  const { t } = useT();
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.children[current]?.scrollIntoView?.({ inline: "center", block: "nearest" });
  }, [current]);

  return (
    <ol ref={listRef} className={cn("grid grid-cols-3 gap-2 md:flex md:overflow-x-auto", className)} aria-label={t("nav.stepOf", { current: current + 1, total: steps.length })}>
      {steps.map((step, index) => {
        const complete = index < current;
        const isCurrent = index === current;
        return (
          <li key={step.key} className="min-w-0 md:shrink-0 md:grow xl:grow-0">
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              disabled={!onStepClick || index > current}
              onClick={() => onStepClick?.(index)}
              className={cn(
                "flex h-(--control-h) w-full select-none items-center gap-2 border px-2 text-left text-xs font-semibold uppercase tracking-wide md:gap-3 md:px-3 md:text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-default",
                isCurrent && "border-ring bg-accent text-accent-foreground",
                complete && "bg-card text-foreground",
                !isCurrent && !complete && "bg-muted text-muted-foreground",
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center border font-mono text-xs md:size-7">
                {complete ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className="min-w-0 leading-tight md:whitespace-nowrap">{step.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
