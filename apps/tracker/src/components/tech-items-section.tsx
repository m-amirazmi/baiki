import { useState } from "react";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { formatSen, type TechTicket } from "@baiki/shared";
import { Button, Separator, useT } from "@baiki/ui";
import type { useTechActions } from "../lib/use-tech-actions";
import { CatalogPicker } from "./catalog-picker";
import { ErrorLine } from "./error-line";

type Actions = ReturnType<typeof useTechActions>;

/** PART / SERVICE lines with remove buttons, add via the catalog picker, and the running `finalTotalSen`. */
export function TechItemsSection({ techToken, ticket, actions }: { techToken: string; ticket: TechTicket; actions: Actions }) {
  const { t } = useT();
  const [picking, setPicking] = useState(false);
  const { addItem, removeItem } = actions;
  return (
    <section data-testid="tech-items" className="flex flex-col gap-3 border bg-card p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{t("tech.items")}</h2>
      {ticket.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("track.noItems")}</p> : null}
      <ul className="flex flex-col gap-2">
        {ticket.items.map((line) => (
          <li key={line.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-bold">{line.description}</span>
              <span className="text-sm text-muted-foreground">
                {t("track.itemQty", { qty: line.quantity })} · {formatSen(line.lineTotalSen)}
              </span>
            </span>
            {ticket.editable ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("tech.remove")}
                disabled={removeItem.isPending}
                onClick={() => removeItem.mutate(line.id)}
              >
                <Trash2Icon />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <Separator />
      <p className="flex justify-between gap-3 text-lg font-bold">
        <span>{t("tech.runningTotal")}</span>
        <span data-testid="tech-final-total" className="font-mono">
          {formatSen(ticket.finalTotalSen)}
        </span>
      </p>
      {ticket.editable ? (
        <Button type="button" onClick={() => setPicking(true)}>
          <PlusIcon />
          {t("tech.addItem")}
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{t("tech.itemsLocked")}</p>
      )}
      <ErrorLine error={removeItem.error} />
      <CatalogPicker
        techToken={techToken}
        open={picking}
        onOpenChange={setPicking}
        onAdd={(itemId, quantity) => addItem.mutateAsync({ itemId, quantity })}
        pending={addItem.isPending}
        error={addItem.error}
      />
    </section>
  );
}
