import { useState } from "react";
import { Button, EmptyState, Input, SelectableTile, useT } from "@baiki/ui";
import { FileCheckIcon, SearchIcon, UserRoundCheckIcon, UserRoundIcon } from "lucide-react";
import { SignatureThumb } from "./signature-thumb";
import type { CounterTechnicianDto } from "@baiki/shared";
import type { StepProps } from "./step-props";

interface TermsSignatureStepProps extends StepProps {
  /** Active technicians of the terminal's outlet (the API scopes the list to this branch). */
  technicians: CounterTechnicianDto[];
  onReviewTerms: () => void;
}

const matches = (tech: CounterTechnicianDto, query: string) =>
  tech.name.toLowerCase().includes(query) || (tech.phone ?? "").includes(query);

/** Technician assignment (searchable) plus the outcome of the T&C dialog shown when leaving the customer step. */
export function TermsSignatureStep({ draft, onChange, technicians, onReviewTerms }: TermsSignatureStepProps) {
  const { t } = useT();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = query ? technicians.filter((tech) => matches(tech, query)) : technicians;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">{t("intake.techStepNote")}</p>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.assignTechnician")}</h2>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("intake.searchTechnicians")}
            aria-label={t("intake.searchTechnicians")}
            className="pl-12"
          />
        </div>
        <div role="radiogroup" aria-label={t("common.technician")} className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {query ? null : (
            <SelectableTile
              icon={<UserRoundIcon />}
              title={t("common.unassigned")}
              subtitle={t("intake.unassignedHint")}
              selected={draft.techId === null}
              onClick={() => onChange({ techId: null })}
            />
          )}
          {visible.map((tech) => (
            <SelectableTile
              key={tech.id}
              icon={<UserRoundCheckIcon />}
              title={tech.name}
              subtitle={tech.phone ? `+${tech.phone}` : t("intake.noWhatsapp")}
              selected={draft.techId === tech.id}
              onClick={() => onChange({ techId: tech.id })}
            />
          ))}
        </div>
        {query && visible.length === 0 ? <EmptyState>{t("intake.noTechnicianMatch")}</EmptyState> : null}
        <p className="text-xs text-muted-foreground">{t("intake.unassignedQueueHint")}</p>
      </section>
      <section className="flex flex-wrap items-center gap-4 border bg-card p-4">
        <FileCheckIcon className="size-6 shrink-0 text-success" aria-hidden="true" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="font-bold">{t("intake.termsAcceptedTitle")}</h2>
          <p className="text-sm text-muted-foreground">
            {t(draft.signature ? "intake.signatureCaptured" : "intake.signatureNotCaptured")}
          </p>
        </div>
        {draft.signature ? (
          <SignatureThumb src={draft.signature} alt={t("intake.signature")} className="h-16 w-32" />
        ) : null}
        <Button type="button" variant="outline" onClick={onReviewTerms}>
          {t("intake.reviewTerms")}
        </Button>
      </section>
    </div>
  );
}
