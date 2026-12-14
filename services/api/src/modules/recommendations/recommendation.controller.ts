import type { Request, Response } from 'express';
import { feedbackSchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';

export const recommendationController = {
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    res.json({ recommendations: await db.recommendations.list(req.query.farmId?.toString() || undefined, userId) });
  },

  async getById(req: Request, res: Response) {
    const userId = requireUserId(req);
    const rec = await db.recommendations.get(String(req.params.id), userId);
    if (!rec) throw new ExpressError(404, 'Recommendation not found or access denied', 'NOT_FOUND');
    res.json(rec);
  },

  /** Farmer feedback is the only writer of recommendation status. Ignoring
   *  or dismissing a notification never marks a recommendation. */
  async feedback(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = feedbackSchema.parse(req.body);
    const rec = await db.recommendations.setFeedback(String(req.params.id), userId, data.status, data.note);
    if (!rec) throw new ExpressError(404, 'Recommendation not found or access denied', 'NOT_FOUND');
    res.json(rec);
  },
};
