import type { Request, Response } from 'express';
import { db } from '../../services/store.js';
import { dayKey } from '../../services/dayKey.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';

export const notificationController = {
  /** Stored alerts for today. Reading or dismissing only stamps this row;
   *  it never changes a recommendation status. */
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    const farmId = req.query.farmId?.toString() || undefined;
    const notifications = await db.notifications.listToday(userId, farmId, dayKey(new Date()));
    res.json({ notifications });
  },

  async markRead(req: Request, res: Response) {
    const userId = requireUserId(req);
    const id = String(req.params.id);
    // The client sends the row id when it has one, and the alert id otherwise.
    const row = (await db.notifications.mark(id, userId, { readAt: new Date() }))
      ?? (await db.notifications.markByAlertId(id, userId, { readAt: new Date() }));
    if (!row) throw new ExpressError(404, 'Notification not found or access denied', 'NOT_FOUND');
    res.json(row);
  },

  async dismiss(req: Request, res: Response) {
    const userId = requireUserId(req);
    const id = String(req.params.id);
    const row = (await db.notifications.mark(id, userId, { dismissedAt: new Date() }))
      ?? (await db.notifications.markByAlertId(id, userId, { dismissedAt: new Date() }));
    if (!row) throw new ExpressError(404, 'Notification not found or access denied', 'NOT_FOUND');
    res.json(row);
  },
};
