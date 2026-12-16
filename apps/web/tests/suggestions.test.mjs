import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestProducts } from '../src/lib/suggestions.ts';

const products = [
  { name: 'Crema con vitamina C', categoryId: 'piel' },
  { name: 'Vitamina D', categoryId: 'vit' },
  { name: 'Vitamina C', categoryId: 'vit' },
  { name: 'Vitamina C', categoryId: 'vit' },
  { name: 'Ácido fólico', categoryId: null }
];

test('requiere dos letras y admite búsquedas sin coincidencias', () => {
  for (const q of ['', ' v ', 'xyz']) assert.deepEqual(suggestProducts(products, q, ''), []);
});

test('prioriza el inicio del nombre y elimina duplicados', () => {
  assert.deepEqual(suggestProducts(products, ' VIT ', ''), ['Vitamina D', 'Vitamina C', 'Crema con vitamina C']);
  assert.deepEqual(suggestProducts(products, 'folico', ''), ['Ácido fólico']);
});

test('respeta la categoría y limita las sugerencias a seis', () => {
  assert.deepEqual(suggestProducts(products, 'vit', 'piel'), ['Crema con vitamina C']);
  const many = Array.from({ length: 10 }, (_, n) => ({ name: 'Producto ' + n, categoryId: null }));
  assert.equal(suggestProducts(many, 'pro', '').length, 6);
});
