import type { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { verifyToken as verifyClerkJwt } from '@clerk/backend';

const TOKEN_TTL_SECONDS = Number(process.env.AUTH_TOKEN_TTL_SECONDS || 604800);

export type AuthPrincipal = { userId: string; exp: number; provider?: 'jwt' | 'clerk' };

declare global {
  namespace Express {
    interface Request {
      auth?: AuthPrincipal;
    }
  }
}

function secret(): string {
  const configured = process.env.JWT_SECRET?.trim() || process.env.AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production.');
  return 'harvesta_dev_secret_2026';
}

export function createAuthToken(userId: string, ttlSeconds = TOKEN_TTL_SECONDS): string {
  return jwt.sign({ userId }, secret(), { expiresIn: ttlSeconds });
}

export function verifyAuthToken(token: string): AuthPrincipal | null {
  try {
    const payload = jwt.verify(token, secret()) as { userId?: string; exp?: number };
    return payload.userId && payload.exp ? { userId: payload.userId, exp: payload.exp } : null;
  } catch {
    return null;
  }
}

/** Clerk stays supported so existing Google/Clerk sessions keep working. */
async function verifyClerkToken(token: string): Promise<AuthPrincipal | null> {
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();
  const jwtKey = process.env.CLERK_JWT_KEY?.trim();
  if ((!secretKey && !jwtKey) || token.split('.').length !== 3) return null;
  try {
    const payload = await verifyClerkJwt(token, {
      ...(secretKey ? { secretKey } : {}),
      ...(jwtKey ? { jwtKey } : {}),
    });
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    return {
      userId: payload.sub,
      exp: typeof payload.exp === 'number' ? payload.exp : Math.floor(Date.now() / 1000) + 300,
      provider: 'clerk',
    };
  } catch {
    return null;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.farm_ai_session || req.header('authorization')?.replace(/^Bearer\s+/i, '').trim();
  if (token) {
    const local = verifyAuthToken(token);
    req.auth = local ? { ...local, provider: 'jwt' } : (await verifyClerkToken(token)) ?? undefined;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.auth) return next();
  return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please sign in.' } });
}

export function requireAuthInProduction(req: Request, res: Response, next: NextFunction) {
  // Data routes are private in every mode. The old opt-in let an unauthenticated
  // caller read or write any farmer's records by sending ownerId themselves.
  return requireAuth(req, res, next);
}

export function timingSafeSecretMatch(provided?: string, expected?: string): boolean {
  if (!provided || !expected || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

export function requireAdminSecret(req: Request, res: Response, next: NextFunction) {
  const configured = process.env.ADMIN_SECRET?.trim();
  if (configured && req.header('x-admin-secret')?.trim() === configured) return next();
  return res.status(403).json({ error: 'Forbidden: admin secret required.', code: 'FORBIDDEN' });
}
