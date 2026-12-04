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
  useTheme,
} from "@baiki/ui";
import { RefreshCwIcon } from "lucide-react";
import { api } from "../lib/api";

const THEME_OPTIONS = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

export function CounterHomePage() {
  const { resolvedTheme, setTheme } = useTheme();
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
        eyebrow="Counter system • Baiki POS"
        title="Baiki Counter"
        description="Active outlets loaded via Eden Treaty + TanStack Query"
        actions={
          <>
            <ConnectionIndicator />
            <SegmentedToggle
              aria-label="Theme"
              options={THEME_OPTIONS}
              value={resolvedTheme}
              onValueChange={setTheme}
            />
            <Button type="button" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCwIcon />
              Refresh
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
          {error instanceof Error ? error.message : "Unknown error"}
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
                <StatusChip tone="ok">Branch active</StatusChip>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState>No outlets found.</EmptyState>
      )}
    </div>
  );
}
