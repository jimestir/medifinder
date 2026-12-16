import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchFilters } from '../src/search/types.js';

const { findMany, groupBy } = vi.hoisted(() => ({ findMany: vi.fn(), groupBy: vi.fn() }));

vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    inventory: {
      findMany, groupBy
    }
  }
}));

import { prismaSearchRepository } from '../src/search/prisma-search-repository.js';

const baseFilters: SearchFilters = {
  sort: 'price_asc',
  limit: 20,
  offset: 0
};

const databaseRow = {
  stock: 7,
  updatedAt: new Date('2026-11-19T13:15:00+01:00'),
  price: 4.5,
  product: {
    id: 'product-1',
    name: 'Paracetamol 500 mg',
    ean: '8412345678901',
    requiresPrescription: false
  },
  pharmacy: {
    id: 'pharmacy-1',
    name: 'Farmacia Central',
    cp: '28001',
    lat: 40.4168,
    lng: -3.7038
  }
};

beforeEach(() => {
  findMany.mockReset();
  groupBy.mockReset().mockResolvedValue([]);
});

describe('prismaSearchRepository', () => {
  it('filters before pagination and compares with prices outside the page', async () => {
    findMany.mockResolvedValue([databaseRow]);
    groupBy.mockResolvedValue([{ productId: 'product-1', _min: { price: 4 }, _count: { _all: 2 } }]);
    const rows = await prismaSearchRepository.search({
      ...baseFilters, inStock: true, cp: '28001', offset: 20, sort: 'price_desc'
    });
    expect(findMany.mock.calls[0][0].where.stock).toEqual({ gt: 0 });
    expect(groupBy.mock.calls[0][0].where).toEqual({
      pharmacy: { status: 'APPROVED', cp: '28001' }, stock: { gt: 0 }, productId: { in: ['product-1'] }
    });
    expect(rows[0].bestPrice).toBe(false);
  });

  it('marks tied prices and excludes unavailable and single offers', async () => {
    findMany.mockResolvedValue([
      databaseRow,
      { ...databaseRow, pharmacy: { ...databaseRow.pharmacy, id: 'other' } },
      { ...databaseRow, stock: 0 },
      { ...databaseRow, product: { ...databaseRow.product, id: 'product-2' } }
    ]);
    groupBy.mockResolvedValue([
      { productId: 'product-1', _min: { price: 4.5 }, _count: { _all: 2 } },
      { productId: 'product-2', _min: { price: 4.5 }, _count: { _all: 1 } }
    ]);
    const rows = await prismaSearchRepository.search(baseFilters);
    expect(rows.map(row => row.bestPrice)).toEqual([true, true, false, false]);
  });

  it('computes savings in cents only for available minima across pages', async () => {
    findMany.mockResolvedValue([databaseRow, { ...databaseRow, stock: 0 }, { ...databaseRow, price: 5 }]);
    groupBy.mockResolvedValue([{ productId: 'product-1', _min: { price: 4.5 }, _max: { price: 5.13 }, _count: { _all: 3 } }]);
    const rows = await prismaSearchRepository.search(baseFilters);
    expect(rows.map(r => r.savings)).toEqual([0.63, undefined, undefined]);
    expect(groupBy.mock.calls[0][0]._max).toEqual({ price: true });
  });

  it('maps database rows to SearchResultRow', async () => {
    findMany.mockResolvedValue([databaseRow]);

    const rows = await prismaSearchRepository.search(baseFilters);

    expect(rows).toEqual([
      {
        productId: 'product-1',
        productName: 'Paracetamol 500 mg',
        productEan: '8412345678901',
        requiresPrescription: false,
        pharmacyId: 'pharmacy-1',
        pharmacyName: 'Farmacia Central',
        cp: '28001',
        stock: 7,
        bestPrice: false,
        updatedAt: '2026-11-19T12:15:00.000Z',
        price: 4.5,
        lat: 40.4168,
        lng: -3.7038
      }
    ]);
  });

  it('applies filters, ordering and pagination to the query', async () => {
    findMany.mockResolvedValue([]);

    await prismaSearchRepository.search({
      q: 'para',
      cp: '28001',
      pharmacyId: '11111111-1111-4111-8111-111111111111',
      categoryId: '22222222-2222-4222-8222-222222222222',
      sort: 'price_desc',
      limit: 5,
      offset: 10
    });

    expect(findMany).toHaveBeenCalledWith({
      where: {
        stock: { gte: 0 },
        pharmacyId: '11111111-1111-4111-8111-111111111111',
        pharmacy: { status: 'APPROVED', cp: '28001' },
        product: {
          name: { contains: 'para', mode: 'insensitive' },
          categoryId: '22222222-2222-4222-8222-222222222222'
        }
      },
      select: expect.objectContaining({ updatedAt: true }),
      orderBy: [
        { price: 'desc' },
        { pharmacy: { name: 'asc' } },
        { product: { name: 'asc' } },
        { id: 'asc' }
      ],
      skip: 10,
      take: 5
    });
  });

  it('only returns approved pharmacies, even without filters', async () => {
    findMany.mockResolvedValue([]);

    await prismaSearchRepository.search(baseFilters);

    const query = findMany.mock.calls[0][0];

    expect(query.where).toEqual({
      stock: { gte: 0 },
      pharmacy: { status: 'APPROVED' }
    });
    expect(query.orderBy[0]).toEqual({ price: 'asc' });
    expect(query.skip).toBe(0);
    expect(query.take).toBe(20);
  });
});
