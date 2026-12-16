import test from 'node:test';
import assert from 'node:assert/strict';
import { inventorySummary, inventoryCsv, filterGroups } from '../src/lib/panel.ts';

const row = { productId: 'a', stock: 3, price: 1.15, updatedAt: '2026-01-01T00:00:00Z' };
test('Los valores se suman en céntimos y no se solapan agotados y últimas unidades', () => {
  assert.deepEqual(inventorySummary([row, {...row, stock: 0}, {...row, stock: 6}]), {low:1, empty:1, value:10.35});
});
test('CSV respeta el orden, las comillas y las celdas que parecen fórmulas', () => {
  const csv = inventoryCsv([row], new Map([['a',{name:'=X;"Y"',ean:'0123'}]]));
  assert.ok(csv.startsWith('\ufeff'));
  assert.ok(csv.includes(`"'=X;""Y""";"0123";3;1,15;3,45;Últimas unidades`));
});
const group = {status:'CONFIRMED', createdAt:new Date(1).toISOString(), expiresAt:new Date(300000).toISOString(), items:[{productName:'Ácido'}]};
test('A cinco minutos entra en urgentes y al vencer pasa a caducadas', () => {
  assert.equal(filterGroups([group], 'aci','urgent','asc',0).length, 1);
  assert.equal(filterGroups([group], '','urgent','asc',-1).length, 0);
  assert.equal(filterGroups([group], '','urgent','asc',300000).length, 0);
  assert.equal(filterGroups([group], '','EXPIRED','asc',300000).length, 1);
});
test('Recogidas incluye las parciales y el orden no altera el historial', () => {
  const saved = {...group, createdAt:new Date(2).toISOString(), status:'PARTIALLY_PICKED_UP'};
  const list = [group,saved];
  assert.deepEqual(filterGroups(list,'','PICKED_UP','asc',400000),[saved]);
  assert.deepEqual(filterGroups(list,'','','desc',0),[saved,group]);
  assert.equal(list[0],group);
});
