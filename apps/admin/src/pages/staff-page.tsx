import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, PageHeader, useT } from "@baiki/ui";
import type { StaffDto } from "@baiki/shared";
import { PlusIcon } from "lucide-react";
import { StaffFormModal } from "../components/staff/staff-form-modal";
import { StaffTable } from "../components/staff/staff-table";
import { staffQuery } from "../lib/queries";
import { useOutlets } from "../lib/use-outlets";

export function StaffPage() {
  const { t } = useT();
  const { outlets } = useOutlets();
  const { data, isPending } = useQuery(staffQuery({}));
  const [editing, setEditing] = useState<{ staff: StaffDto | null } | null>(null);
  return (
    <>
      <PageHeader
        eyebrow={t("staff.eyebrow")}
        title={t("staff.title")}
        description={t("staff.description")}
        actions={
          <Button type="button" onClick={() => setEditing({ staff: null })}>
            <PlusIcon />
            {t("staff.new")}
          </Button>
        }
      />
      <StaffTable staff={data} outlets={outlets} loading={isPending} onSelect={(staff) => setEditing({ staff })} />
      <StaffFormModal open={editing !== null} onOpenChange={(open) => (open ? undefined : setEditing(null))} staff={editing?.staff ?? null} />
    </>
  );
}
