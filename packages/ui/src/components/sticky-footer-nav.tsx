import type { ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { useT } from "../providers/i18n-provider";
import { Button } from "./ui/button";

export interface StickyFooterNavProps {
  onPrevious?: () => void;
  onNext?: () => void;
  previousLabel?: ReactNode;
  nextLabel?: ReactNode;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  /** Extra control between the two buttons. Previous turns icon-only on phones to make room for it. */
  middle?: ReactNode;
  className?: string;
}

/** Pinned to the bottom of the content column; honours the iOS safe area. */
export function StickyFooterNav({
  onPrevious,
  onNext,
  previousLabel,
  nextLabel,
  previousDisabled,
  nextDisabled,
  middle,
  className,
}: StickyFooterNavProps) {
  const { t } = useT();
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
        className={middle ? "max-sm:w-(--control-h) max-sm:px-0" : "max-sm:flex-1"}
      >
        <ArrowLeftIcon />
        <span className={cn(middle && "max-sm:sr-only")}>{previousLabel ?? t("common.previous")}</span>
      </Button>
      {middle}
      <Button type="button" onClick={onNext} disabled={nextDisabled || !onNext} className="max-sm:flex-1">
        {nextLabel ?? t("common.continue")}
        <ArrowRightIcon />
      </Button>
    </nav>
  );
}
