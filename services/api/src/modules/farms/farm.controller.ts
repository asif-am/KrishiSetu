import type { Request, Response } from 'express';
import { createFarmSchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { normaliseBoundary } from './farm.service.js';

function owner(req: Request): string {
  // Owner comes only from the signed-in token. A client-supplied ownerId
  // (query or body) must never select whose farms are read or written.
  if (req.auth?.userId) return req.auth.userId;
  throw new ExpressError(401, 'Authentication required for data access', 'UNAUTHORIZED');
}

export const farmController = {
  async list(req: Request, res: Response) {
    res.json({ farms: await db.farms.list(owner(req)) });
  },

  async getById(req: Request, res: Response) {
    const userId = owner(req);
    const farm = await db.farms.get(String(req.params.id), userId);
    if (!farm) throw new ExpressError(404, 'Farm not found', 'NOT_FOUND');
    res.json(farm);
  },

  async create(req: Request, res: Response) {
    const data = createFarmSchema.parse(req.body);
    const userId = owner(req);
    const { ownerId: _ignoredOwnerId, primaryCrop: _ignoredCrop, cropVariety: _ignoredVariety, ...farmData } = data;
    if (farmData.boundary !== undefined) {
      const checked = normaliseBoundary(farmData.boundary as [number, number][]);
      farmData.boundary = checked.boundary as typeof farmData.boundary;
      farmData.perimeterMeters = checked.perimeterMeters;
      // No declared size typed: the mapped boundary is the size. This stops
      // the first parcel getting a made-up 1 acre when the farmer only
      // drew the boundary. A typed size is never replaced.
      if (farmData.totalAreaAcres === undefined && checked.areaAcres > 0) {
        farmData.totalAreaAcres = checked.areaAcres;
      }
    }
    const result = await db.farms.createWithDefaults({ ...farmData, ownerId: userId });
    res.status(201).json({
      ...result.farm,
      farm: result.farm,
      defaultField: result.defaultField,
    });
  },

  async update(req: Request, res: Response) {
    const userId = owner(req);
    const data = createFarmSchema.partial().parse(req.body);
    const { ownerId: _ignoredOwnerId, primaryCrop: _ignoredCrop, cropVariety: _ignoredVariety, ...patch } = data;
    const clean: Record<string, unknown> = { ...patch };
    delete clean.perimeterMeters;
    if (patch.boundary !== undefined) {
      const checked = normaliseBoundary(patch.boundary as [number, number][]);
      clean.boundary = checked.boundary;
      clean.perimeterMeters = checked.perimeterMeters;
    }
    const farm = await db.farms.update(String(req.params.id), clean, userId);
    if (!farm) throw new ExpressError(404, 'Farm not found or access denied', 'NOT_FOUND');
    res.json(farm);
  },

  async remove(req: Request, res: Response) {
    const removed = await db.farms.remove(String(req.params.id), owner(req));
    if (!removed) throw new ExpressError(404, 'Farm not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },
};
