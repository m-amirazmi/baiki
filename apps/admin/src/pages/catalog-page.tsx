import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger, useT } from "@baiki/ui";
import { CatalogItemsPanel } from "../components/catalog/catalog-items-panel";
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
        </TabsList>
        <TabsContent value="items">
          <CatalogItemsPanel />
        </TabsContent>
        <TabsContent value="taxonomy">
          <TaxonomyManager />
        </TabsContent>
      </Tabs>
    </>
  );
}
