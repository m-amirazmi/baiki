import { queryOptions, type QueryClient, type QueryKey } from "@tanstack/react-query";

interface CachedQuerySpec<T> {
  key: QueryKey;
  /** Reads the Dexie mirror. Resolves `null` when nothing is cached yet. */
  readCache: () => Promise<T | null>;
  /** Writes the fresh server response to the Dexie mirror. */
  writeCache: (data: T) => Promise<void>;
  /** Fetches from the API; throws `ApiRequestError` on failure. */
  fetchRemote: () => Promise<T>;
}

/**
 * Cache-first read: returns the Dexie mirror immediately and revalidates in the background,
 * pushing fresh data into the query cache. With an empty mirror it waits for the network
 * and surfaces the error (so a never-synced offline terminal shows an explicit message).
 */
export function cachedQueryOptions<T>(spec: CachedQuerySpec<T>) {
  return queryOptions({
    queryKey: spec.key,
    networkMode: "offlineFirst",
    queryFn: async ({ client }: { client: QueryClient }): Promise<T> => {
      const cached = await spec.readCache();
      const revalidate = spec.fetchRemote().then(async (fresh) => {
        await spec.writeCache(fresh);
        client.setQueryData(spec.key, fresh);
        return fresh;
      });
      if (cached === null) return revalidate;
      // Offline / flaky network: keep serving the mirror. The ConnectionIndicator shows the state.
      revalidate.catch((error: unknown) => {
        console.warn(`[counter] background revalidate failed for ${JSON.stringify(spec.key)}`, error);
      });
      return cached;
    },
  });
}
