import { useCallback, useEffect, useRef, useState } from "react";
import { DeleteIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

export interface PinPadProps {
  /** Called once with the full PIN. The pad clears itself afterwards. */
  onComplete: (pin: string) => void;
  length?: number;
  disabled?: boolean;
  error?: string;
  /** Epoch ms until which input is locked (PIN lockout countdown). */
  lockedUntil?: number | null;
  labels?: { clear: string; backspace: string; lockedFor: (seconds: number) => string };
  className?: string;
}

const defaultLabels = {
  clear: "ESC",
  backspace: "Backspace",
  lockedFor: (seconds: number) => `Locked. Try again in ${seconds}s`,
};

const keyClass = "h-16 min-h-16 text-2xl font-bold select-none";

function useLockoutSeconds(lockedUntil: number | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!lockedUntil || lockedUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);
  return lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
}

/** 4-digit keypad with masked boxes, lockout countdown and [0-9]/[BACKSPACE]/[ESC] keyboard parity. */
export function PinPad({
  onComplete,
  length = 4,
  disabled = false,
  error,
  lockedUntil,
  labels = defaultLabels,
  className,
}: PinPadProps) {
  const [pin, setPin] = useState("");
  const lockSeconds = useLockoutSeconds(lockedUntil);
  const inactive = disabled || lockSeconds > 0;
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  const press = useCallback(
    (digit: string) => {
      if (inactive) return;
      setPin((current) => (current.length < length ? current + digit : current));
    },
    [inactive, length],
  );
  const backspace = useCallback(() => setPin((current) => current.slice(0, -1)), []);
  const clear = useCallback(() => setPin(""), []);

  useEffect(() => {
    if (pin.length !== length) return;
    onCompleteRef.current(pin);
    const timer = window.setTimeout(() => setPin(""), 150);
    return () => window.clearTimeout(timer);
  }, [pin, length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === "Backspace") backspace();
      else if (event.key === "Escape") clear();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [press, backspace, clear]);

  return (
    <div className={cn("mx-auto flex w-full max-w-xs flex-col gap-4", className)}>
      <div className="flex justify-center gap-3" role="status" aria-label={`${pin.length} of ${length}`}>
        {Array.from({ length }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex h-14 w-12 items-center justify-center border bg-field font-mono text-2xl",
              index < pin.length ? "border-ring" : "border-input",
              error && "border-destructive",
            )}
          >
            {index < pin.length ? "●" : ""}
          </span>
        ))}
      </div>
      <p role="alert" className="min-h-5 text-center text-sm text-destructive">
        {lockSeconds > 0 ? labels.lockedFor(lockSeconds) : error}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
          <Button key={digit} type="button" variant="outline" className={keyClass} disabled={inactive} onClick={() => press(digit)}>
            {digit}
          </Button>
        ))}
        <Button type="button" variant="secondary" className={cn(keyClass, "text-base")} onClick={clear}>
          {labels.clear}
        </Button>
        <Button type="button" variant="outline" className={keyClass} disabled={inactive} onClick={() => press("0")}>
          0
        </Button>
        <Button type="button" variant="secondary" className={keyClass} aria-label={labels.backspace} onClick={backspace}>
          <DeleteIcon className="size-6" />
        </Button>
      </div>
      <p className="text-center font-mono text-xs text-muted-foreground">[0-9] • [BACKSPACE] • [ESC]</p>
    </div>
  );
}
