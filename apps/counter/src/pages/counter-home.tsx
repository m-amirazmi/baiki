import { useQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConnectionIndicator,
  EmptyState,
  PageHeader,
  SegmentedToggle,
  Skeleton,
  StatusChip,
  useT,
  useTheme,
} from "@baiki/ui";
import { RefreshCwIcon } from "lucide-react";
import { api } from "../lib/api";

export function CounterHomePage() {
  const { t } = useT();
  const { resolvedTheme, setTheme } = useTheme();
  const themeOptions = [
    { value: "dark", label: t("common.themeDark") },
    { value: "light", label: t("common.themeLight") },
  ] as const;
  const { data: outlets, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["outlets"],
    queryFn: async () => {
      const res = await api.outlets.get();
      if (res.error) {
        throw new Error(`Failed to fetch outlets (${res.error.status})`);
      }
      return res.data;
    },
  });

  return (
    <div className="afix-grid-bg mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 p-6">
      <PageHeader
        eyebrow={t("pos.eyebrow")}
        title={t("pos.title")}
        description={t("pos.description")}
        actions={
          <>
            <ConnectionIndicator />
            <SegmentedToggle
              aria-label={t("common.theme")}
              options={themeOptions}
              value={resolvedTheme}
              onValueChange={setTheme}
            />
            <Button type="button" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCwIcon />
              {t("common.refresh")}
            </Button>
          </>
        }
      />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : error ? (
        <p role="alert" className="text-destructive">
          {error instanceof Error ? error.message : t("common.unknownError")}
        </p>
      ) : outlets && outlets.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {outlets.map((outlet) => (
            <Card key={outlet.id} className="afix-accent-bar">
              <CardHeader>
                <CardTitle>{outlet.name}</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2">
                <Badge variant="outline">{outlet.code}</Badge>
                <StatusChip tone="ok">{t("pos.branchActive")}</StatusChip>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>{t("pos.noOutlets")}</EmptyState>
      )}
    </div>
  );
}
