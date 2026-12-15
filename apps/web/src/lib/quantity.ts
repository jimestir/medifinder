export function parseQuantity(value: string, stock: number): number | null {
  const quantity = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= stock
    ? quantity : null;
}
