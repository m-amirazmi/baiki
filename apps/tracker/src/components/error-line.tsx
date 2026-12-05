import { useT } from "@baiki/ui";
import { errorText } from "../lib/error-text";

/** Inline, translated mutation error. Renders nothing without an error. */
export function ErrorLine({ error }: { error: unknown }) {
  const { t } = useT();
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {errorText(error, t)}
    </p>
  );
}
