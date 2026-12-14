import { db } from '../../services/store.js';
import { geminiProvider } from '../../ai/providers/gemini.js';
import { extractJsonBlock } from '../../ai/index.js';
import { calculateFertilizerPrescription } from '../../services/soilHealth.js';
import { analyzeSoil, type SoilInput } from '../../validation/index.js';
import { ExpressError } from '../../utils/ExpressError.js';

/** Attach the canonical soil analysis so every screen reads the same score and ratings. */
export function withAnalysis<T extends SoilInput & { id?: string }>(test: T) {
  return { ...test, analysis: analyzeSoil(test) };
}

/** Read a Soil Health Card photo and return the values on it. No guesswork. */
export async function readSoilCard(image: string, mimeType?: string): Promise<Record<string, any>> {
  const data = image.includes(',') ? image.split(',')[1] : image;
  const mime = mimeType || (image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');

  if (geminiProvider.isAvailable()) {
    try {
      const response = await geminiProvider.generate({
        systemPrompt: 'You are an agronomic OCR specialist. Always respond in strict raw JSON without markdown.',
        messages: [{
          role: 'user',
          content: `Read this Soil Health Card and return raw JSON: { "ph": 7.2, "ec": 0.45, "organicCarbon": 0.54, "n": 190, "p": 18, "k": 240, "sulphur": 12.5, "zinc": 0.65, "confidence": 0.95, "summary": "short summary", "recommendations": ["dose per acre"] }`,
        }],
        image: { mimeType: mime, data },
        temperature: 0.1,
      });
      const parsed = extractJsonBlock<Record<string, any>>(response.text);
      if (parsed) return parsed;
    } catch (error) {
      console.warn('[Soil/OCR] Gemini Vision failed, using fallback:', (error as Error).message);
    }
  }

  // Never invent lab values. If vision is not available, fail clearly so
  // the farmer can type the card values by hand instead of saving fake data.
  throw new ExpressError(503, 'Soil card reading is not available right now. Please enter the values manually.', 'OCR_UNAVAILABLE');
}

/**
 * Work out the fertiliser dose for a crop. The crop name and the size can
 * come from the request or from the parcel the farmer picked.
 */
export async function prescriptionFor(body: Record<string, any>, userId: string) {
  let crop = body.crop !== undefined && String(body.crop).trim() ? String(body.crop) : '';
  let acreage = body.acreage ? Number(body.acreage) : undefined;
  if (body.fieldId) {
    const field = await db.fields.get(String(body.fieldId), userId);
    if (!field) throw new ExpressError(404, 'Field not found or access denied', 'NOT_FOUND');
    if (!crop) {
      const fieldCrops = await db.crops.list(String(body.fieldId), undefined, userId);
      crop = fieldCrops[0]?.name || '';
    }
    if (!acreage) acreage = field.areaAcres ? Number(field.areaAcres) : undefined;
  }
  if (!crop) {
    throw new ExpressError(422, 'No crop is recorded on this parcel yet. Add a crop first, then the prescription can use its name.', 'CROP_REQUIRED');
  }
  return calculateFertilizerPrescription({
    crop,
    acreage: acreage ?? 1,
    soilTest: body.soilTest,
  });
}
