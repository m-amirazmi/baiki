import type { TechTicket } from "@baiki/shared";
import { Button, StatusBadge, useT } from "@baiki/ui";
import type { useTechActions } from "../lib/use-tech-actions";
import { ErrorLine } from "./error-line";

type Actions = ReturnType<typeof useTechActions>;

/** Current status plus one button per allowed transition. */
export function TechStatusActions({ ticket, actions }: { ticket: TechTicket; actions: Actions }) {
  const { t } = useT();
  const { status } = actions;
  return (
    <section data-testid="tech-status" className="flex flex-col gap-3 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("tech.statusSection")}</h2>
      <StatusBadge status={ticket.status} className="self-start" />
      {ticket.allowedTransitions.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("tech.noTransitions")}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {ticket.allowedTransitions.map((next) => (
            <Button
              key={next}
              type="button"
              variant={next === "READY" ? "default" : "outline"}
              disabled={status.isPending}
              onClick={() => status.mutate({ status: next })}
            >
              {t("tech.moveTo", { status: t(`status.${next}`) })}
            </Button>
          ))}
        </div>
      )}
      <ErrorLine error={status.error} />
    </section>
  );
}
