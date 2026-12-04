import type { SerializedUnit, StockMovement } from "@baiki/db";
import type { SerializedUnitDto, StockMovementDto } from "@baiki/shared";

export function toMovementDto(m: StockMovement): StockMovementDto {
  return { ...m, createdAt: m.createdAt.toISOString() };
}

export function toUnitDto(u: SerializedUnit): SerializedUnitDto {
  return { ...u, createdAt: u.createdAt.toISOString() };
}
