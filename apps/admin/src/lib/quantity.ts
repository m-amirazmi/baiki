export const toQuantity = (value: string): number => (value === "" ? 0 : Number.parseInt(value, 10));
