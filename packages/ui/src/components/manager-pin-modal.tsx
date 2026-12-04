import { useState } from "react";
import { WifiOffIcon } from "lucide-react";
import { useOnlineStatus } from "../hooks/use-online-status";
import { useIsPhone } from "../hooks/use-media-query";
import { PinPad } from "./pin-pad";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./ui/sheet";

export interface ManagerPinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Verify the PIN server-side (e.g. via `verifyManagerPin`). Resolve to approve and close;
   * reject with an Error whose message is shown under the keypad.
   */
  onSubmit: (pin: string) => Promise<void>;
  /** Epoch ms from a 429 lockout, passed through to the PinPad countdown. */
  lockedUntil?: number | null;
  title?: string;
  description?: string;
  offlineMessage?: string;
}

/** Manager approval for discounts, voids and adjustments. Server-only, so it is disabled offline. */
export function ManagerPinModal({
  open,
  onOpenChange,
  onSubmit,
  lockedUntil,
  title = "Manager approval",
  description = "Enter a manager or owner PIN to approve this action.",
  offlineMessage = "Manager approval needs a network connection.",
}: ManagerPinModalProps) {
  const online = useOnlineStatus();
  const isPhone = useIsPhone();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (pin: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(pin);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "PIN rejected");
    } finally {
      setBusy(false);
    }
  };

  const body = online ? (
    <PinPad onComplete={submit} disabled={busy} error={error} lockedUntil={lockedUntil} />
  ) : (
    <div role="alert" className="flex flex-col items-center gap-3 border border-dashed p-8 text-center text-muted-foreground">
      <WifiOffIcon className="size-8" />
      <p className="text-sm">{offlineMessage}</p>
    </div>
  );

  if (isPhone) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="full" className="justify-center">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
