import { listActiveOutletsOptions } from "@baiki/api-client/react-query";
import { useQuery } from "@tanstack/react-query";

export default function App() {
  const { data, isLoading, error } = useQuery(listActiveOutletsOptions());

  if (isLoading) return <p>Loading outlets...</p>;
  if (error) return <p>Failed to load outlets</p>;

  return (
    <ul>
      {data?.outlets.map((o) => (
        <li key={o.id}>
          {o.name} {o.is_hq ? "(HQ)" : ""}
        </li>
      ))}
    </ul>
  );
}
