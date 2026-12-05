import { Badge, EmptyState, Skeleton, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, useT } from "@baiki/ui";
import type { OutletDto, StaffDto } from "@baiki/shared";

interface StaffTableProps {
  staff: StaffDto[] | undefined;
  outlets: readonly OutletDto[];
  loading: boolean;
  onSelect: (staff: StaffDto) => void;
}

export function StaffTable({ staff, outlets, loading, onSelect }: StaffTableProps) {
  const { t } = useT();
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (!staff || staff.length === 0) return <EmptyState>{t("staff.empty")}</EmptyState>;
  return (
    <div className="overflow-x-auto border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("form.name")}</TableHead>
            <TableHead>{t("staff.role")}</TableHead>
            <TableHead>{t("form.outlet")}</TableHead>
            <TableHead>{t("common.phone")}</TableHead>
            <TableHead>{t("staff.pin")}</TableHead>
            <TableHead>{t("common.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {staff.map((member) => (
            <TableRow
              key={member.id}
              tabIndex={0}
              className="cursor-pointer"
              onClick={() => onSelect(member)}
              onKeyDown={(event) => (event.key === "Enter" ? onSelect(member) : undefined)}
            >
              <TableCell>
                <span className="font-semibold">{member.name}</span>
                {member.email ? <span className="block font-mono text-xs text-muted-foreground">{member.email}</span> : null}
              </TableCell>
              <TableCell>{t(`role.${member.role}`)}</TableCell>
              <TableCell className="font-mono">{outlets.find((o) => o.id === member.outletId)?.code ?? "-"}</TableCell>
              <TableCell className="font-mono">{member.phone ? `+${member.phone}` : "-"}</TableCell>
              <TableCell>{member.hasPin ? t("staff.pinSet") : t("staff.pinMissing")}</TableCell>
              <TableCell>
                <Badge variant={member.status === "ACTIVE" ? "default" : "muted"}>
                  {member.status === "ACTIVE" ? t("form.active") : t("form.inactive")}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
