import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryDraft, visibleInventory } from '../src/lib/inventory.ts';

const products = new Map([
  ['a', { name: 'Ácido fólico', ean: '840001' }],
  ['b', { name: 'Protector solar', ean: '840002' }],
  ['c', { name: 'Vitamina C', ean: null }],
  ['d', { name: 'Crema', ean: '840004' }]
]);
const items = [
  { productId: 'b', stock: 5, price: 12, version: 3, updatedAt: '2026-10-01' },
  { productId: 'c', stock: 6, price: 5, version: 2, updatedAt: '2026-09-11' },
  { productId: 'a', stock: 0, price: 2.5, version: 1, updatedAt: '2026-11-10' },
  { productId: 'd', stock: 1, price: 5, version: 4, updatedAt: '2026-10-10' }
];
function ids(query = '', filter = 'all', order = 'name', desc = false) {
  return visibleInventory(items, products, query, filter, order, desc).map(row => row.productId).join('');
}

test('carga los datos de cada producto y deja el alta sin valores heredados', () => {
  assert.deepEqual(inventoryDraft('a', items), { productId: 'a', stock: '0', price: '2.50', version: 1 });
  assert.deepEqual(inventoryDraft('b', items), { productId: 'b', stock: '5', price: '12.00', version: 3 });
  assert.deepEqual(inventoryDraft('nuevo', items), { productId: 'nuevo', stock: '', price: '', version: undefined });
});

test('encuentra nombres con tildes y partes de un EAN', () => {
  assert.equal(ids(' ACIDO foL '), 'a');
  assert.equal(ids('0002'), 'b');
  assert.equal(ids('ausente'), '');
});

test('distingue agotados, últimas unidades y todos los productos disponibles', () => {
  assert.equal(ids('', 'empty'), 'a');
  assert.equal(ids('', 'low'), 'db');
  assert.equal(ids('', 'available'), 'dbc');
  assert.equal(ids('solar', 'empty'), '');
  assert.equal(ids('solar', 'low'), 'b');
});

test('ordena sin modificar el original y desempata por nombre', () => {
  assert.equal(ids(), 'adbc');
  assert.equal(ids('', 'all', 'name', true), 'cbda');
  assert.equal(ids('', 'all', 'stock'), 'adbc');
  assert.equal(ids('', 'all', 'stock', true), 'cbda');
  assert.equal(ids('', 'all', 'price'), 'adcb');
  assert.equal(ids('', 'all', 'price', true), 'bdca');
  assert.equal(ids('', 'all', 'recent', true), 'adbc');
  assert.equal(items.map(row => row.productId).join(''), 'bcad');
});
