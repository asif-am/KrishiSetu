import type { Request, Response } from 'express';
import { createReminderSchema, reminderStatusSchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';
import { farmIdForReminder } from './reminder.service.js';

export const reminderController = {
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    const farmId = typeof req.query.farmId === 'string' ? req.query.farmId : undefined;
    res.json({ reminders: await db.reminders.list(userId, farmId) });
  },

  async create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = createReminderSchema.parse(req.body);
    const farmId = await farmIdForReminder(data, userId);
    const reminder = await db.reminders.create(
      { ...data, farmId, source: data.source || 'manual' },
      userId,
    );
    res.status(201).json(reminder);
  },

  async update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const { status } = reminderStatusSchema.parse(req.body);
    const reminder = await db.reminders.setStatus(String(req.params.id), userId, status);
    if (!reminder) throw new ExpressError(404, 'Reminder not found or access denied', 'NOT_FOUND');
    res.json(reminder);
  },

  async remove(req: Request, res: Response) {
    const userId = requireUserId(req);
    const removed = await db.reminders.remove(String(req.params.id), userId);
    if (!removed) throw new ExpressError(404, 'Reminder not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },
};
