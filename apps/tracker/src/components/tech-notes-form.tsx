import { useState } from "react";
import type { TechTicket } from "@baiki/shared";
import { Button, FormField, Textarea, useT } from "@baiki/ui";
import type { useTechActions } from "../lib/use-tech-actions";
import { ErrorLine } from "./error-line";

type Actions = ReturnType<typeof useTechActions>;

/** Diagnostic notes editor. Sends `diagnosticNotes` only (status unchanged). Empty clears the notes. */
export function TechNotesForm({ ticket, actions }: { ticket: TechTicket; actions: Actions }) {
  const { t } = useT();
  const [notes, setNotes] = useState(ticket.diagnosticNotes ?? "");
  const dirty = notes.trim() !== (ticket.diagnosticNotes ?? "");
  const { status } = actions;
  return (
    <section className="flex flex-col gap-3 border bg-card p-5">
      <FormField label={t("tech.diagnosticNotes")}>
        {(control) => (
          <Textarea
            {...control}
            value={notes}
            maxLength={5000}
            rows={4}
            disabled={!ticket.editable && ticket.allowedTransitions.length === 0}
            onChange={(e) => setNotes(e.target.value)}
          />
        )}
      </FormField>
      <Button
        type="button"
        disabled={!dirty || status.isPending}
        onClick={() => status.mutate({ diagnosticNotes: notes.trim() === "" ? null : notes.trim() })}
      >
        {t("tech.saveNotes")}
      </Button>
      {status.isSuccess && !dirty ? <p role="status" className="text-sm text-success">{t("tech.notesSaved")}</p> : null}
      <ErrorLine error={status.error} />
    </section>
  );
}
