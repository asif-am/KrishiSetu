import type { Request, Response, NextFunction } from 'express';
import { syncKnowledge } from '../ai/rag/index.js';
import {
  getProviderStatus,
  runAssistantPipeline,
  runAssistantPipelineStream,
  diagnosePlantPathology,
  calculateAcreageDosage,
  analyzeCropImage,
  ICAR_PLANT_DISEASES,
} from '../ai/index.js';
import { generateAIFarmAlerts, withDailyUniqueIds, persistDailyAlerts } from '../ai/notifications/alertEngine.js';
import { assistantRequestSchema } from '../contracts/assistant.js';
import { getMetricsSnapshot } from '../ai/observability.js';
import { db } from '../services/store.js';
import { ExpressError } from '../utils/ExpressError.js';

function cleanBase64(str: string): string {
  const trimmed = str.trim();
  return trimmed.includes(',') ? trimmed.split(',')[1].trim() : trimmed;
}

function normalizeImagePayload(raw: Record<string, any>) {
  if (!raw.image && typeof raw.imageBase64 === 'string' && raw.imageBase64.trim()) {
    return { mimeType: raw.imageMimeType || 'image/jpeg', data: cleanBase64(raw.imageBase64) };
  }
  const img = raw.image;
  if (img && typeof img === 'object') {
    const data = img.data || img.base64;
    if (typeof data === 'string' && data.trim()) {
      return { mimeType: img.mimeType || 'image/jpeg', data: cleanBase64(data), filename: img.filename };
    }
  }
  return undefined;
}

function parseChatPayload(raw: Record<string, any>, authUserId?: string) {
  const messageText = (raw.message ?? raw.text ?? '').toString().trim();
  const image = normalizeImagePayload(raw);
  if (!messageText && !image) throw new ExpressError(400, 'Message or image is required.', 'BAD_REQUEST');

  const conversation = Array.isArray(raw.conversation)
    ? raw.conversation
        .filter((m: any) => m && typeof m.content === 'string' && m.content.trim().length > 0)
        .map((m: any) => ({ role: m.role === 'model' ? 'assistant' : m.role, content: m.content.trim() }))
    : undefined;

  return assistantRequestSchema.parse({
    ...raw,
    message: messageText || 'Please analyze this image.',
    preferredModel: raw.preferredModel || raw.preferredModelMode,
    farmId: typeof raw.farmId === 'string' && raw.farmId.trim().length > 2 ? raw.farmId.trim() : undefined,
    fieldId: typeof raw.fieldId === 'string' && raw.fieldId.trim().length > 2 ? raw.fieldId.trim() : undefined,
    image,
    conversation,
    ownerId: authUserId,
    farmContext: raw.farmContext,
    confirmAction: raw.confirmAction === true,
  });
}

export const assistantController = {
  async chat(req: Request, res: Response) {
    const input = parseChatPayload(req.body || {}, req.auth?.userId);
    const result = await runAssistantPipeline(input);
    res.json({ ...result, reply: result.answer });
  },

  async chatStream(req: Request, res: Response, next: NextFunction) {
    try {
      const input = parseChatPayload(req.body || {}, req.auth?.userId);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      if (typeof (res as any).flushHeaders === 'function') (res as any).flushHeaders();

      const controller = new AbortController();
      req.on('close', () => controller.abort());

      const result = await runAssistantPipelineStream(
        input,
        (token) => { res.write(`data: ${JSON.stringify({ type: 'token', token })}\n\n`); },
        controller.signal,
      );

      res.write(`data: ${JSON.stringify({
        type: 'done',
        answer: result.answer,
        reply: result.answer,
        intent: result.intent,
        language: result.language,
        model: result.model,
        provider: result.provider,
        safety: result.safety,
        sources: result.sources,
        vision: result.vision,
        actions: result.actions,
        proposedAction: result.proposedAction,
        intentConfidence: result.intentConfidence,
        metadata: result.metadata,
      })}\n\n`);
      res.end();
    } catch (error) {
      if (!res.headersSent) return next(error);
      res.write(`data: ${JSON.stringify({ type: 'error', error: error instanceof Error ? error.message : String(error) })}\n\n`);
      res.end();
    }
  },

  async alerts(req: Request, res: Response) {
    const userId = req.auth?.userId;
    if (!userId) throw new ExpressError(401, 'Authentication required', 'UNAUTHORIZED');
    const farmId = typeof req.query.farmId === 'string' && req.query.farmId.length > 5 ? req.query.farmId : undefined;
    const fieldId = typeof req.query.fieldId === 'string' && req.query.fieldId.length > 5 ? req.query.fieldId : undefined;
    const language = typeof req.query.language === 'string' ? req.query.language : 'en';
    const alerts = await generateAIFarmAlerts({ farmId, fieldId, language, ownerId: userId });
    const dailyAlerts = withDailyUniqueIds(alerts, farmId);
    // Store the same rows the daily scan stores. Read and dismiss then work
    // by alert id, not only by row id. Best-effort; never block the answer.
    await persistDailyAlerts(userId, farmId, dailyAlerts).catch(() => 0);
    res.json({ ok: true, alerts: dailyAlerts });
  },

  status(_req: Request, res: Response) {
    res.json({
      ok: true,
      architecture: ['multilingual', 'intent-router', 'farm-context', 'rag', 'vision', 'safety-engine', 'model-router', 'local-q4', 'hybrid', 'cloud'],
      providers: getProviderStatus(),
      metrics: getMetricsSnapshot(),
    });
  },

  async syncKnowledgeHandler(req: Request, res: Response) {
    const raw = req.method === 'GET' ? req.query : req.body;
    let state = typeof raw.state === 'string' && raw.state.trim() ? raw.state.trim() : undefined;
    const soil = typeof raw.soil === 'string' && raw.soil.trim() ? raw.soil.trim() : undefined;

    let crops: string[] = Array.isArray(raw.crops)
      ? raw.crops.map((c: any) => String(c).trim()).filter(Boolean)
      : typeof raw.crops === 'string'
        ? raw.crops.split(',').map((c: string) => c.trim()).filter(Boolean)
        : [];

    const userId = req.auth?.userId;
    if (userId && crops.length === 0) {
      const farmCrops = await db.crops.list(undefined, undefined, userId);
      crops = [...new Set(farmCrops.map((crop) => String(crop.name)).filter(Boolean))];
      if (!state) {
        const [farm] = await db.farms.list(userId);
        if (farm?.state) state = farm.state;
      }
    }

    if (crops.length === 0) crops = ['Wheat', 'Rice', 'Mustard'];
    const limitVal = typeof raw.limit === 'number' ? raw.limit : (raw.limit ? Number(raw.limit) : 25);
    const syncResult = await syncKnowledge({ crops, state, soil, limit: Number.isNaN(limitVal) ? 25 : limitVal });

    res.json({
      ok: true,
      farmerId: userId ?? 'farmer-default',
      cropsSynced: syncResult.cropsSynced,
      stateSynced: syncResult.stateSynced ?? state ?? 'All India',
      count: syncResult.count,
      chunks: syncResult.chunks,
      timestamp: syncResult.timestamp,
    });
  },

  pathologyCatalog(_req: Request, res: Response) {
    res.json({
      ok: true,
      total: ICAR_PLANT_DISEASES.length,
      diseases: ICAR_PLANT_DISEASES.map((d) => ({
        id: d.id, crop: d.crop, cropHi: d.cropHi, disease: d.disease, diseaseHi: d.diseaseHi,
        pathogenType: d.pathogenType, severity: d.severity, activeIngredient: d.activeIngredient,
        dosagePerAcre: d.dosagePerAcre, source: d.source,
      })),
    });
  },

  async pathologyDiagnose(req: Request, res: Response) {
    const body = (req.body || {}) as Record<string, any>;
    const file = req.file;
    const queryText = (body.query || body.disease || body.symptoms || '').toString();
    const filename = body.filename ? String(body.filename) : (file?.originalname || undefined);
    const cropHint = body.crop ? String(body.crop) : undefined;
    const acreage = typeof body.acreage === 'number' ? body.acreage : parseFloat(body.acreage) || 1.0;
    const imageBase64 = file ? file.buffer.toString('base64') : (body.imageBase64 || body.image);
    const imageMimeType = file ? file.mimetype : (body.imageMimeType || 'image/jpeg');
    const biomarkers = body.biomarkers as Record<string, number> | undefined;
    const leafMorphology = (body.leafMorphology || body.morphology) as Record<string, any> | undefined;

    let visionRes: any = null;
    if (imageBase64) {
      try {
        visionRes = await analyzeCropImage({ data: imageBase64, mimeType: imageMimeType, filename }, { query: queryText, cropHint, biomarkers, leafMorphology });
      } catch (e) {
        console.warn('[Pathology Route] Vision analysis notice:', e);
      }
    }

    const chromaticHints = [
      biomarkers?.powderyPct && biomarkers.powderyPct > 1.5 ? 'powdery mildew white mycelium bloom' : '',
      biomarkers?.rustPct && biomarkers.rustPct > 5 ? 'rust pustules' : '',
      biomarkers?.necrosisPct && biomarkers.necrosisPct > 9 ? 'necrotic lesion spots' : '',
      biomarkers?.chlorosisPct && biomarkers.chlorosisPct > 15 ? 'chlorosis yellowing' : '',
    ].filter(Boolean).join(' ');

    const isGenericQuery = !queryText || queryText === 'crop disease leaf image' || queryText === 'crop leaf pathology' || /\.(jpg|avif|png)$/i.test(queryText);
    const searchInput = (visionRes?.disease && isGenericQuery)
      ? `${visionRes.crop || ''} ${visionRes.disease} ${visionRes.scientificName || ''}`.trim()
      : visionRes?.disease
        ? `${visionRes.crop || ''} ${visionRes.disease} ${queryText}`.trim()
        : `${queryText} ${chromaticHints} ${filename || ''}`.trim();

    const diagnosis = diagnosePlantPathology(searchInput || 'crop disease', {
      filename,
      cropHint: visionRes?.crop || cropHint,
      biomarkers,
      leafMorphology,
    });

    const isUnrecognized = diagnosis.record.id === 'unrecognized-non-target-plant';
    const dosage = calculateAcreageDosage(diagnosis.record.id, acreage);
    const finalConfidence = isUnrecognized
      ? 15
      : (visionRes && typeof visionRes.confidence === 'number' && visionRes.confidence > 0)
        ? Math.round(visionRes.confidence <= 1 ? visionRes.confidence * 100 : visionRes.confidence)
        : diagnosis.confidence;

    res.json({
      ok: true,
      diagnosis: {
        id: diagnosis.record.id,
        isUnrecognized,
        crop: isUnrecognized ? diagnosis.record.crop : (visionRes?.crop || diagnosis.record.crop),
        cropHi: isUnrecognized ? diagnosis.record.cropHi : (visionRes?.cropHi || diagnosis.record.cropHi),
        disease: isUnrecognized ? diagnosis.record.disease : (visionRes?.disease || diagnosis.record.disease),
        diseaseHi: isUnrecognized ? diagnosis.record.diseaseHi : (visionRes?.diseaseHi || diagnosis.record.diseaseHi),
        scientificName: diagnosis.record.scientificName,
        pathogenType: isUnrecognized ? 'Healthy' : (visionRes?.pathogenType || diagnosis.record.pathogenType),
        severity: isUnrecognized ? 'Low' : (visionRes?.severity || diagnosis.record.severity),
        confidence: finalConfidence,
        favorableConditions: diagnosis.record.favorableConditions,
        phiDays: diagnosis.record.phiDays,
        reiHours: diagnosis.record.reiHours,
        differentials: isUnrecognized ? [] : (diagnosis.differentials || []),
        symptomsEn: (visionRes?.symptoms?.length && !isUnrecognized)
          ? `${visionRes.symptoms.join('. ')}. Diagnostic reference: ${diagnosis.record.symptomsEn}`
          : diagnosis.record.symptomsEn,
        symptomsHi: diagnosis.record.symptomsHi,
        chemicalControlEn: diagnosis.record.chemicalControlEn,
        chemicalControlHi: diagnosis.record.chemicalControlHi,
        activeIngredient: diagnosis.record.activeIngredient,
        dosagePerLitre: diagnosis.record.dosagePerLitre,
        dosagePerAcre: diagnosis.record.dosagePerAcre,
        waterPerAcreLiters: diagnosis.record.waterPerAcreLiters,
        organicControlEn: diagnosis.record.organicControlEn,
        organicControlHi: diagnosis.record.organicControlHi,
        preventionEn: diagnosis.record.preventionEn,
        preventionHi: diagnosis.record.preventionHi,
        source: diagnosis.record.source,
        dosageCalculation: dosage,
        observations: visionRes?.observations || [],
      },
    });
  },

  pathologyDosage(req: Request, res: Response) {
    const body = (req.body || {}) as Record<string, any>;
    const diseaseId = String(body.diseaseId || 'wheat-yellow-rust');
    const acreage = typeof body.acreage === 'number' ? body.acreage : parseFloat(body.acreage) || 1.0;
    res.json({ ok: true, diseaseId, acreage, dosage: calculateAcreageDosage(diseaseId, acreage) });
  },
};
