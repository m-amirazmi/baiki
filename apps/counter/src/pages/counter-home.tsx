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
      const res = await api.outlets.get();
      if (res.error) {
        throw new Error(`Failed to fetch outlets (${res.error.status})`);
      }
      return res.data;
    },
  });

  if (isLoading) {
    return <p>Loading AfixGadget outlets...</p>;
  }

  if (error) {
    return <p role="alert">Error: {error instanceof Error ? error.message : "Unknown error"}</p>;
  }

  return (
    <main>
      <header>
        <h1>Baiki Counter</h1>
        <p>Active outlets loaded via Eden Treaty + TanStack Query</p>
      </header>
      <ul>
        {outlets?.map((outlet) => (
          <li key={outlet.id}>
            <p>
              {outlet.code} - {outlet.name}
            </p>
            <small>{outlet.id}</small>
          </li>
        ))}
      </ul>
    </main>
  );
}
