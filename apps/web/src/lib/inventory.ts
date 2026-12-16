import type { InventoryItem, Product } from '../types';
import { LOW_STOCK_LIMIT } from './stock.ts';

export type StockFilter = 'all' | 'available' | 'low' | 'empty';
export type InventoryOrder = 'recent' | 'name' | 'stock' | 'price';

export function inventoryDraft(productId: string, items: InventoryItem[]) {
  const item = items.find(row => row.productId === productId);
  return {
    productId,
    version: item?.version,
    stock: item ? String(item.stock) : '',
    price: item ? item.price.toFixed(2) : ''
  };
}

function normalize(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

export function visibleInventory(
  items: InventoryItem[],
  products: Map<string, Product>,
  query: string,
  filter: StockFilter,
  order: InventoryOrder,
  descending: boolean
) {
  const term = normalize(query);
  const name = (row: InventoryItem) => products.get(row.productId)?.name ?? row.productId;
  const compareName = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }).compare;
  return items.filter(row => {
    if (filter === 'available' && row.stock <= 0) return false;
    if (filter === 'low' && (row.stock <= 0 || row.stock > LOW_STOCK_LIMIT)) return false;
    if (filter === 'empty' && row.stock !== 0) return false;
    return !term || normalize(name(row)).includes(term) ||
      products.get(row.productId)?.ean?.includes(term);
  }).sort((a, b) => {
    const difference = order === 'recent' ? Date.parse(a.updatedAt) - Date.parse(b.updatedAt)
      : order === 'name' ? compareName(name(a), name(b)) : a[order] - b[order];
    return difference * (descending ? -1 : 1) || compareName(name(a), name(b));
  });
}
