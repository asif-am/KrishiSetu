/**
 * ICAR Plant Pathology Knowledge & Diagnostic Engine
 * Grounded in official Indian Council of Agricultural Research (ICAR) Packages of Practices:
 * - IIWBR Karnal (Wheat)
 * - NRRI Cuttack / IIRR Hyderabad (Rice)
 * - DRMR Bharatpur (Mustard)
 * - CICR Nagpur (Cotton)
 * - CPRI Shimla (Potato)
 * - NCIPM New Delhi (Integrated Pest Management)
 */

export * from './icarDiseasesData.js';
import {
  ICAR_PLANT_DISEASES,
  type PlantDiseaseRecord,
  type BotanicalType,
  type PathogenType,
} from './icarDiseasesData.js';

export interface PathologyBiomarkers {
  chlorophyllPct?: number;
  chlorosisPct?: number;
  necrosisPct?: number;
  rustPct?: number;
  powderyPct?: number;
  affectedAreaPct?: number;
}

export interface LeafMorphology {
  aspectRatio?: number;
  isBroadleaf?: boolean;
  width?: number;
  height?: number;
}

export interface PathologyHints {
  cropHint?: string;
  filename?: string;
  biomarkers?: PathologyBiomarkers;
  leafMorphology?: LeafMorphology;
}

export interface DifferentialDiagnosis {
  id: string;
  crop: string;
  cropHi: string;
  disease: string;
  diseaseHi: string;
  scientificName?: string;
  botanicalType?: BotanicalType;
  pathogenType: PathogenType;
  severity: 'High' | 'Medium' | 'Low';
  confidence: number;
}

export interface PlantPathologyDiagnosis {
  record: PlantDiseaseRecord;
  confidence: number;
  differentials: DifferentialDiagnosis[];
}

export const VALID_TARGET_CROPS = [
  'cauliflower',
  'gobhi',
  'गोभी',
  'phool gobhi',
  'फूलगोभी',
  'cabbage',
  'bandgobhi',
  'बंदगोभी',
  'patta gobhi',
  'पत्तागोभी',
  'brinjal',
  'baingan',
  'बैंगन',
  'eggplant',
  'wheat',
  'gehun',
  'gehu',
  'गेहूं',
  'गेंहू',
  'rice',
  'paddy',
  'dhan',
  'धान',
  'mustard',
  'sarson',
  'सरसों',
  'tomato',
  'tamatar',
  'टमाटर',
  'potato',
  'aloo',
  'aalu',
  'आलू',
  'maize',
  'corn',
  'makka',
  'मक्का',
  'cotton',
  'kapas',
  'कपास',
  'sugarcane',
  'ganna',
  'गन्ना',
  'onion',
  'pyaz',
  'प्याज',
  'chilli',
  'mirch',
  'मिर्च',
  'okra',
  'bhindi',
  'भिंडी',
  'cucumber',
  'kheera',
  'खीरा',
  'chickpea',
  'chana',
  'चना',
  'pigeon pea',
  'arhar',
  'अरहर',
  'groundnut',
  'moongfali',
  'मूंगफली',
  'soybean',
  'सोयाबीन',
  'banana',
  'kela',
  'केला',
  'mango',
  'aam',
  'आम',
  'citrus',
  'lemon',
  'nimbu',
  'नींबू',
  'orange',
  'santara',
  'संतरा',
  'grape',
  'angoor',
  'अंगूर',
  'apple',
  'seb',
  'सेब',
  'bell pepper',
  'capsicum',
];

export const NON_TARGET_KEYWORDS = [
  'hydrangea',
  'rose',
  'gulab',
  'orchid',
  'monstera',
  'ficus',
  'hibiscus',
  'gurhal',
  'pothos',
  'philodendron',
  'money plant',
  'snake plant',
  'fern',
  'marigold',
  'genda',
  'jasmine',
  'chameli',
  'lavender',
  'succulent',
  'cactus',
  'weed',
  'houseplant',
  'ornamental',
  'indoor plant',
  'flowering shrub',
  'garden plant',
  'bougainvillea',
  'chrysanthemum',
  'begonia',
  'dahlia',
  'geranium',
  'petunia',
  'aloe vera',
  'non-crop',
  'unknown plant',
  'unknown leaf',
  'unrecognized',
  'ornamental leaf',
  'house plant',
  'garden flora',
  'wild weed',
];

const NEGATION_AND_DISEASE_INDICATORS = [
  'not healthy',
  'affected',
  'diseased',
  'infected',
  'problem',
  'issue',
  'damage',
  'unhealthy',
  'sick',
  'spotting',
  'yellowing',
  'wilting',
];

const EXPLICIT_DISEASE_KEYWORDS = ['rust', 'blight', 'spot', 'wilt', 'rot'];

export function diagnosePlantPathology(
  input: string,
  hints?: PathologyHints
): PlantPathologyDiagnosis {
  const normalized = (input + ' ' + (hints?.cropHint || '') + ' ' + (hints?.filename || '')).toLowerCase();

  // 1. Priority check for valid Indian target crops before non-target refusal
  const hasValidTargetCrop = VALID_TARGET_CROPS.some((crop) => normalized.includes(crop));
  const isNonTarget = !hasValidTargetCrop && NON_TARGET_KEYWORDS.some((kw) => normalized.includes(kw));
  if (isNonTarget) {
    const unrecRec = ICAR_PLANT_DISEASES.find((d) => d.id === 'unrecognized-non-target-plant')!;
    return { record: unrecRec, confidence: 15, differentials: [] };
  }

  // 2. Explicit healthy query with negation / disease-indicator suppression
  const hasNegationOrDisease =
    NEGATION_AND_DISEASE_INDICATORS.some((phrase) => normalized.includes(phrase)) ||
    EXPLICIT_DISEASE_KEYWORDS.some((kw) => normalized.includes(kw));

  let healthyScore =
    normalized.includes('healthy') || normalized.includes('swasth') || normalized.includes('स्वस्थ')
      ? 98
      : 0;
  if (hasNegationOrDisease) {
    healthyScore = -100;
  }

  if (healthyScore > 0) {
    const healthyRec = ICAR_PLANT_DISEASES.find((d) => d.id === 'crop-healthy-foliage')!;
    return { record: healthyRec, confidence: 98, differentials: [] };
  }

  const cropHintLower = hints?.cropHint?.toLowerCase()?.trim();
  const isBroadleaf = hints?.leafMorphology?.isBroadleaf;
  const biomarkers = hints?.biomarkers;

  // Score all disease candidates (excluding healthy and unrecognized)
  const scored = ICAR_PLANT_DISEASES.filter(
    (d) => d.id !== 'crop-healthy-foliage' && d.id !== 'unrecognized-non-target-plant'
  ).map((record) => {
    let score = 0;
    let hasDirectMatch = false;

    // 1. Host Crop Match / Penalty
    const hasCropHint = !!(cropHintLower && cropHintLower !== 'auto-detect' && cropHintLower !== 'all' && cropHintLower !== 'general');
    const cropMatches =
      (hasCropHint && (record.crop.toLowerCase().includes(cropHintLower!) || record.cropHi.toLowerCase().includes(cropHintLower!))) ||
      normalized.includes(record.crop.toLowerCase()) ||
      normalized.includes(record.cropHi.toLowerCase());

    if (cropMatches) {
      score += hasCropHint ? 35 : 16;
      hasDirectMatch = true;
    } else if (hasCropHint) {
      score -= 30; // Strong penalty if another host crop was selected
    }

    // 2. Disease Name, Scientific Name & Explicit Disease Keyword Boost (+30)
    if (normalized.includes(record.disease.toLowerCase()) || normalized.includes(record.diseaseHi.toLowerCase())) {
      score += 15;
      hasDirectMatch = true;
    }
    for (const kw of EXPLICIT_DISEASE_KEYWORDS) {
      if (
        normalized.includes(kw) &&
        (record.disease.toLowerCase().includes(kw) ||
          record.id.toLowerCase().includes(kw) ||
          record.visualBiomarkers.some((b) => b.toLowerCase().includes(kw)))
      ) {
        score += 30;
        hasDirectMatch = true;
      }
    }
    if (record.scientificName) {
      const parts = record.scientificName.toLowerCase().split(' ');
      for (const part of parts) {
        if (part.length > 4 && normalized.includes(part)) {
          score += 10;
          hasDirectMatch = true;
          break;
        }
      }
    }

    // 3. Visual Biomarkers Keyword Match
    for (const marker of record.visualBiomarkers) {
      if (normalized.includes(marker.toLowerCase())) {
        score += 6;
        hasDirectMatch = true;
      }
    }

    // 4. Pathogen Type Match
    if (normalized.includes(record.pathogenType.toLowerCase())) {
      score += 3;
    }

    // 5. Botanical Geometry (Monocot Cereal vs Dicot Broadleaf)
    if (isBroadleaf === true) {
      if (record.botanicalType === 'dicot-broadleaf') {
        score += 4;
      } else if (record.botanicalType === 'monocot-cereal') {
        score -= 35; // Cereal grass cannot match broadleaf!
      }
    } else if (isBroadleaf === false) {
      if (record.botanicalType === 'monocot-cereal') {
        score += 4;
      } else if (record.botanicalType === 'dicot-broadleaf') {
        score -= 25;
      }
    }

    // 6. Chromatic Biomarkers Scoring
    if (biomarkers) {
      // Powdery Mildew White/Gray Mycelium
      if (biomarkers.powderyPct && biomarkers.powderyPct > 1.5) {
        if (record.id === 'cucurbit-powdery-mildew') {
          score += 28;
          hasDirectMatch = true;
        } else if (record.id === 'cucurbit-downy-mildew') {
          score += 12;
        } else if (record.id === 'mustard-white-rust') {
          score += 15;
        } else if (record.id === 'okra-powdery-mildew') {
          score += 20;
          hasDirectMatch = true;
        } else {
          score -= 8;
        }
      }

      // Rust Orange/Pustules
      if (biomarkers.rustPct && biomarkers.rustPct > 5) {
        if (
          record.id === 'wheat-yellow-rust' ||
          record.id === 'wheat-brown-rust' ||
          record.id === 'corn-common-rust' ||
          record.id === 'apple-rust' ||
          record.id === 'soybean-rust'
        ) {
          score += 18;
          hasDirectMatch = true;
        } else if (record.id === 'mustard-white-rust') {
          score += 12;
        }
      }

      // Necrosis Lesions / Spots / Blight
      if (biomarkers.necrosisPct && biomarkers.necrosisPct > 9) {
        if (
          record.id === 'tomato-septoria-leaf-spot' ||
          record.id === 'tomato-early-blight' ||
          record.id === 'tomato-bacterial-spot' ||
          record.id === 'tomato-late-blight' ||
          record.id === 'potato-early-blight' ||
          record.id === 'potato-late-blight' ||
          record.id === 'chilli-anthracnose' ||
          record.id === 'groundnut-tikka' ||
          record.id === 'apple-scab' ||
          record.id === 'bell-pepper-leaf-spot' ||
          record.id === 'grape-black-rot' ||
          record.id === 'corn-leaf-blight' ||
          record.id === 'corn-gray-leaf-spot' ||
          record.id === 'onion-purple-blotch' ||
          record.id === 'banana-sigatoka' ||
          record.id === 'mango-anthracnose'
        ) {
          score += 10;
        }
      }

      // Chlorosis Yellowing & Mites / Viral Mottling
      if (biomarkers.chlorosisPct && biomarkers.chlorosisPct > 15) {
        if (
          record.id === 'soybean-yellow-mosaic' ||
          record.id === 'cucurbit-downy-mildew' ||
          record.id === 'tomato-mosaic-virus' ||
          record.id === 'tomato-leaf-curl' ||
          record.id === 'tomato-leaf-mold' ||
          record.id === 'tomato-spider-mites' ||
          record.id === 'cotton-leaf-curl' ||
          record.id === 'wheat-yellow-rust' ||
          record.id === 'rice-bacterial-leaf-blight' ||
          record.id === 'okra-yellow-vein-mosaic' ||
          record.id === 'pigeon-pea-sterility-mosaic'
        ) {
          score += 8;
        }
      }
    }

    return { record, score, hasDirectMatch };
  });

  scored.sort((a, b) => b.score - a.score);

  const topCandidate = scored[0];
  let bestMatch: PlantDiseaseRecord;

  // Strict check: candidate must have a positive specific match OR a clear host crop context.
  // Generic necrosis (+10) and broadleaf (+4) without ANY crop or disease match is OUT-OF-DISTRIBUTION!
  const hasCropHint = !!(cropHintLower && cropHintLower !== 'auto-detect' && cropHintLower !== 'all' && cropHintLower !== 'general');
  const hasSpecificMatch = topCandidate && (topCandidate.hasDirectMatch || (hasCropHint && topCandidate.score > 0));

  if (topCandidate && hasSpecificMatch && topCandidate.score > 12) {
    bestMatch = topCandidate.record;
  } else {
    // Check if user specified a host crop
    if (hasCropHint) {
      const cropMatch = ICAR_PLANT_DISEASES.find(
        (d) => d.crop.toLowerCase().includes(cropHintLower!) || d.cropHi.toLowerCase().includes(cropHintLower!)
      );
      if (cropMatch) {
        bestMatch = cropMatch;
      } else {
        bestMatch = ICAR_PLANT_DISEASES.find((d) => d.id === 'unrecognized-non-target-plant')!;
      }
    } else {
      // ZERO SPECIFIC CROP MATCH -> SAFE REFUSAL (Unrecognized / Non-Target Plant)
      // Never hallucinate Tomato, Wheat, or any commercial crop when an unknown leaf is uploaded!
      bestMatch = ICAR_PLANT_DISEASES.find((d) => d.id === 'unrecognized-non-target-plant')!;
    }
  }

  const isUnrecognized = bestMatch.id === 'unrecognized-non-target-plant';
  const maxScore = isUnrecognized ? 0 : (topCandidate?.score || 0);

  // Honest buckets. This engine reads words (and optional client colour
  // hints), not pixels, so it must never claim high certainty. A real
  // image model (Gemini vision) is the source of high confidence.
  const primaryConfidence = isUnrecognized
    ? 15
    : maxScore >= 20
      ? 62
      : maxScore >= 12
        ? 52
        : maxScore >= 8
          ? 42
          : 35;

  // Differential diagnoses: next candidates (preferring sensible botanical differentials)
  const differentials: DifferentialDiagnosis[] = isUnrecognized
    ? []
    : scored
        .slice(1, 6)
        .filter((s) => s.record.id !== bestMatch.id)
        .filter((s) => {
          if (isBroadleaf === true && s.record.botanicalType === 'monocot-cereal' && s.score <= 0) {
            return false;
          }
          return true;
        })
        .slice(0, 2)
        .map((s, idx) => {
          const ratio = maxScore > 0 ? Math.max(0, s.score) / maxScore : 0.5;
          const baseDiffConf = Math.round(primaryConfidence * (0.65 + ratio * 0.25) - idx * 6);
          const diffConfidence = Math.max(20, Math.min(primaryConfidence - 8, baseDiffConf));

          return {
            id: s.record.id,
            crop: s.record.crop,
            cropHi: s.record.cropHi,
            disease: s.record.disease,
            diseaseHi: s.record.diseaseHi,
            scientificName: s.record.scientificName,
            botanicalType: s.record.botanicalType,
            pathogenType: s.record.pathogenType,
            severity: s.record.severity,
            confidence: diffConfidence,
          };
        });

  return {
    record: bestMatch,
    confidence: primaryConfidence,
    differentials,
  };
}

/**
 * Dosage Calculator: Scales chemical and water requirements according to farm acreage
 */
export function calculateAcreageDosage(
  diseaseId: string,
  acreage: number = 1.0
): {
  chemicalName: string;
  totalChemical: string;
  totalWaterLiters: number;
  sprayTanks16L: number;
  statutoryWarning: string;
} {
  const disease = ICAR_PLANT_DISEASES.find((d) => d.id === diseaseId) || ICAR_PLANT_DISEASES[0];
  const safeAcres = Math.max(0.1, Number(acreage) || 1.0);

  // Safety guard for unrecognized or healthy plants
  if (disease.id === 'unrecognized-non-target-plant') {
    return {
      chemicalName: 'None (Chemical spray withheld for safety)',
      totalChemical: '0 g (Withheld for Safety)',
      totalWaterLiters: 0,
      sprayTanks16L: 0,
      statutoryWarning:
        '⚠️ SAFETY NOTICE: Chemical pesticides (such as Mancozeb, Hexaconazole, or Chlorpyrifos) must NEVER be applied to unidentified or ornamental plants. Unauthorized chemical spraying can cause severe phytotoxicity, foliage scorch, and environmental contamination.',
    };
  }

  if (disease.id === 'crop-healthy-foliage') {
    return {
      chemicalName: 'None Required',
      totalChemical: '0 g',
      totalWaterLiters: 0,
      sprayTanks16L: 0,
      statutoryWarning: 'Crop foliage is healthy. No chemical pesticide intervention required.',
    };
  }

  const waterTotal = Math.round(disease.waterPerAcreLiters * safeAcres);
  const tanks = Math.ceil(waterTotal / 16); // 16L knapsack backpack sprayer

  let totalChem = 'Refer to label';
  if (disease.dosagePerAcre.includes('ml')) {
    const num = parseFloat(disease.dosagePerAcre);
    totalChem = `${Math.round(num * safeAcres)} ml`;
  } else if (disease.dosagePerAcre.includes('g')) {
    const num = parseFloat(disease.dosagePerAcre);
    totalChem = `${Math.round(num * safeAcres)} g`;
  }

  return {
    chemicalName: disease.activeIngredient,
    totalChemical: totalChem,
    totalWaterLiters: waterTotal,
    sprayTanks16L: tanks,
    statutoryWarning:
      'Statutory Advisory: Always wear protective rubber gloves, face mask, and eye protection while preparing chemical spray. Do not spray during windy conditions (>15 km/h) or within 3 hours of expected rainfall.',
  };
}
