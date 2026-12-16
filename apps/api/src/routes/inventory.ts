import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { eventHub } from '../events/hub.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  inventoryUpsertSchema,
  type InventoryUpsertInput
} from '../schemas/inventory.js';

export const inventoryRouter = Router();

const inventorySelect = {
  id: true,
  pharmacyId: true,
  productId: true,
  stock: true,
  price: true,
  version: true,
  updatedAt: true
} as const;

const uuidSchema = z.uuid();

function toInventoryItem(row: {
  id: string;
  pharmacyId: string;
  productId: string;
  stock: number;
  price: Prisma.Decimal;
  version: number;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    pharmacyId: row.pharmacyId,
    productId: row.productId,
    stock: row.stock,
    price: Number(row.price),
    version: row.version,
    updatedAt: row.updatedAt.toISOString()
  };
}

// Endpoint GET(/) -> listado de inventario
inventoryRouter.get(
  '/',
  requireAuth,
  requireRole('PHARMACY', 'ADMIN'),
  async (req, res) => {
    const user = req.user!;

    try {
      if (user.role === 'PHARMACY' && !user.pharmacyId) {
        res
          .status(403)
          .json({ error: 'Pharmacy account is not linked to a pharmacy' });
        return;
      }

      const adminPharmacyId =
        user.role === 'ADMIN' && typeof req.query.pharmacyId === 'string'
          ? req.query.pharmacyId.trim()
          : undefined;

      if (adminPharmacyId && !uuidSchema.safeParse(adminPharmacyId).success) {
        res.status(400).json({ error: 'pharmacyId must be a valid UUID' });
        return;
      }

      const pharmacyId =
        user.role === 'ADMIN' ? adminPharmacyId : user.pharmacyId ?? undefined;

      if (!pharmacyId) {
        res.status(400).json({ error: 'pharmacyId is required for admin' });
        return;
      }

      const rows = await prisma.inventory.findMany({
        where: { pharmacyId },
        select: inventorySelect,
        orderBy: { updatedAt: 'desc' }
      });

      res.json(rows.map(toInventoryItem));
    } catch (error) {
      console.error('listInventory error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// Endpoint PUT(/) -> Actualiza o crea Stock/Precio
inventoryRouter.put(
  '/',
  requireAuth,
  requireRole('PHARMACY'),
  validateBody(inventoryUpsertSchema),
  async (req, res) => {
    const user = req.user!;
    const body = req.body as InventoryUpsertInput;

    try {
      if (!user.pharmacyId) {
        res
          .status(403)
          .json({ error: 'Pharmacy account is not linked to a pharmacy' });
        return;
      }

      const product = await prisma.product.findUnique({
        where: { id: body.productId },
        select: { id: true }
      });

      if (!product) {
        res.status(400).json({ error: 'Product not found' });
        return;
      }

      const key = { pharmacyId: user.pharmacyId, productId: body.productId };
      const values = { stock: body.stock, price: body.price };
      // La versión se compara en la propia escritura para evitar carreras con reservas.
      const row = body.version === undefined
        ? await prisma.inventory.create({
            data: { ...key, ...values },
            select: inventorySelect
          })
        : await prisma.inventory.update({
            where: { pharmacyId_productId: key, version: body.version },
            data: { ...values, version: { increment: 1 } },
            select: inventorySelect
          });

      const updated = toInventoryItem(row);
      eventHub.publish({
        type: 'inventory.updated',
        pharmacyId: updated.pharmacyId,
        timestamp: new Date().toISOString(),
        data: {
          productId: updated.productId,
          stock: updated.stock,
          price: updated.price
        }
      });

      res.json(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2002' || error.code === 'P2025')) {
        res.status(409).json({
          error: 'El inventario ha cambiado. Revisa las existencias y el precio antes de guardar.'
        });
        return;
      }
      console.error('saveInventory error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);
