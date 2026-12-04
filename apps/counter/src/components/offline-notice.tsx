import { WifiOffIcon } from "lucide-react";

/** Explicit disabled state for server-only actions (PIN unlock, terminal bind). */
export function OfflineNotice({ children }: { children: string }) {
  return (
    <div role="alert" className="flex items-center gap-3 border border-dashed p-4 text-sm text-muted-foreground">
      <WifiOffIcon className="size-6 shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
