import request from 'supertest';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/lib/password.js';

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { create: vi.fn(), findUnique: vi.fn() },
    pharmacy: { findUnique: vi.fn() }
  }
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: mocks.prisma }));

const pharmacyId = '22222222-2222-4222-8222-222222222222';

function createTestApp() {
  return createApp({
    searchRepository: { search: vi.fn(async () => []) }
  });
}

beforeEach(() => {
  mocks.prisma.user.create.mockReset();
  mocks.prisma.user.findUnique.mockReset();
  mocks.prisma.pharmacy.findUnique.mockReset();
});

describe('POST /api/auth/register', () => {
  it('registers a client and returns a token', async () => {
    mocks.prisma.user.create.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'lucia.garcia@correo.es',
      name: 'Lucía García',
      role: 'CLIENT',
      pharmacyId: null
    });

    const response = await request(createTestApp())
      .post('/api/auth/register')
      .send({
        email: 'Lucia.Garcia@correo.es',
        password: 'Farmacia2026',
        name: 'Lucía García',
        role: 'CLIENT'
      });

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ role: 'CLIENT', pharmacyId: null });
    expect(mocks.prisma.user.create.mock.calls[0][0].data).toMatchObject({
      email: 'lucia.garcia@correo.es',
      role: 'CLIENT',
      pharmacyId: null
    });
  });

  it('defaults to the CLIENT role when no role is sent', async () => {
    mocks.prisma.user.create.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'marta.diaz@correo.es',
      name: 'Marta Díaz',
      role: 'CLIENT',
      pharmacyId: null
    });

    const response = await request(createTestApp())
      .post('/api/auth/register')
      .send({ email: 'marta.diaz@correo.es', password: 'Farmacia2026', name: 'Marta Díaz' });

    expect(response.status).toBe(201);
    expect(mocks.prisma.user.create.mock.calls[0][0].data.role).toBe('CLIENT');
  });

  it('refuses to create a pharmacy account through public registration', async () => {
    const response = await request(createTestApp())
      .post('/api/auth/register')
      .send({
        email: 'intruso@correo.es',
        password: 'Farmacia2026',
        name: 'Intruso',
        role: 'PHARMACY',
        pharmacyId
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: 'Pharmacies must sign up through /api/auth/register-pharmacy'
    });
    expect(mocks.prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a client registration that carries a pharmacyId', async () => {
    const response = await request(createTestApp())
      .post('/api/auth/register')
      .send({
        email: 'cliente@correo.es',
        password: 'Farmacia2026',
        name: 'Cliente',
        role: 'CLIENT',
        pharmacyId
      });

    expect(response.status).toBe(400);
    expect(mocks.prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/register-pharmacy', () => {
  const body = {
    user: {
      email: 'Ana.Martin@FarmaciaCentral.es',
      password: 'Farmacia2026',
      name: 'Ana Martín'
    },
    pharmacy: {
      name: 'Farmacia Central',
      address: 'Calle Mayor 1',
      cp: '28001'
    }
  };

  it('creates the pharmacy as PENDING together with its account, without a token', async () => {
    mocks.prisma.user.create.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      email: 'ana.martin@farmaciacentral.es',
      name: 'Ana Martín',
      role: 'PHARMACY',
      pharmacyId,
      pharmacy: { status: 'PENDING' }
    });

    const response = await request(createTestApp())
      .post('/api/auth/register-pharmacy')
      .send(body);

    expect(response.status).toBe(201);
    expect(response.body.token).toBeUndefined();
    expect(response.body.pharmacyStatus).toBe('PENDING');
    expect(response.body.user).toMatchObject({ role: 'PHARMACY', pharmacyId });

    const data = mocks.prisma.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      email: 'ana.martin@farmaciacentral.es',
      role: 'PHARMACY',
      pharmacy: { create: { name: 'Farmacia Central', status: 'PENDING' } }
    });
    expect(data.passwordHash).not.toBe(body.user.password);
  });

  it('ignores a status sent by the client', async () => {
    mocks.prisma.user.create.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      email: 'ana.martin@farmaciacentral.es',
      name: 'Ana Martín',
      role: 'PHARMACY',
      pharmacyId,
      pharmacy: { status: 'PENDING' }
    });

    await request(createTestApp())
      .post('/api/auth/register-pharmacy')
      .send({ ...body, pharmacy: { ...body.pharmacy, status: 'APPROVED' } });

    const data = mocks.prisma.user.create.mock.calls[0][0].data;
    expect(data.pharmacy.create.status).toBe('PENDING');
  });

  it('returns 409 when the email is already registered', async () => {
    mocks.prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test'
      })
    );

    const response = await request(createTestApp())
      .post('/api/auth/register-pharmacy')
      .send(body);

    expect(response.status).toBe(409);
  });

  it('returns 400 when pharmacy data is missing', async () => {
    const response = await request(createTestApp())
      .post('/api/auth/register-pharmacy')
      .send({ user: body.user });

    expect(response.status).toBe(400);
    expect(mocks.prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login for pharmacy accounts', () => {
  async function pharmacyUser(status: 'PENDING' | 'APPROVED' | 'REJECTED') {
    return {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'ana.martin@farmaciacentral.es',
      name: 'Ana Martín',
      role: 'PHARMACY',
      pharmacyId,
      passwordHash: await hashPassword('Farmacia2026'),
      pharmacy: { status }
    };
  }

  const credentials = { email: 'ana.martin@farmaciacentral.es', password: 'Farmacia2026' };

  it('refuses to log in while the pharmacy is pending approval', async () => {
    mocks.prisma.user.findUnique.mockResolvedValue(await pharmacyUser('PENDING'));

    const response = await request(createTestApp()).post('/api/auth/login').send(credentials);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Pharmacy pending approval' });
  });

  it('refuses to log in when the pharmacy was rejected', async () => {
    mocks.prisma.user.findUnique.mockResolvedValue(await pharmacyUser('REJECTED'));

    const response = await request(createTestApp()).post('/api/auth/login').send(credentials);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Pharmacy registration was rejected' });
  });

  it('logs in once the pharmacy is approved', async () => {
    mocks.prisma.user.findUnique.mockResolvedValue(await pharmacyUser('APPROVED'));

    const response = await request(createTestApp()).post('/api/auth/login').send(credentials);

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).not.toHaveProperty('pharmacy');
  });
});
