import type { InventoryItemDto, ItemType } from "@baiki/shared";
import type { api } from "../../lib/api";

export interface ItemForm {
  itemType: ItemType;
  sku: string;
  barcode: string;
  name: string;
  categoryId: string;
  brandId: string;
  modelId: string;
  costPriceSen: number;
  sellingPriceSen: number;
  isSerialized: boolean;
  trackStock: boolean;
  lowStockThreshold: string;
  imageKey: string | null;
  isActive: boolean;
}

export const NONE = "NONE";

export const emptyItemForm: ItemForm = {
  itemType: "RETAIL",
  sku: "",
  barcode: "",
  name: "",
  categoryId: NONE,
  brandId: NONE,
  modelId: NONE,
  costPriceSen: 0,
  sellingPriceSen: 0,
  isSerialized: false,
  trackStock: true,
  lowStockThreshold: "3",
  imageKey: null,
  isActive: true,
};

export function formFromItem(item: InventoryItemDto): ItemForm {
  return {
    itemType: item.itemType,
    sku: item.sku,
    barcode: item.barcode ?? "",
    name: item.name,
    categoryId: item.categoryId ?? NONE,
    brandId: item.brandId ?? NONE,
    modelId: item.modelId ?? NONE,
    costPriceSen: item.costPriceSen ?? 0,
    sellingPriceSen: item.sellingPriceSen,
    isSerialized: item.isSerialized,
    trackStock: item.trackStock,
    lowStockThreshold: String(item.lowStockThreshold),
    imageKey: item.imageKey,
    isActive: item.isActive,
  };
}

type CreateBody = Parameters<typeof api.inventory.items.post>[0];

const orNull = (value: string) => (value === NONE ? null : value);

export function toItemBody(form: ItemForm): CreateBody {
  const service = form.itemType === "SERVICE";
  const barcode = form.barcode.trim();
  return {
    sku: form.sku.trim(),
    barcode: barcode === "" ? null : barcode,
    name: form.name.trim(),
    itemType: form.itemType,
    categoryId: orNull(form.categoryId),
    brandId: orNull(form.brandId),
    modelId: orNull(form.modelId),
    costPriceSen: form.costPriceSen,
    sellingPriceSen: form.sellingPriceSen,
    isSerialized: service ? false : form.isSerialized,
    trackStock: service ? false : form.trackStock || form.isSerialized,
    lowStockThreshold: form.lowStockThreshold === "" ? 3 : Number.parseInt(form.lowStockThreshold, 10),
    imageKey: form.imageKey,
    isActive: form.isActive,
  };
}

export const isItemFormValid = (form: ItemForm): boolean => form.sku.trim() !== "" && form.name.trim() !== "";
