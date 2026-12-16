import type { Product } from '../types';

function normalize(text: string) {
  return text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

export function suggestProducts(products: Pick<Product, 'name' | 'categoryId'>[], value: string, categoryId: string) {
  const query = normalize(value);
  if (query.length < 2) return [];
  const prefix: string[] = [];
  const other: string[] = [];
  const seen = new Set<string>();
  for (const product of products) {
    if (categoryId && product.categoryId !== categoryId) continue;
    const name = normalize(product.name);
    if (!name.includes(query) || seen.has(name)) continue;
    seen.add(name);
    (name.startsWith(query) ? prefix : other).push(product.name);
    if (prefix.length === 6) break;
  }
  return [...prefix, ...other].slice(0, 6);
}
