import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceMeters, formatDistance, orderPharmacies } from '../src/lib/proximity.ts';

const origin = { lat: 0, lng: 0 };

test('mide en metros y ajusta la longitud a la latitud', () => {
  assert.equal(distanceMeters(origin, origin), 0);
  assert.equal(Math.round(distanceMeters(origin, { lat: 1, lng: 0 })), 111195);
  assert.equal(Math.round(distanceMeters({ lat: 60, lng: 0 }, { lat: 60, lng: 1 })), 55597);
});

test('conserva empates y deja al final las coordenadas ausentes o incorrectas', () => {
  const items = [
    { lat: null, lng: 2 }, { lat: 2, lng: 0 }, { lat: 1, lng: 0 },
    { lat: -1, lng: 0 }, { lat: 93, lng: 0 }
  ];
  const sorted = orderPharmacies(items, origin);
  assert.deepEqual(sorted.map(r => r.pharmacy.lat), [1, -1, 2, null, 93]);
  assert.deepEqual(orderPharmacies(items, null).map(r => r.pharmacy.lat), [null, 2, 1, -1, 93]);
  assert.deepEqual(orderPharmacies([], origin), []);
});

test('presenta distancias en metros o kilómetros', () => {
  assert.equal(formatDistance(null), 'Distancia no disponible');
  assert.equal(formatDistance(999), '999 m');
  assert.equal(formatDistance(1000), '1 km');
  assert.equal(formatDistance(1520), '1,5 km');
});
