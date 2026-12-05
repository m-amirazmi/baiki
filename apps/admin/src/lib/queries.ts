import { keepPreviousData, queryOptions, type QueryClient } from "@tanstack/react-query";
import type { InventoryItemsQuery, MovementsQuery, StaffListQuery, StockMatrixQuery } from "@baiki/shared";
import { api } from "./api";
import { unwrap } from "./api-error";

export const outletsQuery = (all: boolean) =>
  queryOptions({
    queryKey: ["outlets", all ? "all" : "active"],
    queryFn: () => unwrap(all ? api.outlets.all.get() : api.outlets.get()),
  });

export const shopSettingsQuery = () =>
  queryOptions({ queryKey: ["shop", "settings"], queryFn: () => unwrap(api.shop.settings.get()) });

export const itemsQuery = (query: InventoryItemsQuery = {}) =>
  queryOptions({
    queryKey: ["inventory", "items", query],
    queryFn: () => unwrap(api.inventory.items.get({ query })),
    placeholderData: keepPreviousData,
  });

export const stockMatrixQuery = (query: StockMatrixQuery) =>
  queryOptions({
    queryKey: ["inventory", "stock", query],
    queryFn: () => unwrap(api.inventory.stock.get({ query })),
    placeholderData: keepPreviousData,
  });

export const movementsQuery = (query: MovementsQuery) =>
  queryOptions({
    queryKey: ["inventory", "movements", query],
    queryFn: () => unwrap(api.inventory.movements.get({ query })),
    placeholderData: keepPreviousData,
  });

export const unitsQuery = (input: { outletId: string; itemId: string; status: "IN_STOCK" | "DEFECTIVE" }, enabled: boolean) =>
  queryOptions({
    queryKey: ["inventory", "units", input],
    queryFn: () => unwrap(api.inventory.admin.units.get({ query: input })),
    enabled,
  });

export const staffQuery = (query: StaffListQuery) =>
  queryOptions({ queryKey: ["staff", query], queryFn: () => unwrap(api.staff.get({ query })) });

export const taxonomyQuery = () =>
  queryOptions({ queryKey: ["taxonomy", "admin"], queryFn: () => unwrap(api.taxonomy.admin.categories.get()) });

export const repairIssuesQuery = () =>
  queryOptions({ queryKey: ["taxonomy", "issues"], queryFn: () => unwrap(api.taxonomy.admin.issues.get()) });

export const invalidateInventory = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: ["inventory"] });
