import { useQuery } from "@tanstack/react-query";
import {
  authMeSchema,
  categoryTreeSchema,
  counterTechnicianSchema,
  outletSchema,
  shopSettingsSchema,
  type TaxonomyScope,
} from "@baiki/shared";
import { api } from "./api";
import { unwrap } from "./api-error";
import { cachedQueryOptions } from "./cached-query";
import { processOutbox } from "./outbox";
import { counterDb, ME_KEY, PENDING_LOCK_KEY, readMe, type StaffRow } from "./db";

function pendingLock(value: unknown): { staffId: string | null; handover: boolean } {
  if (typeof value !== "object" || value === null) return { staffId: null, handover: false };
  return {
    staffId: "staffId" in value && typeof value.staffId === "string" ? value.staffId : null,
    handover: "handover" in value && value.handover === true,
  };
}

export const meQuery = () =>
  cachedQueryOptions({
    key: ["auth", "me"],
    readCache: readMe,
    writeCache: async (me) => {
      await counterDb.kv.put({ key: ME_KEY, value: authMeSchema.parse(me) });
    },
    fetchRemote: async () => {
      // A lock done while offline is flushed to the server before trusting its cookie state.
      const pending = await counterDb.kv.get(PENDING_LOCK_KEY);
      if (pending) {
        // The staff cookie is still valid server-side, so the locked cashier's queue replays as them first.
        const { staffId, handover } = pendingLock(pending.value);
        if (staffId) await processOutbox(staffId);
        await unwrap(handover ? api.auth.pin.switch.post() : api.auth.pin.lock.post());
        await counterDb.kv.delete(PENDING_LOCK_KEY);
      }
      return unwrap(api.auth.me.get());
    },
  });

export const outletsQuery = () =>
  cachedQueryOptions({
    key: ["outlets"],
    readCache: async () => {
      const rows = await counterDb.outlets.toArray();
      return rows.length > 0 ? rows : null;
    },
    writeCache: async (rows) => {
      await counterDb.transaction("rw", counterDb.outlets, async () => {
        await counterDb.outlets.clear();
        await counterDb.outlets.bulkPut(outletSchema.array().parse(rows));
      });
    },
    fetchRemote: () => unwrap(api.outlets.get()),
  });

export const taxonomyQuery = (scope: TaxonomyScope) =>
  cachedQueryOptions({
    key: ["taxonomy", scope],
    readCache: async () => (await counterDb.taxonomy.get(scope))?.tree ?? null,
    writeCache: async (tree) => {
      await counterDb.taxonomy.put({ scope, tree: categoryTreeSchema.array().parse(tree) });
    },
    fetchRemote: () => unwrap(api.taxonomy.categories.get({ query: { scope } })),
  });

export const shopSettingsQuery = () =>
  cachedQueryOptions({
    key: ["shop", "settings"],
    readCache: async () => (await counterDb.shopSettings.toCollection().first()) ?? null,
    writeCache: async (settings) => {
      await counterDb.shopSettings.clear();
      await counterDb.shopSettings.put(shopSettingsSchema.parse(settings));
    },
    fetchRemote: () => unwrap(api.shop.settings.get()),
  });

export const techniciansQuery = (outletId: string) =>
  cachedQueryOptions({
    key: ["technicians", outletId],
    readCache: async () => {
      const rows = await counterDb.staff.where("outletId").equals(outletId).toArray();
      return rows.length > 0 ? rows.map(({ id, name, role, phone }) => ({ id, name, role, phone })) : null;
    },
    writeCache: async (techs) => {
      const rows: StaffRow[] = counterTechnicianSchema.array().parse(techs).map((t) => ({ ...t, outletId }));
      await counterDb.transaction("rw", counterDb.staff, async () => {
        await counterDb.staff.where("outletId").equals(outletId).delete();
        await counterDb.staff.bulkPut(rows);
      });
    },
    fetchRemote: () => unwrap(api.counter.technicians.get()),
  });

export const useOutlets = () => useQuery(outletsQuery());
export const useTaxonomy = (scope: TaxonomyScope) => useQuery(taxonomyQuery(scope));
export const useShopSettings = () => useQuery(shopSettingsQuery());
export const useTechnicians = (outletId: string) => useQuery(techniciansQuery(outletId));
