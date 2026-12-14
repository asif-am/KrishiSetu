import type { Request, Response, NextFunction } from 'express';
import { verifyAuthToken } from '../../middleware/auth.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { ADMIN_PRINCIPAL } from './marketplace.service.js';

/** Accepts the admin token from the header. Farmers' tokens never pass. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '').trim();
  const principal = token ? verifyAuthToken(token) : null;
  if (!principal || principal.userId !== ADMIN_PRINCIPAL) {
    return next(new ExpressError(401, 'Admin sign-in required.', 'ADMIN_UNAUTHORIZED'));
  }
  if (principal.exp * 1000 < Date.now()) {
    return next(new ExpressError(401, 'Admin session ended. Sign in again.', 'ADMIN_UNAUTHORIZED'));
  }
  return next();
}
