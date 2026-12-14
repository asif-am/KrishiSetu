import type { Request } from 'express';
import { ExpressError } from './ExpressError.js';

/**
 * Owner id from the signed-in token. Every controller that reads or writes
 * farmer data calls this. It was copied into six controllers before.
 */
export function requireUserId(req: Request): string {
  if (!req.auth?.userId) throw new ExpressError(401, 'Authentication required', 'UNAUTHORIZED');
  return req.auth.userId;
}
