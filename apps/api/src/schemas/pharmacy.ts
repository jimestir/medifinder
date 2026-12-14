import { z } from 'zod';

export const pharmacyStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED']);

export const pharmacyUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  cp: z.string().min(1).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  phone: z.string().optional(),
  description: z.string().max(500).optional(),
  imageUrl: z.url().optional(),
  status: pharmacyStatusSchema.optional()
});

export type PharmacyUpdateInput = z.infer<typeof pharmacyUpdateSchema>;
