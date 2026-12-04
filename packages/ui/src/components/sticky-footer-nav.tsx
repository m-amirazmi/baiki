import type { ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";

export interface StickyFooterNavProps {
  onPrevious?: () => void;
  onNext?: () => void;
  previousLabel?: ReactNode;
  nextLabel?: ReactNode;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  className?: string;
}

/** Pinned to the bottom of the content column; honours the iOS safe area. */
export function StickyFooterNav({
  onPrevious,
  onNext,
  previousLabel = "Previous",
  nextLabel = "Continue",
  previousDisabled,
  nextDisabled,
  className,
}: StickyFooterNavProps) {
  return (
    <nav
      className={cn(
        "sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      <Button
        type="button"
        variant="outline"
        onClick={onPrevious}
        disabled={previousDisabled || !onPrevious}
        className="max-sm:flex-1"
      >
        <ArrowLeftIcon />
        {previousLabel}
      </Button>
      <Button type="button" onClick={onNext} disabled={nextDisabled || !onNext} className="max-sm:flex-1">
        {nextLabel}
        <ArrowRightIcon />
      </Button>
    </nav>
  );
}
