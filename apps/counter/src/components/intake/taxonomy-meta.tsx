import type { RepairStats } from "@baiki/shared";
import { useT } from "@baiki/ui";

interface MetaStats {
  total: number;
  fixed: number;
  top: string | null;
}

type StatsEntry = { total: number; fixed: number; topModelName?: string | null; topIssueName?: string | null };

/** Stats for one tile, or undefined while the outlet stats are loading or offline (meta line hidden). */
export function metaFor(
  stats: RepairStats | undefined,
  entry: StatsEntry | undefined,
  topKey: "topModelName" | "topIssueName",
): MetaStats | undefined {
  if (!stats) return undefined;
  return { total: entry?.total ?? 0, fixed: entry?.fixed ?? 0, top: entry?.[topKey] ?? null };
}

/** Small stat line under a large intake tile: fixed count and the most popular model or issue. */
export function TaxonomyMeta({ stats }: { stats: MetaStats | undefined }) {
  const { t } = useT();
  if (!stats) return null;
  if (stats.total === 0) return <span>{t("intake.meta.none")}</span>;
  return (
    <>
      <span>{t("intake.meta.fixed", { count: stats.fixed })}</span>
      {stats.top ? <span className="min-w-0 truncate">{t("intake.meta.top", { name: stats.top })}</span> : null}
    </>
  );
}
