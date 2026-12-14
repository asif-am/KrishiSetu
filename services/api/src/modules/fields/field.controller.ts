import type { Request, Response } from 'express';
import { createFieldSchema, updateFieldSchema } from '../../validation/index.js';
import { db } from '../../services/store.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { polygonCentroid, polygonStats, type LatLon } from '../../services/geoValidate.js';
import {
  asRing,
  assertBoundaryOk,
  assertParcelEmpty,
  assertParcelFits,
  isDefaultParcel,
  makeRoomForParcel,
} from './field.service.js';

export const fieldController = {
  async list(req: Request, res: Response) {
    const farmId = req.query.farmId?.toString();
    res.json({ fields: await db.fields.list(farmId, req.auth?.userId) });
  },

  async create(req: Request, res: Response) {
    const data = createFieldSchema.parse(req.body);
    if (req.auth?.userId && !(await db.farms.get(data.farmId, req.auth.userId))) {
      throw new ExpressError(404, 'Farm not found or access denied', 'NOT_FOUND');
    }

    let areaAcres = data.areaAcres ?? 1;
    let polygon = data.polygon;
    let perimeterMeters = data.perimeterMeters;
    let latitude = data.latitude;
    let longitude = data.longitude;

    if (polygon) {
      const checked = await assertBoundaryOk({
        farmId: data.farmId,
        polygon: polygon as LatLon[],
        ownerId: req.auth?.userId,
      });
      polygon = checked.ring as typeof polygon;
      // The map is the truth for a drawn parcel. The typed area is dropped.
      areaAcres = checked.stats.areaAcres;
      perimeterMeters = checked.stats.perimeterMeters;
      if (latitude === undefined || longitude === undefined) {
        [latitude, longitude] = polygonCentroid(checked.ring);
      }
    }

    const pendingRemoval = await makeRoomForParcel({ farmId: data.farmId, areaAcres, ownerId: req.auth?.userId });
    const field = await db.fields.create({ ...data, polygon, areaAcres, perimeterMeters, latitude, longitude });
    if (pendingRemoval) {
      // makeRoomForParcel allowed removal only when the Main Parcel holds
      // no crops and no soil tests. Safe to remove it now.
      await db.fields.remove(pendingRemoval.emptyParcelId, req.auth?.userId);
    }
    res.status(201).json(field);
  },

  async update(req: Request, res: Response) {
    const data = updateFieldSchema.parse(req.body);
    if (Object.keys(data).length === 0) throw new ExpressError(400, 'No fields to update', 'BAD_REQUEST');

    const existing = await db.fields.get(String(req.params.id), req.auth?.userId);
    if (!existing) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    const farmId = String(existing.farmId);

    const patch: Record<string, any> = { ...data };

    if (data.polygon) {
      const checked = await assertBoundaryOk({
        farmId,
        polygon: data.polygon as LatLon[],
        ownerId: req.auth?.userId,
        excludeFieldId: String(req.params.id),
      });
      patch.polygon = checked.ring;
      patch.areaAcres = checked.stats.areaAcres;
      patch.perimeterMeters = checked.stats.perimeterMeters;
      const [lat, lon] = polygonCentroid(checked.ring);
      if (data.latitude === undefined) patch.latitude = lat;
      if (data.longitude === undefined) patch.longitude = lon;
      await assertParcelFits({ farmId, areaAcres: patch.areaAcres, ownerId: req.auth?.userId, excludeFieldId: String(req.params.id) });
    } else if (data.areaAcres !== undefined) {
      const stored = asRing(existing.polygon);
      if (stored && !isDefaultParcel(existing)) {
        // A drawn parcel keeps its mapped area. A typed number cannot shrink
        // or grow land that is already on the map.
        patch.areaAcres = polygonStats(stored).areaAcres;
      } else {
        await assertParcelFits({
          farmId,
          areaAcres: data.areaAcres,
          ownerId: req.auth?.userId,
          excludeFieldId: String(req.params.id),
        });
      }
    }

    const field = await db.fields.update(String(req.params.id), patch, req.auth?.userId);
    if (!field) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    res.json(field);
  },

  async remove(req: Request, res: Response) {
    const fieldId = String(req.params.id);
    const existing = await db.fields.get(fieldId, req.auth?.userId);
    if (!existing) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    await assertParcelEmpty(fieldId, String(existing.name || 'parcel'));
    const removed = await db.fields.remove(fieldId, req.auth?.userId);
    if (!removed) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },

  async geojson(req: Request, res: Response) {
    const fields = await db.fields.list(req.query.farmId?.toString(), req.auth?.userId);
    res.json({
      type: 'FeatureCollection',
      features: fields.map((field: Record<string, any>) => ({
        type: 'Feature',
        geometry:
          Array.isArray(field.polygon) && field.polygon.length >= 3
            ? { type: 'Polygon', coordinates: [field.polygon.map(([lat, lon]: [number, number]) => [lon, lat])] }
            : { type: 'Point', coordinates: [field.longitude || 0, field.latitude || 0] },
        properties: {
          id: field.id,
          farmId: field.farmId,
          name: field.name,
          areaAcres: field.areaAcres,
          soilType: field.soilType,
          irrigationType: field.irrigationType,
          perimeterMeters: field.perimeterMeters,
        },
      })),
    });
  },
};
