import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export function CounterHomePage() {
  const {
    data: outlets,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["outlets"],
    queryFn: async () => {
      const { data, error } = await api.outlets.get();
      if (error) {
        throw new Error(`Failed to fetch outlets (${error.status})`);
      }
      return data;
    },
  });

  if (isLoading) {
    return <div className="p-6 text-sm">Loading AfixGadget outlets...</div>;
  }

  if (error) {
    return (
      <div className="p-6 text-sm text-red-600">
        Error: {error instanceof Error ? error.message : "Unknown error"}
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <header>
        <h1 className="text-xl font-semibold">Baiki Counter — Phase 0C Check</h1>
        <p className="text-sm text-neutral-500">
          Active outlets loaded via Eden Treaty + TanStack Query
        </p>
      </header>

      <ul className="divide-y rounded-lg border">
        {outlets?.map((outlet) => (
          <li key={outlet.id} className="flex items-center justify-between p-4">
            <div>
              <p className="font-medium">{outlet.name}</p>
              <p className="text-xs text-neutral-500">{outlet.id}</p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className="rounded bg-neutral-100 px-2 py-1">{outlet.type}</span>
              <span className="rounded bg-emerald-100 px-2 py-1 text-emerald-800">
                {outlet.status}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
