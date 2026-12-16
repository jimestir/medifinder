export const LOW_STOCK_LIMIT = 5;

export function stockBadge(stock: number) {
  if (stock <= 0) return { tone: 'empty', text: '0 · Sin stock' };
  if (stock === 1) return { tone: 'warn', text: '1 · Última unidad' };
  if (stock <= LOW_STOCK_LIMIT) return { tone: 'warn', text: stock + ' · Últimas unidades' };
  return { tone: 'ok', text: stock + ' unidades' };
}
