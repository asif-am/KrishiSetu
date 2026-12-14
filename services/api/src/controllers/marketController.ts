import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  fetchMandiRates,
  getMarketLocations,
  getMarketVariationFactors,
  getMarketSummary,
  getMarketFeedStatus,
  ingestAgmarknetWebhook,
  enrichWithMspAndAnomaly,
  GOI_MSP_BENCHMARKS,
  type MandiRate,
} from '../services/marketService.js';
import { ExpressError } from '../utils/ExpressError.js';
import { timingSafeSecretMatch } from '../middleware/auth.js';
import { db } from '../services/store.js';

function priceAlertActor(req: Request): string {
  if (!req.auth?.userId) {
    throw new ExpressError(401, 'Authentication required', 'UNAUTHORIZED');
  }
  return req.auth.userId;
}

const priceAlertSchema = z.object({
  commodity: z.string().trim().min(1).max(80),
  mandi: z.string().trim().max(120).optional().default(''),
  district: z.string().trim().max(80).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  direction: z.enum(['above', 'below']).optional().default('above'),
  targetPricePerQtl: z.number().finite().positive().max(1000000),
  language: z.enum(['en', 'hi']).optional().default('hi'),
});

const priceAlertStatusSchema = z.object({ status: z.literal('off') });

const webhookRateSchema = z.object({
  commodity: z.string().min(1),
  modalPricePerQtl: z.number().finite().nonnegative(),
  mandi: z.string().min(1),
  state: z.string().min(1),
}).passthrough();

export const marketController = {
  locations(_req: Request, res: Response) {
    res.json({ ok: true, locations: getMarketLocations() });
  },

  variationFactors(_req: Request, res: Response) {
    res.json({ ok: true, factors: getMarketVariationFactors() });
  },

  msp(_req: Request, res: Response) {
    res.json({ ok: true, benchmarks: GOI_MSP_BENCHMARKS });
  },

  async summary(_req: Request, res: Response) {
    const live = await fetchMandiRates({});
    res.json({ ok: true, feed: getMarketFeedStatus(), summary: getMarketSummary(live) });
  },

  webhook(req: Request, res: Response) {
    const webhookSecret = process.env.MARKET_WEBHOOK_SECRET?.trim();
    const isProd = process.env.NODE_ENV === 'production';
    if (webhookSecret || isProd) {
      const provided = req.header('x-webhook-secret')?.trim();
      if (!timingSafeSecretMatch(provided, webhookSecret)) {
        throw new ExpressError(401, 'Invalid or missing webhook secret', 'UNAUTHORIZED');
      }
    }

    const body = req.body;
    const rawRates = Array.isArray(body) ? body : Array.isArray(body?.rates) ? body.rates : [body];
    const parsed = z.array(webhookRateSchema).min(1).safeParse(rawRates);
    if (!parsed.success) {
      throw new ExpressError(400, 'Invalid webhook payload', 'VALIDATION_ERROR', parsed.error.issues);
    }

    const result = ingestAgmarknetWebhook(parsed.data as Partial<MandiRate>[]);
    res.json({
      ok: true,
      ...result,
      ingestedCount: (result as any).ingestedCount ?? (result as any).upsertedCount,
    });
  },

  async list(req: Request, res: Response) {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;

    const rawRates = await fetchMandiRates({ state, district, category, query });
    const rates = rawRates.map(enrichWithMspAndAnomaly);

    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      location: { state: state || 'All India', district: district || 'Central APMC' },
      feed: getMarketFeedStatus(),
      count: rates.length,
      rates,
    });
  },

  async listPriceAlerts(req: Request, res: Response) {
    const ownerId = priceAlertActor(req);
    const alerts = await db.priceAlerts.list(ownerId);
    res.json({ ok: true, alerts });
  },

  async createPriceAlert(req: Request, res: Response) {
    const ownerId = priceAlertActor(req);
    const data = priceAlertSchema.parse(req.body);
    const me = await db.users.findById(ownerId).catch(() => null);
    const alert = await db.priceAlerts.create(
      {
        commodity: data.commodity,
        mandi: data.mandi || '',
        district: data.district || me?.district || '',
        state: data.state || me?.state || '',
        direction: data.direction,
        targetPricePerQtl: data.targetPricePerQtl,
        language: data.language,
        status: 'open',
      },
      ownerId,
    );
    res.status(201).json({ ok: true, alert });
  },

  async setPriceAlertStatus(req: Request, res: Response) {
    const ownerId = priceAlertActor(req);
    // Only 'off' is settable from the client. A closed (triggered/off) alert
    // must never silently reopen and fire again.
    const { status } = priceAlertStatusSchema.parse(req.body ?? {});
    const alert = await db.priceAlerts.setStatus(String(req.params.id), ownerId, status);
    if (!alert) throw new ExpressError(404, 'Price alert not found', 'NOT_FOUND');
    res.json({ ok: true, alert });
  },
};
