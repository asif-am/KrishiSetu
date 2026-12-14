import type { Request, Response } from 'express';
import { db } from '../../services/store.js';
import { ICAR_CROP_RDF } from '../../services/soilHealth.js';
import { analyzeSoil, soilTestSchema } from '../../validation/index.js';
import { ExpressError } from '../../utils/ExpressError.js';
import { requireUserId } from '../../utils/requireUserId.js';
import { soilAnalysisSchema, soilOcrSchema } from './soil.schema.js';
import { prescriptionFor, readSoilCard, withAnalysis } from './soil.service.js';

export const soilController = {
  async list(req: Request, res: Response) {
    const userId = requireUserId(req);
    const tests = await db.soil.list(req.query.fieldId?.toString(), req.query.farmId?.toString(), userId);
    res.json({ tests: tests.map((test) => withAnalysis(test)) });
  },

  async latestByField(req: Request, res: Response) {
    const userId = requireUserId(req);
    const tests = await db.soil.list(String(req.params.fieldId), undefined, userId);
    if (!tests.length) throw new ExpressError(404, 'No soil test found for this field', 'NOT_FOUND');
    res.json(withAnalysis(tests[0]));
  },

  analyze(req: Request, res: Response) {
    const data = soilAnalysisSchema.parse(req.body);
    res.json({ input: data, analysis: analyzeSoil(data) });
  },

  fertilizerCrops(_req: Request, res: Response) {
    res.json({ ok: true, crops: Object.entries(ICAR_CROP_RDF).map(([key, value]) => ({ key, ...value })) });
  },

  async fertilizerPrescription(req: Request, res: Response) {
    const userId = requireUserId(req);
    const prescription = await prescriptionFor(req.body || {}, userId);
    if ('error' in prescription) {
      res.status(400).json({ ok: false, ...prescription });
      return;
    }
    res.json({ ok: true, prescription });
  },

  async analyzeById(req: Request, res: Response) {
    const userId = requireUserId(req);
    const soil = await db.soil.get(String(req.params.id), userId);
    if (!soil) throw new ExpressError(404, 'Soil test not found', 'NOT_FOUND');
    const analysis = analyzeSoil({
      ph: soil.ph, n: soil.n, p: soil.p, k: soil.k,
      organicCarbon: soil.organicCarbon, ec: soil.ec, moisture: soil.moisture,
    });
    res.json({ soilTest: soil, analysis });
  },

  async getById(req: Request, res: Response) {
    const userId = requireUserId(req);
    const soil = await db.soil.get(String(req.params.id), userId);
    if (!soil) throw new ExpressError(404, 'Soil test not found', 'NOT_FOUND');
    res.json(withAnalysis(soil));
  },

  async create(req: Request, res: Response) {
    const userId = requireUserId(req);
    const data = soilTestSchema.parse(req.body);
    const field = await db.fields.get(data.fieldId, userId);
    if (!field) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');

    const test = await db.soil.create({ ...data, farmId: field.farmId });
    res.status(201).json(withAnalysis(test));
  },

  async remove(req: Request, res: Response) {
    const userId = requireUserId(req);
    const removed = await db.soil.remove(String(req.params.id), userId);
    if (!removed) throw new ExpressError(404, 'Soil test not found or access denied', 'NOT_FOUND');
    res.status(204).send();
  },

  async ocr(req: Request, res: Response) {
    const { image, mimeType } = soilOcrSchema.parse(req.body);
    const data = await readSoilCard(image, mimeType);
    res.json({ success: true, provider: 'gemini-vision', data });
  },
};
