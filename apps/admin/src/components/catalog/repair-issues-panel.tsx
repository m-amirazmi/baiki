import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import type { RepairIssueDto } from "@baiki/shared";
import { PlusIcon } from "lucide-react";
import { repairIssuesQuery, taxonomyQuery } from "../../lib/queries";
import { RepairIssueFormModal } from "./repair-issue-form-modal";

/** Predefined repair issues the counter offers per device category (intake Issues step). */
export function RepairIssuesPanel() {
  const { t } = useT();
  const issues = useQuery(repairIssuesQuery());
  const tree = useQuery(taxonomyQuery());
  const [editing, setEditing] = useState<{ issue: RepairIssueDto | null } | null>(null);
  const categoryName = new Map((tree.data ?? []).map((c) => [c.id, c.name]));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">{t("issues.hint")}</p>
        <Button type="button" className="ml-auto" onClick={() => setEditing({ issue: null })}>
          <PlusIcon />
          {t("issues.new")}
        </Button>
      </div>
      {issues.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : !issues.data || issues.data.length === 0 ? (
        <EmptyState>{t("issues.empty")}</EmptyState>
      ) : (
        <div className="overflow-x-auto border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("form.name")}</TableHead>
                <TableHead>{t("issues.categories")}</TableHead>
                <TableHead className="text-right">{t("tax.sortOrder")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {issues.data.map((issue) => (
                <TableRow
                  key={issue.id}
                  tabIndex={0}
                  className="cursor-pointer"
                  onClick={() => setEditing({ issue })}
                  onKeyDown={(event) => (event.key === "Enter" ? setEditing({ issue }) : undefined)}
                >
                  <TableCell>
                    <span className="font-semibold">{issue.name}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{issue.slug}</span>
                  </TableCell>
                  <TableCell className="text-sm">
                    {issue.categoryIds.map((id) => categoryName.get(id) ?? "?").join(", ") || "-"}
                  </TableCell>
                  <TableCell className="text-right font-mono">{issue.sortOrder}</TableCell>
                  <TableCell>
                    <Badge variant={issue.isActive ? "default" : "muted"}>
                      {issue.isActive ? t("form.active") : t("form.inactive")}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <RepairIssueFormModal
        open={editing !== null}
        issue={editing?.issue ?? null}
        categories={(tree.data ?? []).filter((c) => c.scopes.includes("REPAIR"))}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
