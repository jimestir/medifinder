import test from 'node:test';
import assert from 'node:assert/strict';
import { stockBadge } from '../src/lib/stock.ts';

for (const [stock, tone, text] of [
  [0, 'empty', '0 · Sin stock'],
  [1, 'warn', '1 · Última unidad'],
  [2, 'warn', '2 · Últimas unidades'],
  [5, 'warn', '5 · Últimas unidades'],
  [6, 'ok', '6 unidades']
]) {
  test('stock de ' + stock + ' muestra ' + text, () => {
    assert.deepEqual(stockBadge(stock), { tone, text });
  });
}
