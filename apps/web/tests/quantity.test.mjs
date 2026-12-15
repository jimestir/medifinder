import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuantity } from '../src/lib/quantity.ts';

test('el borrador vacío no se convierte en una cantidad cero', () => {
  assert.equal(parseQuantity('', 8), null);
  assert.equal(parseQuantity('2', 8), 2);
});

test('la cantidad debe ser un entero dentro del stock', () => {
  for (const invalid of ['0', '-1', '2.5', '9', '1e0', ' ']) {
    assert.equal(parseQuantity(invalid, 8), null);
  }
  assert.equal(parseQuantity('1', 8), 1);
  assert.equal(parseQuantity('8', 8), 8);
  assert.equal(parseQuantity('1', 0), null);
});
