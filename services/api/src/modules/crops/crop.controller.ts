import type { Request, Response } from 'express';
import { createCropSchema, updateCropSchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';
import { assertAreaFits, assertNameFree } from './crop.service.js';

export const cropController = {
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    const crops = await db.crops.list(req.query.fieldId?.toString(), req.query.farmId?.toString(), userId);
    res.json({ crops });
  },

  async getById(req: Request, res: Response) {
    const userId = requireUserId(req);
    const crop = await db.crops.get(String(req.params.id), userId);
    if (!crop) throw new ExpressError(404, 'Crop not found or access denied', 'NOT_FOUND');
    res.json(crop);
  },

  async create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = createCropSchema.parse(req.body);
    const field = await db.fields.get(data.fieldId, userId);
    if (!field) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    await assertNameFree(userId, data.fieldId, data.name);
    await assertAreaFits(userId, field, data.areaAcres);

    const crop = await db.crops.create({ ...data, farmId: String(field.farmId), fieldId: data.fieldId });
    res.status(201).json(crop);
  },

  async update(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = updateCropSchema.parse(req.body);
    const patch: Record<string, unknown> = { ...data };

    const current = await db.crops.get(String(req.params.id), userId);
    if (!current) throw new ExpressError(404, 'Crop not found or access denied', 'NOT_FOUND');

    const targetFieldId = data.fieldId || String(current.fieldId || '');
    if (data.fieldId) {
      const field = await db.fields.get(data.fieldId, userId);
      if (!field) throw new ExpressError(404, 'Field not found', 'NOT_FOUND');
      patch.farmId = field.farmId;
    }

    // A move to another parcel must pass the checks of that parcel, even when
    // the farmer does not touch the area.
    if (data.fieldId || data.areaAcres !== undefined || data.name !== undefined) {
      const field = targetFieldId ? await db.fields.get(targetFieldId, userId) : null;
      if (field) {
        await assertNameFree(userId, targetFieldId, data.name ?? String(current.name || ''), String(req.params.id));
        const area = data.areaAcres !== undefined ? data.areaAcres : Number(current.areaAcres) || undefined;
        await assertAreaFits(userId, field, area, String(req.params.id));
      }
    }
    if (Object.keys(patch).length === 0) throw new ExpressError(400, 'No fields to update', 'BAD_REQUEST');

    const crop = await db.crops.update(String(req.params.id), patch, userId);
    if (!crop) throw new ExpressError(404, 'Crop not found or access denied', 'NOT_FOUND');
    res.json(crop);
  },

  async remove(req: Request, res: Response) {
    const userId = requireUserId(req);
    const removed = await db.crops.remove(String(req.params.id), userId);
    if (!removed) throw new ExpressError(404, 'Crop not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },
};
