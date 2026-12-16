import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import type {
  SearchFilters,
  SearchRepository,
  SearchResultRow
} from './types.js';

function buildWhere(filters: SearchFilters): Prisma.InventoryWhereInput {
  const where: Prisma.InventoryWhereInput = {
    stock: filters.inStock ? { gt: 0 } : { gte: 0 }
  };

  if (filters.pharmacyId) {
    where.pharmacyId = filters.pharmacyId;
  }

  // Only approved pharmacies are visible to customers; PENDING or REJECTED
  // ones can prepare their inventory but must not appear in the comparison.
  where.pharmacy = {
    status: 'APPROVED',
    ...(filters.cp ? { cp: filters.cp } : {})
  };

  if (filters.q || filters.categoryId) {
    where.product = {
      ...(filters.q
        ? { name: { contains: filters.q, mode: 'insensitive' } }
        : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {})
    };
  }

  return where;
}

export const prismaSearchRepository: SearchRepository = {
  async search(filters: SearchFilters): Promise<SearchResultRow[]> {
    const priceOrder = filters.sort === 'price_desc' ? 'desc' : 'asc';

    const rows = await prisma.inventory.findMany({
      where: buildWhere(filters),
      select: {
        stock: true,
        updatedAt: true,
        price: true,
        product: {
          select: { id: true, name: true, ean: true, requiresPrescription: true }
        },
        pharmacy: {
          select: { id: true, name: true, cp: true, lat: true, lng: true }
        }
      },
      // The extra keys keep pagination stable when several rows share a price.
      orderBy: [
        { price: priceOrder },
        { pharmacy: { name: 'asc' } },
        { product: { name: 'asc' } },
        { id: 'asc' }
      ],
      skip: filters.offset,
      take: filters.limit
    });

    // Compara cada producto con todas sus ofertas disponibles, incluso en otras páginas.
    const productIds = [...new Set(rows.filter(row => row.stock > 0).map(row => row.product.id))];
    const minima = new Map<string, number>();
    const maxima = new Map<string, number>();
    if (productIds.length && !filters.pharmacyId) {
      const groups = await prisma.inventory.groupBy({
        by: ['productId'],
        where: { ...buildWhere({ ...filters, inStock: true }), productId: { in: productIds } },
        _min: { price: true },
        _max: { price: true },
        _count: { _all: true }
      });
      for (const group of groups) {
        if (group._count._all > 1 && group._min.price != null) {
          minima.set(group.productId, Number(group._min.price));
          if (group._max?.price != null) maxima.set(group.productId, Number(group._max.price));
        }
      }
    }

    return rows.map((row) => ({
      bestPrice: row.stock > 0 && minima.get(row.product.id) === Number(row.price),
      ...(row.stock > 0 && maxima.has(row.product.id) && minima.get(row.product.id) === Number(row.price)
        ? { savings: Math.max(0, Math.round(maxima.get(row.product.id)! * 100) - Math.round(Number(row.price) * 100)) / 100 }
        : {}),
      productId: row.product.id,
      productName: row.product.name,
      productEan: row.product.ean,
      requiresPrescription: row.product.requiresPrescription,
      pharmacyId: row.pharmacy.id,
      pharmacyName: row.pharmacy.name,
      cp: row.pharmacy.cp,
      stock: row.stock,
      updatedAt: row.updatedAt.toISOString(),
      price: Number(row.price),
      lat: row.pharmacy.lat,
      lng: row.pharmacy.lng
    }));
  }
};
