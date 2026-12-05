import { useNavigate, useSearch } from "@tanstack/react-router";
import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger, useT } from "@baiki/ui";
import { RECORDS_TABS, type RecordsTab } from "@baiki/shared";
import { RepairRecords } from "../components/records/repair-records";
import { SalesRecords } from "../components/records/sales-records";
import { useSession } from "../lib/session-context";

/** Sales and repair history for this branch, one tab each (`?tab=sales|repairs`). */
export function RecordsPage() {
  const { t } = useT();
  const { terminal } = useSession();
  const navigate = useNavigate();
  const tab: RecordsTab = useSearch({ from: "/records", select: (s) => s.tab ?? "sales" });
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <PageHeader eyebrow={t("records.eyebrow")} title={t("records.title")} description={terminal.outlet.name} />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = RECORDS_TABS.find((v) => v === value);
          if (next) void navigate({ to: "/records", search: { tab: next }, replace: true });
        }}
      >
        <TabsList>
          <TabsTrigger value="sales">{t("records.tabSales")}</TabsTrigger>
          <TabsTrigger value="repairs">{t("records.tabRepairs")}</TabsTrigger>
        </TabsList>
        <TabsContent value="sales">
          <SalesRecords />
        </TabsContent>
        <TabsContent value="repairs">
          <RepairRecords />
        </TabsContent>
      </Tabs>
    </div>
  );
}
