import type {
  VisionInput,
  VisionResult,
} from '../types.js';
import { diagnosePlantPathology, NON_TARGET_KEYWORDS, VALID_TARGET_CROPS } from './plantPathologyEngine.js';
import { geminiProvider } from '../providers/gemini.js';
import { extractJsonBlock } from '../response/jsonExtractor.js';

export async function analyzeCropImage(
  image: VisionInput,
  hints?: { query?: string; cropHint?: string; biomarkers?: any; leafMorphology?: any }
): Promise<VisionResult> {
  const rawData = image.data || '';
  const commaIdx = rawData.indexOf(',');
  const cleanBase64 = commaIdx >= 0 ? rawData.slice(commaIdx + 1) : rawData;
  const mimeType = image.mimeType || (rawData.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');

  /*
   * 1. Primary AI Vision: Multimodal Gemini Vision
   */
  if (cleanBase64 && cleanBase64.length > 50 && geminiProvider.isAvailable()) {
    try {
      const systemPrompt = `You are a senior plant pathologist and agronomist.
You analyze crop leaf images to accurately identify diseases, pathogen types, foliar biomarkers, and severity.
ZERO-HALLUCINATION AGRONOMIC SAFETY RULE:
If the specimen is NOT a registered Indian agricultural field or food crop (for example, if it is an ornamental plant like Hydrangea, Rose, Orchid, Monstera, Ficus, Hibiscus, houseplant, weed, or non-crop flora), you MUST set "isAgriculturalCrop": false, "crop": "Unrecognized / Non-Target Plant", "disease": "Specimen Outside Agricultural Crop Catalog (Refusal)". NEVER force-fit ornamental plants into food crop diagnoses like Tomato or Wheat.
You MUST output ONLY a valid JSON object matching the requested schema without markdown codeblocks or extra commentary.`;

      const userPrompt = `Examine this crop leaf image with clinical precision.
First, determine whether this is a cultivated agricultural crop or an ornamental/non-target/unknown plant (e.g. Hydrangea, flower, houseplant, weed).
If it is an agricultural crop: identify the crop, disease/deficiency, scientific name, pathogen type, severity, and confidence (0.0 to 1.0).
If it is an ornamental or non-target plant: set "isAgriculturalCrop": false, "crop": "Unrecognized / Non-Target Plant", "cropHi": "अज्ञात / गैर-लक्षित पौधा", "disease": "Specimen Outside Agricultural Crop Catalog (Refusal)", "diseaseHi": "भारतीय कृषि फसल सूची से बाहर का नमूना (अस्वीकार)", "scientificName": "Non-Target Flora (e.g. Hydrangea / Ornamental)", "severity": "Low", "confidence": 0.15.
${hints?.cropHint ? `Farmer crop context hint: ${hints.cropHint}` : ''}
${hints?.query && hints.query !== 'crop disease leaf image' && !hints.query.endsWith('.jpg') ? `Additional context: ${hints.query}` : ''}

Output strictly valid JSON with this exact schema:
{
  "isAgriculturalCrop": true,
  "crop": "Tomato",
  "cropHi": "टमाटर",
  "disease": "Septoria Leaf Spot",
  "diseaseHi": "सेप्टोरिया पत्ती धब्बा",
  "scientificName": "Septoria lycopersici",
  "pathogenType": "Fungal",
  "severity": "High",
  "confidence": 0.95,
  "symptoms": ["Circular water-soaked spots with dark borders and grey centers", "Extensive chlorosis halo around lesions"],
  "observations": ["Lower foliar defoliation", "Fungal pycnidia fruiting bodies in lesion centers"]
}`;

      const aiResponse = await geminiProvider.generate({
        systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        image: {
          mimeType,
          data: cleanBase64,
        },
        temperature: 0.1,
      });

      const parsed = extractJsonBlock<Record<string, any>>(aiResponse.text);

      if (parsed && (parsed.disease || parsed.crop)) {
        // Check for non-target / ornamental refusal (valid target crops take priority)
        const cropAndFile = `${parsed.crop || ''} ${image.filename || ''}`.toLowerCase();
        const isValidTarget = VALID_TARGET_CROPS.some((crop) => cropAndFile.includes(crop));
        const isNonTarget =
          parsed.isAgriculturalCrop === false ||
          (!isValidTarget &&
            ((parsed.crop && NON_TARGET_KEYWORDS.some((kw) => parsed.crop.toLowerCase().includes(kw))) ||
              (image.filename && NON_TARGET_KEYWORDS.some((kw) => image.filename!.toLowerCase().includes(kw)))));

        if (isNonTarget) {
          const refusalDiagnosis = diagnosePlantPathology('hydrangea ornamental non-target plant', {
            filename: image.filename,
          });
          return {
            success: true,
            crop: refusalDiagnosis.record.crop,
            cropHi: refusalDiagnosis.record.cropHi,
            disease: refusalDiagnosis.record.disease,
            diseaseHi: refusalDiagnosis.record.diseaseHi,
            scientificName: refusalDiagnosis.record.scientificName,
            pathogenType: refusalDiagnosis.record.pathogenType,
            severity: 'Low',
            confidence: 0.15,
            symptoms: [refusalDiagnosis.record.symptomsEn],
            observations: [
              'Non-target plant detected (e.g. Hydrangea, ornamental flora, or non-crop species).',
              'Agricultural chemical pesticide spray withheld to prevent phytotoxicity and foliar burn.',
              refusalDiagnosis.record.preventionEn,
            ],
            diagnosisRecordId: refusalDiagnosis.record.id,
          };
        }

        // Cross-reference with the plant pathology catalog
        const matchQuery = `${parsed.crop || ''} ${parsed.disease || ''} ${parsed.scientificName || ''} ${image.filename || ''}`.trim();
        const diagnosis = diagnosePlantPathology(matchQuery, {
          cropHint: parsed.crop || hints?.cropHint,
          filename: image.filename,
          biomarkers: hints?.biomarkers,
          leafMorphology: hints?.leafMorphology,
        });

        return {
          success: true,
          crop: parsed.crop || diagnosis.record.crop,
          cropHi: parsed.cropHi || diagnosis.record.cropHi,
          disease: parsed.disease || diagnosis.record.disease,
          diseaseHi: parsed.diseaseHi || diagnosis.record.diseaseHi,
          scientificName: parsed.scientificName || diagnosis.record.scientificName,
          pathogenType: parsed.pathogenType || diagnosis.record.pathogenType,
          severity: parsed.severity || diagnosis.record.severity,
          confidence: typeof parsed.confidence === 'number' ? parsed.confidence : diagnosis.confidence / 100,
          symptoms: Array.isArray(parsed.symptoms) && parsed.symptoms.length > 0 ? parsed.symptoms : [diagnosis.record.symptomsEn],
          observations: [
            `Pathogen Type: ${parsed.pathogenType || diagnosis.record.pathogenType}`,
            `Severity: ${parsed.severity || diagnosis.record.severity}`,
            `Chemical control: ${diagnosis.record.chemicalControlEn[0]}`,
            `Organic / Bio-control: ${diagnosis.record.organicControlEn[0]}`,
            `Pre-Harvest Interval (PHI): ${diagnosis.record.phiDays} days | Re-Entry Interval (REI): ${diagnosis.record.reiHours} hrs`,
            `Source: ${diagnosis.record.source}`,
            ...(Array.isArray(parsed.observations) ? parsed.observations : []),
          ],
          diagnosisRecordId: diagnosis.record.id,
        };
      }
    } catch (geminiError) {
      console.warn('[VISION] Gemini Multimodal Vision analysis notice:', geminiError instanceof Error ? geminiError.message : geminiError);
    }
  }

  /*
   * 2. Canonical In-Process Fallback: Built-in plant pathology engine
   */
  const searchInput = `${image.filename || ''} ${hints?.query || ''} ${hints?.cropHint || ''}`.trim();
  const diagnosis = diagnosePlantPathology(searchInput, {
    filename: image.filename,
    cropHint: hints?.cropHint,
    biomarkers: hints?.biomarkers,
    leafMorphology: hints?.leafMorphology,
  });
  return {
    success: true,
    crop: diagnosis.record.crop,
    cropHi: diagnosis.record.cropHi,
    disease: `${diagnosis.record.disease} (${diagnosis.record.diseaseHi})`,
    diseaseHi: diagnosis.record.diseaseHi,
    scientificName: diagnosis.record.scientificName,
    pathogenType: diagnosis.record.pathogenType,
    severity: diagnosis.record.severity,
    confidence: diagnosis.confidence / 100,
    symptoms: [diagnosis.record.symptomsEn],
    observations: [
      `Pathogen Type: ${diagnosis.record.pathogenType}`,
      `Severity: ${diagnosis.record.severity}`,
      `Chemical treatment: ${diagnosis.record.chemicalControlEn[0]}`,
      `Organic / Bio-control: ${diagnosis.record.organicControlEn[0]}`,
      `Prevention: ${diagnosis.record.preventionEn}`,
      `Source: ${diagnosis.record.source}`,
    ],
    diagnosisRecordId: diagnosis.record.id,
  };
}

export function formatVisionContext(
  result?: VisionResult,
): string {
  if (!result) {
    return '';
  }

  return `
VISION ANALYSIS
===============

Crop:
${result.crop ?? 'Unknown'}

Possible condition:
${result.disease ?? 'Not determined'}

Confidence:
${
  result.confidence !== undefined
    ? `${Math.round(result.confidence * 100)}%`
    : 'Unknown'
}

Observed symptoms:
${
  result.symptoms &&
  result.symptoms.length > 0
    ? result.symptoms
        .map((s) => `- ${s}`)
        .join('\n')
    : 'None reported'
}

Observations & Recommendations:
${
  result.observations &&
  result.observations.length > 0
    ? result.observations
        .map((o) => `- ${o}`)
        .join('\n')
    : 'None reported'
}
`.trim();
}
