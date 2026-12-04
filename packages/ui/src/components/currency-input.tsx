import type { ClipboardEvent, ComponentProps } from "react";
import { SEN_MAX, formatSen, parseSen } from "@baiki/shared";
import { cn } from "../lib/utils";
import { Input } from "./ui/input";

export interface CurrencyInputProps
  extends Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> {
  /** Integer sen (15000 = RM 150.00). */
  value: number;
  onValueChange: (sen: number) => void;
}

/**
 * ATM-style entry: digits shift in from the right, so a numeric keypad is
 * enough and the value is always a valid integer sen amount.
 */
export function CurrencyInput({ value, onValueChange, className, ...props }: CurrencyInputProps) {
  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 10);
    const next = digits === "" ? 0 : Number(digits);
    if (next <= SEN_MAX) onValueChange(next);
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    try {
      onValueChange(parseSen(event.clipboardData.getData("text")));
      event.preventDefault();
    } catch {
      // Not a valid MYR amount: fall through to the default digit handling.
    }
  };

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-4 flex items-center font-mono text-base text-muted-foreground"
      >
        RM
      </span>
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatSen(value, { symbol: false })}
        onChange={(event) => handleChange(event.target.value)}
        onPaste={handlePaste}
        className={cn("pl-14 text-right font-mono", className)}
      />
    </div>
  );
}
