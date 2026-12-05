import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { unwrap } from "./api-error";
import { counterDb } from "./db";

export type CatalogTarget =
  | { kind: "brand"; categoryId: string }
  | { kind: "model"; brandId: string };

export type CatalogEdit = { kind: "brand" | "model"; id: string };

/**
 * Owner-only brand/model CRUD (server rejects other roles). Remove is a soft delete: it hides the
 * item from pickers while past tickets keep their link. The Dexie mirror is dropped so the refetch
 * shows the change instead of the stale cache.
 */
export function useCatalogMutations(onDone: () => void) {
  const queryClient = useQueryClient();
  const settle = async () => {
    await counterDb.taxonomy.clear();
    await queryClient.invalidateQueries({ queryKey: ["taxonomy"] });
    onDone();
  };
  const create = useMutation({
    mutationFn: (v: { target: CatalogTarget; name: string; sortOrder: number }): Promise<unknown> =>
      v.target.kind === "brand"
        ? unwrap(api.taxonomy.counter.brands.post({ categoryId: v.target.categoryId, name: v.name, sortOrder: v.sortOrder }))
        : unwrap(api.taxonomy.counter.models.post({ brandId: v.target.brandId, name: v.name, sortOrder: v.sortOrder })),
    onSuccess: settle,
  });
  const rename = useMutation({
    mutationFn: (v: { edit: CatalogEdit; name: string }): Promise<unknown> =>
      v.edit.kind === "brand"
        ? unwrap(api.taxonomy.counter.brands({ id: v.edit.id }).patch({ name: v.name }))
        : unwrap(api.taxonomy.counter.models({ id: v.edit.id }).patch({ name: v.name })),
    onSuccess: settle,
  });
  const remove = useMutation({
    mutationFn: (edit: CatalogEdit): Promise<unknown> =>
      edit.kind === "brand"
        ? unwrap(api.taxonomy.counter.brands({ id: edit.id }).delete())
        : unwrap(api.taxonomy.counter.models({ id: edit.id }).delete()),
    onSuccess: settle,
  });
  return { create, rename, remove };
}
