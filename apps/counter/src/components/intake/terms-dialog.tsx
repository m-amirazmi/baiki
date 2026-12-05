import { useState } from "react";
import { Button, Checkbox, EmptyState, Label, SignaturePad, useT } from "@baiki/ui";
import { ResponsiveModal } from "../responsive-modal";

interface TermsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tncContent: string | null;
  /** Pre-ticks the box when the customer already accepted (reviewing from the Tech & terms step). */
  accepted: boolean;
  onAccept: (signature: string | null) => void;
}

/**
 * Shown when leaving the customer step: the customer reads the shop T&C, optionally signs, and ticks agreement.
 */
export function TermsDialog({ open, onOpenChange, tncContent, accepted, onAccept }: TermsDialogProps) {
  const { t } = useT();
  const [signature, setSignature] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(accepted);
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={t("intake.terms")}
      description={t("intake.termsDialogDescription")}
      className="max-w-4xl"
      locked
      overlayClassName="backdrop-blur-md"
    >
      <div className="flex flex-col gap-6">
        {tncContent ? (
          <div className="max-h-[40dvh] overflow-y-auto whitespace-pre-line border bg-paper p-5 leading-relaxed text-paper-foreground">{tncContent}</div>
        ) : (
          <EmptyState>{t("intake.termsUnavailable")}</EmptyState>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="font-bold">{t("intake.signature")}</h3>
          <p className="text-sm text-muted-foreground">{t("intake.signatureHint")}</p>
          <SignaturePad onChange={setSignature} />
        </section>
        <div className="flex min-h-(--control-h) items-center gap-3 border px-4">
          <Checkbox
            id="accept-tnc"
            checked={agreed}
            disabled={!tncContent}
            onCheckedChange={(value) => setAgreed(value === true)}
          />
          <Label htmlFor="accept-tnc" className="flex-1 py-3">
            {t("intake.termsAccept")}
          </Label>
        </div>
        <div className="flex justify-end">
          <Button type="button" disabled={!agreed} onClick={() => onAccept(signature)}>
            {t("intake.acceptAndContinue")}
          </Button>
        </div>
      </div>
    </ResponsiveModal>
  );
}
