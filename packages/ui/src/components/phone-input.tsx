import type { ComponentProps } from "react";
import { normalizeMyPhone } from "@baiki/shared";
import { cn } from "../lib/utils";
import { Input } from "./ui/input";

export interface PhoneInputProps
  extends Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> {
  /** Normalised digits with the 60 country prefix, e.g. "60123456789". */
  value: string;
  onValueChange: (normalized: string) => void;
}

/** Malaysian phone input: 0123456789 becomes 60123456789. */
export function PhoneInput({ value, onValueChange, className, ...props }: PhoneInputProps) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-4 flex items-center font-mono text-base text-muted-foreground"
      >
        +
      </span>
      <Input
        {...props}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={13}
        placeholder="60123456789"
        value={value}
        onChange={(event) => onValueChange(normalizeMyPhone(event.target.value))}
        className={cn("pl-8 font-mono", className)}
      />
    </div>
  );
}
