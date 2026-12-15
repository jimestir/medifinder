import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { eventTitle, parseEvent, subscribePharmacy } from '../src/lib/pharmacyEvents.ts';

const event = {
  type: 'reservation.created', pharmacyId: 'demo', timestamp: '2026-12-01T10:00:00Z',
  data: { groupId: 'uno', status: 'CONFIRMED' }
};

test('los avisos ignoran los latidos y los mensajes incompletos', () => {
  for (const input of [': ping', 'data: {', 'data: {}']) assert.equal(parseEvent(input), null);
  assert.deepEqual(parseEvent('data: ' + JSON.stringify(event)), event);
});

test('presenta avisos de reserva e inventario en lenguaje natural', () => {
  assert.equal(eventTitle(event), 'Nueva reserva');
  assert.equal(eventTitle({type: 'inventory.updated'}), 'Inventario actualizado');
  for (const [status, label] of Object.entries({
    PICKED_UP: 'Reserva recogida', PARTIALLY_PICKED_UP: 'Recogida parcial',
    CANCELLED: 'Reserva cancelada', EXPIRED: 'Reserva caducada'
  })) assert.equal(eventTitle({ type: 'reservation.updated', data: { status } }), label);
});

test('reconecta tras el cierre, lee bloques fragmentados y detiene los reintentos al salir', async t => {
  const states = [];
  const received = [];
  const calls = t.mock.method(globalThis, 'fetch', async () => {
    const body = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        for (const chunk of [': ping\n\ndata: ', JSON.stringify(event) + '\r', '\n\r\n']) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      }
    });
    return new Response(body, {headers: {'Content-Type': 'text/event-stream; charset=utf-8'}});
  });
  t.mock.timers.enable({apis: ['setTimeout']});
  const stop = subscribePharmacy({
    url: '/test', getToken: () => 'demo',
    onState: state => states.push(state), onEvent: item => received.push(item)
  });
  await setImmediate();
  assert.deepEqual(states, ['open', 'retrying']);
  assert.deepEqual(received, [event]);
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.equal(calls.mock.callCount(), 2);
  assert.deepEqual(states, ['open', 'retrying', 'open', 'retrying']);
  stop();
  t.mock.timers.tick(30000);
  assert.equal(calls.mock.callCount(), 2);
});

test('no reintenta indefinidamente si la sesión ha caducado', async t => {
  const states = [];
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 401}));
  const stop = subscribePharmacy({
    url: '/test', getToken: () => 'demo', onState: state => states.push(state), onEvent: () => {}
  });
  await setImmediate();
  stop();
  assert.deepEqual(states, ['denied']);
});
