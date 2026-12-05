import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Label } from "./ui/label";

export interface FormFieldProps {
  label: ReactNode;
  /** Receives the generated id so the label and control stay linked. */
  children: (control: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
  error?: string;
  helper?: ReactNode;
  className?: string;
}

/** Label on top, control, then helper or error text. `gap-2` inside the field. */
export function FormField({ label, children, error, helper, className }: FormFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const hasNote = Boolean(error ?? helper);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": hasNote ? noteId : undefined })}
      {error ? (
        <p id={noteId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : helper ? (
        <p id={noteId} className="text-sm text-muted-foreground">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
