import type { Request, Response } from 'express';
import { db } from '../services/store.js';
import { ExpressError } from '../utils/ExpressError.js';
import { requireUserId } from '../utils/requireUserId.js';
import { vapidPublicKey } from '../services/pushService.js';


export const pushController = {
  /** Public VAPID key for the browser subscription. */
  vapidKey(_req: Request, res: Response) {
    res.json({ publicKey: vapidPublicKey() });
  },

  /** Save a browser push subscription. */
  async subscribeWeb(req: Request, res: Response) {
    const userId = requireUserId(req);
    const body = (req.body || {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    const endpoint = (body.endpoint || '').trim();
    const p256dh = body.keys?.p256dh || '';
    const auth = body.keys?.auth || '';
    if (!endpoint || !p256dh || !auth) throw new ExpressError(400, 'Invalid subscription', 'BAD_REQUEST');
    const row = await db.pushTokens.upsertWeb(userId, { endpoint, p256dh, auth });
    res.json({ ok: true, id: row?.id });
  },

  /** Save an Android FCM token. */
  async subscribeAndroid(req: Request, res: Response) {
    const userId = requireUserId(req);
    const body = (req.body || {}) as { token?: string };
    const token = (body.token || '').trim();
    if (!token) throw new ExpressError(400, 'Missing token', 'BAD_REQUEST');
    const row = await db.pushTokens.upsertAndroid(userId, token);
    res.json({ ok: true, id: row?.id });
  },

  /** Remove a subscription by row id. */
  async unsubscribe(req: Request, res: Response) {
    const userId = requireUserId(req);
    const id = String(req.params.id);
    const ok = await db.pushTokens.remove(id, userId);
    if (!ok) throw new ExpressError(404, 'Subscription not found', 'NOT_FOUND');
    res.json({ ok: true });
  },
};

