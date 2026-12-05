import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";
import { StepperTabs, type StepperStep } from "./stepper-tabs";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "./ui/drawer";

export interface StepProgressProps {
  steps: StepperStep[];
  /** Zero-based index of the current step. */
  current: number;
  onStepClick?: (index: number) => void;
  className?: string;
}

/**
 * Compact phone stepper: "1/6 Customer · Next: Device type" over a segmented progress bar.
 * Tapping it opens a bottom sheet listing every step; finished steps can be revisited from there.
 */
export function StepProgress({ steps, current, onStepClick, className }: StepProgressProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const following = steps[current + 1];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${t("nav.stepOf", { current: current + 1, total: steps.length })}. ${t("nav.showSteps")}`}
        className={cn(
          "flex h-(--control-h) w-full select-none flex-col justify-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
          className,
        )}
      >
        <span className="flex w-full items-center gap-2 text-sm">
          <span className="shrink-0 font-mono text-muted-foreground">
            {current + 1}/{steps.length}
          </span>
          <span className="min-w-0 truncate font-semibold uppercase">{steps[current]?.label}</span>
          {following ? (
            <span className="ml-auto min-w-0 truncate text-xs text-muted-foreground">
              {t("nav.nextStep", { label: following.label })}
            </span>
          ) : null}
          <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground", !following && "ml-auto")} />
        </span>
        <span className="flex w-full gap-1" aria-hidden="true">
          {steps.map((step, index) => (
            <span key={step.key} className={cn("h-1 flex-1", index <= current ? "bg-primary" : "bg-muted")} />
          ))}
        </span>
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerTitle className="px-4 pt-4 text-sm font-semibold uppercase">{t("nav.allSteps")}</DrawerTitle>
          <DrawerDescription className="sr-only">
            {t("nav.stepOf", { current: current + 1, total: steps.length })}
          </DrawerDescription>
          <div className="overflow-y-auto p-4">
            <StepperTabs
              className="grid-cols-1"
              steps={steps}
              current={current}
              onStepClick={
                onStepClick
                  ? (index) => {
                      onStepClick(index);
                      setOpen(false);
                    }
                  : undefined
              }
            />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
