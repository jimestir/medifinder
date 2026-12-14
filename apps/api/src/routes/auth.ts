import { Router } from 'express';
import { PharmacyStatus, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { signAccessToken } from '../lib/jwt.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  loginSchema,
  pharmacyRegisterSchema,
  registerSchema,
  type LoginInput,
  type PharmacyRegisterInput,
  type RegisterInput
} from '../schemas/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/rateLimit.js';

export const authRouter = Router();

// A pharmacy account can only be used once an administrator has approved its
// pharmacy. Returns the 403 message to send, or null when access is allowed.
function pharmacyAccessError(user: {
  role: UserRole;
  pharmacy: { status: PharmacyStatus } | null;
}): string | null {
  if (user.role !== 'PHARMACY') return null;
  if (user.pharmacy?.status === 'APPROVED') return null;
  return user.pharmacy?.status === 'REJECTED'
    ? 'Pharmacy registration was rejected'
    : 'Pharmacy pending approval';
}

function toPublicUser(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  pharmacyId: string | null;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    pharmacyId: user.pharmacyId
  };
}

authRouter.post('/register',registerLimiter, validateBody(registerSchema), async (req, res) => {
  const body = req.body as RegisterInput;

  try {
    // Anyone could otherwise claim an existing pharmacy and manage its
    // inventory and reservations. Pharmacies sign up through
    // /register-pharmacy and wait for an administrator's approval instead.
    if (body.role !== 'CLIENT') {
      res.status(403).json({
        error: 'Pharmacies must sign up through /api/auth/register-pharmacy'
      });
      return;
    }

    const passwordHash = await hashPassword(body.password);

    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase().trim(),
        passwordHash,
        name: body.name,
        phone: body.phone,
        role: 'CLIENT',
        pharmacyId: null
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        pharmacyId: true
      }
    });

    const token = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      pharmacyId: user.pharmacyId
    });

    res.status(201).json({
      token,
      user: toPublicUser(user)
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    console.error('register error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Public sign-up for pharmacies. The pharmacy and its account are created
// together (one atomic nested write) with status PENDING. No token is
// returned: the account cannot be used until an administrator approves it.
authRouter.post(
  '/register-pharmacy',
  registerLimiter,
  validateBody(pharmacyRegisterSchema),
  async (req, res) => {
    const body = req.body as PharmacyRegisterInput;

    try {
      const user = await prisma.user.create({
        data: {
          email: body.user.email.toLowerCase().trim(),
          passwordHash: await hashPassword(body.user.password),
          name: body.user.name,
          phone: body.user.phone,
          role: 'PHARMACY',
          pharmacy: {
            create: {
              name: body.pharmacy.name,
              address: body.pharmacy.address,
              cp: body.pharmacy.cp,
              phone: body.pharmacy.phone,
              lat: body.pharmacy.lat,
              lng: body.pharmacy.lng,
              status: 'PENDING'
            }
          }
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          pharmacyId: true,
          pharmacy: { select: { status: true } }
        }
      });

      res.status(201).json({
        user: toPublicUser(user),
        pharmacyStatus: user.pharmacy?.status ?? 'PENDING'
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }
      console.error('registerPharmacy error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

authRouter.post('/login',loginLimiter, validateBody(loginSchema), async (req, res) => {
  const body = req.body as LoginInput;

  try {
    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase().trim() },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        pharmacyId: true,
        passwordHash: true,
        pharmacy: { select: { status: true } }
      }
    });

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const accessError = pharmacyAccessError(user);
    if (accessError) {
      res.status(403).json({ error: accessError });
      return;
    }

    const token = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      pharmacyId: user.pharmacyId
    });

    res.json({
      token,
      user: toPublicUser(user)
    });
  } catch (error) {
    console.error('login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        pharmacyId: true,
        pharmacy: { select: { status: true } }
      }
    });

    // The token is valid but the user no longer exists (deleted account).
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    // The pharmacy may have been rejected after the token was issued.
    const accessError = pharmacyAccessError(user);
    if (accessError) {
      res.status(403).json({ error: accessError });
      return;
    }

    res.json({ user: toPublicUser(user) });
  } catch (error) {
    console.error('me error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});
