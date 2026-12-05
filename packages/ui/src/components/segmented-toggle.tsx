import { cn } from "../lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedToggleProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  "aria-label": string;
  className?: string;
}

/** Joined buttons (EN | MS, DARK | LIGHT). Active segment is filled primary. */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onValueChange,
  className,
  ...props
}: SegmentedToggleProps<T>) {
  return (
    <div role="radiogroup" aria-label={props["aria-label"]} className={cn("flex w-fit", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "-ml-px inline-flex h-(--control-h) min-w-(--control-h) select-none items-center justify-center border px-4 text-sm font-bold uppercase tracking-wider outline-none first:ml-0 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring/60 active:translate-y-px",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-field text-field-foreground hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
