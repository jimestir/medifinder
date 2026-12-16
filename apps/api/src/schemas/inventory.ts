import { z } from 'zod';

export const inventoryUpsertSchema = z.object({
  productId: z.uuid(),
  stock: z.number().int().min(0).max(2147483647),
  price: z.number().min(0).max(99999999.99).multipleOf(0.01),
  version: z.number().int().positive().max(2147483647).optional()
});

export type InventoryUpsertInput = z.infer<typeof inventoryUpsertSchema>;
