import { Button, Checkbox, EmptyState, Label, SelectableTile, SignaturePad, useT } from "@baiki/ui";
import { PenLineIcon, UserRoundCheckIcon, UserRoundIcon } from "lucide-react";
import type { CounterTechnicianDto } from "@baiki/shared";
import type { StepProps } from "./step-props";

interface TermsSignatureStepProps extends StepProps {
  technicians: CounterTechnicianDto[];
  tncContent: string | null;
}

export function TermsSignatureStep({ draft, onChange, technicians, tncContent }: TermsSignatureStepProps) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.assignTechnician")}</h2>
        <div role="radiogroup" aria-label={t("common.technician")} className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <SelectableTile
            icon={<UserRoundIcon />}
            title={t("common.unassigned")}
            subtitle={t("intake.unassignedHint")}
            selected={draft.techId === null}
            onClick={() => onChange({ techId: null })}
          />
          {technicians.map((tech) => (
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
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.terms")}</h2>
        {tncContent ? (
          <div className="max-h-64 overflow-y-auto whitespace-pre-line border bg-field p-4 text-sm">{tncContent}</div>
        ) : (
          <EmptyState>{t("intake.termsUnavailable")}</EmptyState>
        )}
        <div className="flex min-h-(--control-h) items-center gap-3">
          <Checkbox
            id="accept-tnc"
            checked={draft.accepted}
            disabled={!tncContent}
            onCheckedChange={(value) => onChange({ accepted: value === true })}
          />
          <Label htmlFor="accept-tnc">{t("intake.termsAccept")}</Label>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("intake.signature")}</h2>
        {draft.signature ? (
          <div className="flex flex-col gap-2">
            <img src={draft.signature} alt={t("intake.signature")} className="h-48 w-full border bg-white object-contain" />
            <Button type="button" variant="outline" className="self-end" onClick={() => onChange({ signature: null })}>
              <PenLineIcon />
              {t("intake.signAgain")}
            </Button>
          </div>
        ) : (
          <SignaturePad onChange={(signature) => onChange({ signature })} />
        )}
      </section>
    </div>
  );
}
