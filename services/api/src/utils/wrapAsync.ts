import type { Request, Response, NextFunction, RequestHandler } from 'express';

/** Wraps async Express route/controller handlers and forwards rejections to central error middleware. */
export function wrapAsync(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
