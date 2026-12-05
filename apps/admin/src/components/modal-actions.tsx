import { Button, useT } from "@baiki/ui";

interface ModalActionsProps {
  onCancel: () => void;
  submitLabel: string;
  pending?: boolean;
  disabled?: boolean;
  /** Translated server error, shown above the buttons. */
  error?: string | null;
  /** Use `button` for a step that opens another dialog instead of submitting the form. */
  submitType?: "submit" | "button";
  onSubmit?: () => void;
}

/** Cancel + submit row at the end of a modal form. */
export function ModalActions({ onCancel, submitLabel, pending, disabled, error, submitType = "submit", onSubmit }: ModalActionsProps) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-3 pt-2">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("form.cancel")}
        </Button>
        <Button type={submitType} disabled={disabled || pending} onClick={submitType === "button" ? onSubmit : undefined}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
