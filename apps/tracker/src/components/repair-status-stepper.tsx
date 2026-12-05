import { CheckIcon } from "lucide-react";
import type { RepairStatus } from "@baiki/shared";
import { StatusBadge, cn, useT } from "@baiki/ui";

const STEPS: readonly RepairStatus[] = ["INTAKE", "DIAGNOSING", "WAITING_PARTS", "IN_REPAIR", "READY", "COMPLETED"];

/** Vertical progress list: done steps get a check, the current step is highlighted. CANCELLED replaces the track. */
export function RepairStatusStepper({ status }: { status: RepairStatus }) {
  const { t } = useT();
  if (status === "CANCELLED") {
    return (
      <section data-testid="tracking-cancelled" className="flex flex-col gap-2 border border-destructive bg-card p-5">
        <StatusBadge status="CANCELLED" className="self-start" />
        <h2 className="text-lg font-bold">{t("track.cancelledTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("track.cancelledBody")}</p>
      </section>
    );
  }
  const current = STEPS.indexOf(status);
  return (
    <section className="flex flex-col gap-3 border bg-card p-5" aria-label={t("track.progress")}>
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("track.progress")}</h2>
      <ol className="flex flex-col gap-2">
        {STEPS.map((step, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li
              key={step}
              data-state={done ? "done" : active ? "active" : "todo"}
              aria-current={active ? "step" : undefined}
              className="flex min-h-(--control-h) items-center gap-3"
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center border font-mono text-sm",
                  done && "border-success bg-success text-success-foreground",
                  active && "border-primary bg-primary text-primary-foreground",
                  !done && !active && "border-input text-muted-foreground",
                )}
              >
                {done ? <CheckIcon className="size-4" /> : index + 1}
              </span>
              <span className={cn("text-base", active ? "font-bold" : done ? "" : "text-muted-foreground")}>
                {t(`status.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
