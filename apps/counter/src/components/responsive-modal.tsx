import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  useIsPhone,
} from "@baiki/ui";

interface ResponsiveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  /** Extra classes for the desktop dialog (e.g. a wider max width). */
  className?: string;
  overlayClassName?: string;
  /** Blocks closing by outside click or Escape; only the close button dismisses. */
  locked?: boolean;
}

const preventDismiss = (event: Event) => event.preventDefault();

/** Full-screen sheet on phones (< 768px), centred dialog on tablet and desktop. */
export function ResponsiveModal({ open, onOpenChange, title, description, children, className, overlayClassName, locked }: ResponsiveModalProps) {
  const isPhone = useIsPhone();
  const lockProps = locked ? { onInteractOutside: preventDismiss, onEscapeKeyDown: preventDismiss } : {};
  if (isPhone) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="full" {...lockProps}>
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          {children}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={className} overlayClassName={overlayClassName} {...lockProps}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
