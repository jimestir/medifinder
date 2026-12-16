import express from 'express';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { EventHub, eventHub } from '../src/events/hub.js';
import { initSse, writeEvent } from '../src/events/sse.js';
import type { PharmacyEvent } from '../src/events/types.js';
import { signAccessToken } from '../src/lib/jwt.js';
import type { Response } from 'express';

const mocks = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    inventory: { update: vi.fn() },
    reservation: { findMany: vi.fn(), update: vi.fn() },
    reservationGroup: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn()
    }
  };

  const prisma = {
    $transaction: vi.fn(),
    pharmacy: { findUnique: vi.fn() },
    product: { findUnique: vi.fn(), findMany: vi.fn() },
    inventory: { create: vi.fn(), update: vi.fn() }
  };

  return { tx, prisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mocks.prisma }));

import { inventoryRouter } from '../src/routes/inventory.js';
import { reservationsRouter } from '../src/routes/reservations.js';

const clientId = '11111111-1111-4111-8111-111111111111';
const pharmacyId = '22222222-2222-4222-8222-222222222222';
const groupId = '44444444-4444-4444-8444-444444444444';
const productId = '55555555-5555-4555-8555-555555555555';
const itemId = '66666666-6666-4666-8666-666666666666';

function tokenFor(
  role: 'CLIENT' | 'PHARMACY' | 'ADMIN',
  options: { pharmacyId?: string | null } = {}
) {
  return signAccessToken({
    sub: clientId,
    email: 'test@example.com',
    role,
    pharmacyId: options.pharmacyId ?? null
  });
}

function reservationEvent(): PharmacyEvent {
  return {
    type: 'reservation.created',
    pharmacyId,
    timestamp: new Date().toISOString(),
    data: { groupId, status: 'CONFIRMED' }
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.prisma.$transaction.mockImplementation(
    (callback: (tx: typeof mocks.tx) => unknown) => callback(mocks.tx)
  );
  mocks.prisma.pharmacy.findUnique.mockResolvedValue({ status: 'APPROVED' });
  mocks.prisma.product.findMany.mockResolvedValue([]);
});

describe('GET /api/events/pharmacy', () => {
  it('returns 401 without a token', async () => {
    const app = createApp({ eventHub: new EventHub() });
    const response = await request(app).get('/api/events/pharmacy');

    expect(response.status).toBe(401);
  });

  it('returns 403 for a CLIENT', async () => {
    const app = createApp({ eventHub: new EventHub() });
    const response = await request(app)
      .get('/api/events/pharmacy')
      .set('Authorization', `Bearer ${tokenFor('CLIENT')}`);

    expect(response.status).toBe(403);
  });

  it('returns 403 for a PHARMACY account without a linked pharmacy', async () => {
    const app = createApp({ eventHub: new EventHub() });
    const response = await request(app)
      .get('/api/events/pharmacy')
      .set('Authorization', `Bearer ${tokenFor('PHARMACY', { pharmacyId: null })}`);

    expect(response.status).toBe(403);
  });

  it('returns 400 for ADMIN without a pharmacyId query', async () => {
    const app = createApp({ eventHub: new EventHub() });
    const response = await request(app)
      .get('/api/events/pharmacy')
      .set('Authorization', `Bearer ${tokenFor('ADMIN')}`);

    expect(response.status).toBe(400);
  });

  it('returns 400 for ADMIN with an invalid pharmacyId query', async () => {
    const app = createApp({ eventHub: new EventHub() });
    const response = await request(app)
      .get('/api/events/pharmacy')
      .query({ pharmacyId: 'not-a-uuid' })
      .set('Authorization', `Bearer ${tokenFor('ADMIN')}`);

    expect(response.status).toBe(400);
  });
});

describe('SSE helpers', () => {
  it('initSse sets streaming headers and flushes them', () => {
    const res = {
      status: vi.fn(),
      setHeader: vi.fn(),
      flushHeaders: vi.fn()
    };

    initSse(res as unknown as Response);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Type',
      'text/event-stream'
    );
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
    expect(res.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
    expect(res.flushHeaders).toHaveBeenCalled();
  });

  it('writeEvent serializes the SSE event and data lines', () => {
    const res = {
      destroyed: false,
      writableEnded: false,
      write: vi.fn()
    };
    const event = reservationEvent();

    writeEvent(res as unknown as Response, event);

    expect(res.write).toHaveBeenCalledWith(`event: ${event.type}\n`);
    expect(res.write).toHaveBeenCalledWith(
      `data: ${JSON.stringify(event)}\n\n`
    );
  });

  it('writeEvent skips writing when the response is already closed', () => {
    const res = {
      destroyed: true,
      writableEnded: false,
      write: vi.fn()
    };

    writeEvent(res as unknown as Response, reservationEvent());

    expect(res.write).not.toHaveBeenCalled();
  });
});

describe('event publishing', () => {
  function reservationsApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/reservations', reservationsRouter);
    return app;
  }

  function inventoryApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/inventory', inventoryRouter);
    return app;
  }

  it('publishes reservation.created after creating a group', async () => {
    mocks.tx.$queryRaw.mockResolvedValue([
      { id: 'inventory-1', stock: 10, version: 1 }
    ]);
    mocks.tx.inventory.update.mockResolvedValue({});
    mocks.tx.reservationGroup.create.mockResolvedValue({
      id: groupId,
      userId: clientId,
      pharmacyId,
      status: 'CONFIRMED',
      expiresAt: new Date('2026-11-18T13:00:00.000Z'),
      createdAt: new Date('2026-11-18T12:30:00.000Z'),
      pharmacy: { name: 'Farmacia Central' },
      user: { name: 'Cliente', email: 'c@example.com', phone: null },
      items: []
    });

    const publish = vi.spyOn(eventHub, 'publish');

    const response = await request(reservationsApp())
      .post('/api/reservations/groups')
      .set('Authorization', `Bearer ${tokenFor('CLIENT')}`)
      .send({ pharmacyId, items: [{ productId, quantity: 2 }] });

    expect(response.status).toBe(201);
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'reservation.created',
        pharmacyId,
        data: { groupId, status: 'CONFIRMED' }
      })
    );
  });

  it('publishes reservation.updated after cancelling a group', async () => {
    mocks.tx.reservationGroup.findUnique.mockResolvedValue({
      id: groupId,
      userId: clientId,
      pharmacyId,
      items: [
        { id: itemId, pharmacyId, productId, quantity: 2, status: 'CONFIRMED' }
      ]
    });
    mocks.tx.$queryRaw.mockResolvedValue([
      { id: 'inventory-1', stock: 5, version: 1 }
    ]);
    mocks.tx.inventory.update.mockResolvedValue({});
    mocks.tx.reservation.update.mockResolvedValue({});
    mocks.tx.reservation.findMany.mockResolvedValue([{ status: 'CANCELLED' }]);
    mocks.tx.reservationGroup.update.mockResolvedValue({
      id: groupId,
      userId: clientId,
      pharmacyId,
      status: 'CANCELLED',
      expiresAt: new Date('2026-11-18T13:00:00.000Z'),
      createdAt: new Date('2026-11-18T12:30:00.000Z'),
      pharmacy: { name: 'Farmacia Central' },
      user: { name: 'Cliente', email: 'c@example.com', phone: null },
      items: []
    });

    const publish = vi.spyOn(eventHub, 'publish');

    const response = await request(reservationsApp())
      .post(`/api/reservations/groups/${groupId}/cancel`)
      .set('Authorization', `Bearer ${tokenFor('CLIENT')}`)
      .send({ all: true });

    expect(response.status).toBe(200);
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'reservation.updated',
        pharmacyId,
        data: { groupId, status: 'CANCELLED' }
      })
    );
  });

  it('publishes inventory.updated after a versioned edit', async () => {
    mocks.prisma.product.findUnique.mockResolvedValue({ id: productId });
    mocks.prisma.inventory.update.mockResolvedValue({
      id: 'inventory-1',
      pharmacyId,
      productId,
      stock: 10,
      price: 5.25,
      version: 2,
      updatedAt: new Date('2026-11-18T12:30:00.000Z')
    });

    const publish = vi.spyOn(eventHub, 'publish');

    const response = await request(inventoryApp())
      .put('/api/inventory')
      .set('Authorization', `Bearer ${tokenFor('PHARMACY', { pharmacyId })}`)
      .send({ productId, stock: 10, price: 5.25, version: 1 });

    expect(response.status).toBe(200);
    expect(mocks.prisma.inventory.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { pharmacyId_productId: { pharmacyId, productId }, version: 1 },
      data: { stock: 10, price: 5.25, version: { increment: 1 } }
    }));
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'inventory.updated',
        pharmacyId,
        data: { productId, stock: 10, price: 5.25 }
      })
    );
  });

  function writeInventory(extra: Record<string, unknown> = {}) {
    return request(inventoryApp()).put('/api/inventory')
      .set('Authorization', 'Bearer ' + tokenFor('PHARMACY', { pharmacyId }))
      .send({ productId, stock: 0, price: 14.95, ...extra });
  }

  it('creates a new inventory row without a version', async () => {
    mocks.prisma.product.findUnique.mockResolvedValue({ id: productId });
    mocks.prisma.inventory.create.mockResolvedValue({
      id: 'item', pharmacyId, productId, stock: 0, price: 14.95, version: 1, updatedAt: new Date()
    });
    const result = await writeInventory();
    expect(result.status).toBe(200);
    expect(result.body.version).toBe(1);
    expect(mocks.prisma.inventory.create).toHaveBeenCalledWith(expect.objectContaining({
      data: { pharmacyId, productId, stock: 0, price: 14.95 }
    }));
  });

  it.each(['P2025', 'P2002'])('returns 409 without publishing on conflict %s', async code => {
    vi.clearAllMocks();
    mocks.prisma.product.findUnique.mockResolvedValue({ id: productId });
    const publish = vi.spyOn(eventHub, 'publish');
    const edit = code === 'P2025';
    const operation = edit ? mocks.prisma.inventory.update : mocks.prisma.inventory.create;
    operation.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Conflict', {
      code, clientVersion: 'test'
    }));
    const response = await writeInventory(edit ? { version: 1 } : {});
    expect(response.status).toBe(409);
    expect(publish).not.toHaveBeenCalled();
    expect(edit ? mocks.prisma.inventory.create : mocks.prisma.inventory.update).not.toHaveBeenCalled();
  });

  it.each([{ version: 0 }, { version: 1.5 }, { stock: -1 }, { price: 1.234 }])(
    'rejects invalid inventory values %j', async fields => {
      expect((await writeInventory(fields)).status).toBe(400);
    }
  );
});
