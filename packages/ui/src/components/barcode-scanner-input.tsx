import { useState, type ComponentProps } from "react";
import { ScanBarcodeIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { Input } from "./ui/input";

export interface BarcodeScannerInputProps
  extends Omit<ComponentProps<typeof Input>, "value" | "onChange" | "onSubmit"> {
  /** Fired when a code is committed with Enter (HID wedge scanners end with Enter). */
  onScan: (code: string) => void;
}

/** Field that stays focused for a barcode wedge; suppresses the on-screen keyboard by default. */
export function BarcodeScannerInput({
  onScan,
  className,
  inputMode = "none",
  autoFocus = true,
  ...props
}: BarcodeScannerInputProps) {
  const [value, setValue] = useState("");
  return (
    <div className="relative">
      <ScanBarcodeIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        {...props}
        type="text"
        inputMode={inputMode}
        autoFocus={autoFocus}
        autoComplete="off"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          props.onKeyDown?.(event);
          if (event.key !== "Enter") return;
          event.preventDefault();
          const code = value.trim();
          if (code) onScan(code);
          setValue("");
        }}
        className={cn("pl-12 font-mono", className)}
      />
    </div>
  );
}
