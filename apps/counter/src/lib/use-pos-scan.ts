import { useCallback } from "react";
import { useBarcodeScanner } from "@baiki/ui";
import { api } from "./api";
import { unwrap } from "./api-error";
import { counterDb, type CatalogRow } from "./db";

interface ScanContext {
  enabled: boolean;
  online: boolean;
  catalog: readonly CatalogRow[];
  onItem: (item: CatalogRow) => void;
  onUnit: (item: CatalogRow, unit: { id: string; imeiOrSerial: string }) => void;
  onNotFound: (code: string) => void;
}

/** Page-wide HID wedge: barcode then SKU from Dexie, then (online) an exact IMEI lookup. */
export function usePosScan({ enabled, online, catalog, onItem, onUnit, onNotFound }: ScanContext): void {
  const handle = useCallback(
    async (code: string) => {
      const byCode = (await counterDb.catalog.where("barcode").equals(code).first()) ?? (await counterDb.catalog.where("sku").equals(code).first());
      if (byCode) return onItem(byCode);
      if (online) {
        try {
          const units = await unwrap(api.inventory.units.get({ query: { imei: code } }));
          const unit = units[0];
          const item = unit ? catalog.find((c) => c.id === unit.itemId) : undefined;
          if (unit && item) return onUnit(item, unit);
        } catch (cause) {
          console.warn("[counter] IMEI lookup failed", cause);
        }
      }
      onNotFound(code);
    },
    [online, catalog, onItem, onUnit, onNotFound],
  );
  useBarcodeScanner({ onScan: (code) => void handle(code), enabled });
}
