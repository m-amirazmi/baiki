import { Button, useT } from "@baiki/ui";
import { ChevronUpIcon } from "lucide-react";
import { formatSen } from "@baiki/shared";

interface IntakeReviewButtonProps {
  estimateSen: number;
  depositSen: number;
  onClick: () => void;
}

/** Phone footer control between Previous and Continue: shows the balance once there is an estimate, else "Review". */
export function IntakeReviewButton({ estimateSen, depositSen, onClick }: IntakeReviewButtonProps) {
  const { t } = useT();
  const priced = estimateSen > 0;
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      aria-label={priced ? `${t("intake.review")}: ${t("intake.balanceDue")} ${formatSen(Math.max(estimateSen - depositSen, 0))}` : t("intake.review")}
      className="min-w-0 flex-1 md:hidden"
    >
      <ChevronUpIcon />
      <span className={priced ? "truncate font-mono" : "truncate"}>
        {priced ? formatSen(Math.max(estimateSen - depositSen, 0)) : t("intake.review")}
      </span>
    </Button>
  );
}
