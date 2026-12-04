import { Badge, StatusChip, useT } from "@baiki/ui";
import type { OutletDto, TerminalStateDto } from "@baiki/shared";

export function BindStatusCards({
  terminal,
  outlets,
  selectedOutletId,
}: {
  terminal: TerminalStateDto | null;
  outlets: OutletDto[];
  selectedOutletId: string;
}) {
  const { t } = useT();
  const selected = outlets.find((outlet) => outlet.id === selectedOutletId);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="afix-accent-bar flex flex-col gap-2 border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("bind.terminalStatus")}</p>
          {terminal ? (
            <StatusChip tone="ok">{t("bind.terminalActive")}</StatusChip>
          ) : (
            <StatusChip tone="attention">{t("bind.activationRequired")}</StatusChip>
          )}
        </section>
        <section className="afix-accent-bar flex flex-col gap-2 border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("bind.branch")}</p>
          <p className="truncate text-base font-bold uppercase">
            {terminal ? terminal.outlet.name : (selected?.name ?? t("bind.notSelected"))}
          </p>
        </section>
      </div>
      {outlets.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{t("bind.registeredBranches")}</p>
          <ul className="flex flex-wrap gap-2">
            {outlets.map((outlet) => (
              <li key={outlet.id}>
                <Badge variant="outline" className="font-mono">
                  {outlet.code}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
