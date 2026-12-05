import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger, useT } from "@baiki/ui";
import { CatalogItemsPanel } from "../components/catalog/catalog-items-panel";
import { RepairIssuesPanel } from "../components/catalog/repair-issues-panel";
import { TaxonomyManager } from "../components/catalog/taxonomy-manager";

export function CatalogPage() {
  const { t } = useT();
  return (
    <>
      <PageHeader eyebrow={t("catalog.eyebrow")} title={t("catalog.title")} description={t("catalog.description")} />
      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">{t("catalog.tabItems")}</TabsTrigger>
          <TabsTrigger value="taxonomy">{t("catalog.tabTaxonomy")}</TabsTrigger>
          <TabsTrigger value="issues">{t("catalog.tabIssues")}</TabsTrigger>
        </TabsList>
        <TabsContent value="items">
          <CatalogItemsPanel />
        </TabsContent>
        <TabsContent value="taxonomy">
          <TaxonomyManager />
        </TabsContent>
        <TabsContent value="issues">
          <RepairIssuesPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
