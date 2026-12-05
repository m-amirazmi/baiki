import { Button, useT } from "@baiki/ui";
import { RefreshCwIcon } from "lucide-react";
import { errorText } from "../lib/error-text";
import { OfflineNotice } from "./offline-notice";

/** Fallback for a failed route guard (network down or server error). Auth failures redirect before this. */
export function RouteError({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useT();
  return (
    <div className="afix-top-bar flex min-h-dvh flex-col items-center justify-center gap-4 p-6">
      <div className="flex w-full max-w-md flex-col gap-4">
        <OfflineNotice>{errorText(error, t)}</OfflineNotice>
        <Button type="button" variant="outline" onClick={reset}>
          <RefreshCwIcon />
          {t("common.retry")}
        </Button>
      </div>
    </div>
  );
}
