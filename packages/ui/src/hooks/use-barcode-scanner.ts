import { useEffect, useRef } from "react";

export interface UseBarcodeScannerOptions {
  onScan: (code: string) => void;
  /** Max ms between keystrokes to count as scanner input (HID wedge types fast). */
  maxIntervalMs?: number;
  minLength?: number;
  enabled?: boolean;
}

/**
 * Detects HID barcode-wedge input anywhere on the page: a rapid burst of
 * printable keys terminated by Enter. Slow human typing is ignored.
 */
export function useBarcodeScanner({
  onScan,
  maxIntervalMs = 50,
  minLength = 4,
  enabled = true,
}: UseBarcodeScannerOptions): void {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  });

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      const now = performance.now();
      if (now - last > maxIntervalMs) buffer = "";
      last = now;
      if (event.key === "Enter") {
        if (buffer.length >= minLength) {
          event.preventDefault();
          onScanRef.current(buffer);
        }
        buffer = "";
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buffer += event.key;
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled, maxIntervalMs, minLength]);
}
