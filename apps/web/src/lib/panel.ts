import type { InventoryItem, Product, ReservationGroup } from '../types';
import { LOW_STOCK_LIMIT } from './stock.ts';

export const urgentMs = 5 * 60_000;
export function reservationState(group: ReservationGroup, now: number) {
  if (group.status !== 'CONFIRMED') return group.status;
  return Date.parse(group.expiresAt) <= now ? 'EXPIRED' : 'CONFIRMED';
}

export function filterGroups(groups: ReservationGroup[], query: string, filter: string, order: string, now: number) {
  const clean = (s: string) => s.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const term = clean(query);
  return groups.filter(g => {
    const status = reservationState(g, now);
    if (filter === 'urgent') {
      if (status !== 'CONFIRMED' || Date.parse(g.expiresAt) - now > urgentMs) return false;
    } else if (filter === 'PICKED_UP') {
      if (status !== 'PICKED_UP' && status !== 'PARTIALLY_PICKED_UP') return false;
    } else if (filter && status !== filter) return false;
    return !term || g.items.some(i => clean(i.productName ?? '').includes(term));
  }).sort((a,b) => (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * (order === 'asc' ? 1 : -1));
}

const cents = (row: InventoryItem) => Math.round(row.price * 100);
export function inventorySummary(rows: InventoryItem[]) {
  return {
    low: rows.filter(r => r.stock > 0 && r.stock <= LOW_STOCK_LIMIT).length,
    empty: rows.filter(r => !r.stock).length,
    value: rows.reduce((sum, r) => sum + cents(r) * r.stock, 0) / 100
  };
}

export function inventoryCsv(rows: InventoryItem[], products: Map<string, Product>) {
  const quote = (value: string) => {
    const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const decimal = (n: number) => (n / 100).toFixed(2).replace('.', ',');
  return '\uFEFF' + [
    'Producto;EAN;Existencias;Precio (€);Valor (€);Estado;Actualización (UTC)',
    ...rows.map(r => {
      const p = products.get(r.productId);
      return [quote(p?.name ?? r.productId), quote(p?.ean ?? ''), r.stock, decimal(cents(r)),
        decimal(cents(r) * r.stock), !r.stock ? 'Agotado' : r.stock <= LOW_STOCK_LIMIT ? 'Últimas unidades' : 'Disponible',
        new Date(r.updatedAt).toISOString()].join(';');
    })
  ].join('\r\n');
}
