import type { Request, Response } from 'express';
import { createActivitySchema, updateActivitySchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';
import { resolveFarmId } from './activity.service.js';

export const activityController = {
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    const activities = await db.activities.list(
      req.query.farmId?.toString() || undefined,
      req.query.fieldId?.toString() || undefined,
      userId,
    );
    res.json({ activities });
  },

  async getById(req: Request, res: Response) {
    const userId = requireUserId(req);
    const activity = await db.activities.get(String(req.params.id), userId);
    if (!activity) throw new ExpressError(404, 'Activity not found or access denied', 'NOT_FOUND');
    res.json(activity);
  },

  async create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = createActivitySchema.parse(req.body);
    const farmId = await resolveFarmId(data, userId);
    const activity = await db.activities.create({ ...data, farmId }, userId);
    res.status(201).json(activity);
  },

  async update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = updateActivitySchema.parse(req.body);
    if (Object.keys(data).length === 0) throw new ExpressError(400, 'No fields to update', 'BAD_REQUEST');
    const activity = await db.activities.update(String(req.params.id), data, userId);
    if (!activity) throw new ExpressError(404, 'Activity not found or access denied', 'NOT_FOUND');
    res.json(activity);
  },

  async remove(req: Request, res: Response) {
    const userId = requireUserId(req);
    const removed = await db.activities.remove(String(req.params.id), userId);
    if (!removed) throw new ExpressError(404, 'Activity not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },
};
