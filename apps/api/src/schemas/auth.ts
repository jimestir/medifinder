import { z } from 'zod';

export const registerSchema = z
  .object({
    email: z.email(),
    password: z.string().min(8),
    name: z.string().min(1).max(120),
    phone: z.string().min(6).max(30).optional(),
    // PHARMACY is accepted by the schema only to answer with a clear 403:
    // pharmacies sign up through POST /api/auth/register-pharmacy, which
    // creates the pharmacy as PENDING until an administrator approves it.
    role: z.enum(['CLIENT', 'PHARMACY']).default('CLIENT'),
    pharmacyId: z.uuid().optional()
  })
  .superRefine((data, ctx) => {
    if (data.role === 'CLIENT' && data.pharmacyId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'pharmacyId is not allowed when role is CLIENT',
        path: ['pharmacyId']
      });
    }
  });

// Self-service pharmacy sign-up: the pharmacy chooses its own password, so
// nobody else (not even the administrator) ever knows it.
export const pharmacyRegisterSchema = z.object({
  user: z.object({
    email: z.email(),
    password: z.string().min(8),
    name: z.string().min(1).max(120),
    phone: z.string().min(6).max(30).optional()
  }),
  pharmacy: z.object({
    name: z.string().min(1).max(120),
    address: z.string().min(1).max(200),
    cp: z.string().min(1).max(10),
    phone: z.string().min(6).max(30).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional()
  })
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1)
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type PharmacyRegisterInput = z.infer<typeof pharmacyRegisterSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
