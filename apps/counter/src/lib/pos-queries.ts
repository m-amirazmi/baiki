import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { counterCatalogSchema, type CounterCatalog } from "@baiki/shared";
import { api } from "./api";
import { unwrap } from "./api-error";
import { cachedQueryOptions } from "./cached-query";
import { CATALOG_META_KEY, counterDb, type CatalogMeta, type ReadyRepairRow, type SaleOutboxEntry } from "./db";

export const CATALOG_REFRESH_MS = 300_000;

async function readCatalogCache(outletId: string): Promise<CounterCatalog | null> {
  const meta = (await counterDb.kv.get(CATALOG_META_KEY))?.value as CatalogMeta | undefined;
  if (!meta || meta.outletId !== outletId) return null;
  const items = await counterDb.catalog.toArray();
  return items.length > 0 ? { outletId, syncedAt: meta.syncedAt, items } : null;
}

async function writeCatalogCache(outletId: string, catalog: CounterCatalog): Promise<void> {
  const parsed = counterCatalogSchema.parse(catalog);
  await counterDb.transaction("rw", counterDb.catalog, counterDb.kv, async () => {
    await counterDb.catalog.clear();
    await counterDb.catalog.bulkPut(parsed.items);
    await counterDb.kv.put({ key: CATALOG_META_KEY, value: { outletId, syncedAt: parsed.syncedAt } satisfies CatalogMeta });
  });
}

/** Forces a network fetch (e.g. after PRICE_CHANGED), updating Dexie and the query cache. */
export async function refreshCatalog(outletId: string, queryClient: QueryClient): Promise<CounterCatalog> {
  const fresh = await unwrap(api.counter.catalog.get());
  await writeCatalogCache(outletId, fresh);
  queryClient.setQueryData(catalogQuery(outletId).queryKey, fresh);
  return fresh;
}

/** Cost-free sellable catalog of the terminal outlet, cache-first from Dexie. */
export const catalogQuery = (outletId: string) =>
  cachedQueryOptions({
    key: ["pos", "catalog", outletId],
    readCache: () => readCatalogCache(outletId),
    writeCache: (catalog) => writeCatalogCache(outletId, catalog),
    fetchRemote: () => unwrap(api.counter.catalog.get()),
  });

export interface ReadyRepairs {
  rows: ReadyRepairRow[];
  /** Server total; larger than rows.length means the list was truncated. */
  total: number;
}

export const READY_PAGE_SIZE = 100;

/** READY tickets of the terminal outlet awaiting payment. Tokens are dropped before caching. */
export const readyRepairsQuery = (outletId: string) =>
  cachedQueryOptions<ReadyRepairs>({
    key: ["pos", "ready-repairs", outletId],
    readCache: async () => {
      const rows = await counterDb.readyRepairs.where("outletId").equals(outletId).toArray();
      return rows.length > 0 ? { rows, total: rows.length } : null;
    },
    writeCache: async ({ rows }) => {
      await counterDb.transaction("rw", counterDb.readyRepairs, async () => {
        await counterDb.readyRepairs.where("outletId").equals(outletId).delete();
        await counterDb.readyRepairs.bulkPut(rows);
      });
    },
    fetchRemote: async () => {
      const page = await unwrap(
        api.repairs.get({ query: { status: "READY", outletId, page: 1, pageSize: READY_PAGE_SIZE } }),
      );
      const rows = page.items.map((r): ReadyRepairRow => ({
        id: r.id,
        outletId: r.outletId,
        ticketNumber: r.ticketNumber,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        deviceLabel: r.deviceLabel,
        imeiOrSerial: r.imeiOrSerial,
        finalTotalSen: r.finalTotalSen,
        depositPaidSen: r.depositPaidSen,
        updatedAt: r.updatedAt,
      }));
      return { rows, total: page.total };
    },
  });

export const useCatalog = (outletId: string, online: boolean) =>
  useQuery({ ...catalogQuery(outletId), refetchInterval: online ? CATALOG_REFRESH_MS : false });
export const useReadyRepairs = (outletId: string) => useQuery(readyRepairsQuery(outletId));

export interface Reservations {
  /** Quantity per item held by sales that have not reached the server yet. */
  qtyByItem: ReadonlyMap<string, number>;
  /** Repair tickets already in an unsynced sale on this device. */
  ticketIds: ReadonlySet<string>;
}

const EMPTY: Reservations = { qtyByItem: new Map(), ticketIds: new Set() };

/** Stock and tickets spoken for by unsynced SALE outbox rows (the server balance does not include them yet). */
export function useReservations(): Reservations {
  return useLiveQuery(
    async () => {
      const rows = (await counterDb.outbox.where("kind").equals("SALE").toArray()) as SaleOutboxEntry[];
      const qtyByItem = new Map<string, number>();
      const ticketIds = new Set<string>();
      for (const row of rows) {
        if (row.status === "SYNCED") continue;
        for (const line of row.payload.lines) {
          if (line.lineType === "REPAIR_TICKET") ticketIds.add(line.repairTicketId);
          else if (line.lineType === "RETAIL" && row.status !== "FAILED") {
            qtyByItem.set(line.itemId, (qtyByItem.get(line.itemId) ?? 0) + line.quantity);
          }
        }
      }
      return { qtyByItem, ticketIds } satisfies Reservations;
    },
    [],
    EMPTY,
  );
}
