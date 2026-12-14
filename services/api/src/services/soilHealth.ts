import { analyzeSoil } from '../validation/soil.js';

export type SoilValues = {
  ph?: number;
  n?: number;
  p?: number;
  k?: number;
  organicCarbon?: number;
  ec?: number;
  moisture?: number;
};

/* =========================================================
   ICAR FERTILIZER PRESCRIPTION & STOICHIOMETRIC BAG ENGINE
   ========================================================= */

export interface CropRdf {
  crop: string;
  nKgPerAcre: number;
  pKgPerAcre: number;
  kKgPerAcre: number;
  sulfurKgPerAcre?: number;
  citation: string;
}

export const ICAR_CROP_RDF: Record<string, CropRdf> = {
  wheat: {
    crop: 'Wheat',
    nKgPerAcre: 48,
    pKgPerAcre: 24,
    kKgPerAcre: 16,
    citation: 'ICAR - Indian Institute of Wheat and Barley Research (IIWBR), Karnal',
  },
  rice: {
    crop: 'Rice (Paddy)',
    nKgPerAcre: 40,
    pKgPerAcre: 20,
    kKgPerAcre: 20,
    citation: 'ICAR - National Rice Research Institute (NRRI), Cuttack',
  },
  paddy: {
    crop: 'Rice (Paddy)',
    nKgPerAcre: 40,
    pKgPerAcre: 20,
    kKgPerAcre: 20,
    citation: 'ICAR - National Rice Research Institute (NRRI), Cuttack',
  },
  mustard: {
    crop: 'Mustard',
    nKgPerAcre: 32,
    pKgPerAcre: 16,
    kKgPerAcre: 16,
    sulfurKgPerAcre: 8,
    citation: 'ICAR - Directorate of Rapeseed-Mustard Research (DRMR), Bharatpur',
  },
  sugarcane: {
    crop: 'Sugarcane',
    nKgPerAcre: 60,
    pKgPerAcre: 24,
    kKgPerAcre: 24,
    citation: 'ICAR - Indian Institute of Sugarcane Research (IISR), Lucknow',
  },
  cotton: {
    crop: 'Cotton',
    nKgPerAcre: 48,
    pKgPerAcre: 24,
    kKgPerAcre: 24,
    citation: 'ICAR - Central Institute for Cotton Research (CICR), Nagpur',
  },
  potato: {
    crop: 'Potato',
    nKgPerAcre: 60,
    pKgPerAcre: 40,
    kKgPerAcre: 48,
    citation: 'ICAR - Central Potato Research Institute (CPRI), Shimla',
  },
  maize: {
    crop: 'Maize',
    nKgPerAcre: 48,
    pKgPerAcre: 24,
    kKgPerAcre: 16,
    citation: 'ICAR - Indian Institute of Maize Research (IIMR), Ludhiana',
  },
};

export interface FertilizerPrescriptionResult {
  crop: string;
  acreage: number;
  soilAdjustments: {
    nitrogenStatus: 'low' | 'medium' | 'high';
    nitrogenFactor: number;
    phosphorusStatus: 'low' | 'medium' | 'high';
    phosphorusFactor: number;
    potassiumStatus: 'low' | 'medium' | 'high';
    potassiumFactor: number;
  };
  targetNutrientsKg: {
    netN: number;
    netP: number;
    netK: number;
  };
  commercialBags: {
    urea: {
      bagWeightKg: number;
      totalKg: number;
      totalBags: number;
      perAcreKg: number;
      timing: string;
    };
    dap: {
      bagWeightKg: number;
      totalKg: number;
      totalBags: number;
      perAcreKg: number;
      timing: string;
    };
    mop: {
      bagWeightKg: number;
      totalKg: number;
      totalBags: number;
      perAcreKg: number;
      timing: string;
    };
    zincSulphate?: {
      totalKg: number;
      timing: string;
    };
    sulfurOrGypsum?: {
      totalKg: number;
      timing: string;
    };
    fymCompostTons?: number;
  };
  applicationSchedule: Array<{
    stage: string;
    daysAfterSowing: string;
    fertilizers: string[];
    instructionsEn: string;
    instructionsHi: string;
  }>;
  citation: string;
  statutoryWarning: string;
}

export interface FertilizerPrescriptionError {
  error: 'CROP_NOT_FOUND' | 'INVALID_ACREAGE';
  message: string;
  availableCrops?: string[];
}

export function calculateFertilizerPrescription(params: {
  crop?: string;
  acreage?: number;
  soilTest?: SoilValues;
}): FertilizerPrescriptionResult | FertilizerPrescriptionError {
  const availableCrops = Object.keys(ICAR_CROP_RDF);

  if (params.acreage !== undefined) {
    const parsedAcreage = Number(params.acreage);
    if (!Number.isFinite(parsedAcreage) || parsedAcreage <= 0) {
      return {
        error: 'INVALID_ACREAGE',
        message: 'Acreage must be positive',
      };
    }
  }

  const rawCrop = params.crop === undefined ? 'wheat' : params.crop.trim();
  const cropKey = rawCrop.toLowerCase();
  const rdf =
    ICAR_CROP_RDF[cropKey] ||
    Object.values(ICAR_CROP_RDF).find((entry) => entry.crop.toLowerCase() === cropKey);

  if (!rdf) {
    return {
      error: 'CROP_NOT_FOUND',
      message: `No ICAR RDF data for ${rawCrop || '(empty)'}. Available crops: ${availableCrops.join(', ')}`,
      availableCrops,
    };
  }

  const safeAcres = params.acreage !== undefined ? Number(params.acreage) : 1.0;
  const soil = params.soilTest || {};

  // Soil Deficit Multipliers. Nitrogen uses the canonical soil rating, so the
  // soil card, the dashboard and this prescription never disagree.
  const canonicalNitrogenStatus = analyzeSoil(soil).parameters.nitrogen.status;
  let nFactor = 1.0;
  let nStatus: 'low' | 'medium' | 'high' = 'medium';
  if (canonicalNitrogenStatus === 'low' || canonicalNitrogenStatus === 'very_low') {
    nFactor = 1.25;
    nStatus = 'low';
  } else if (canonicalNitrogenStatus === 'high' || canonicalNitrogenStatus === 'very_high') {
    nFactor = 0.75;
    nStatus = 'high';
  }

  let pFactor = 1.0;
  let pStatus: 'low' | 'medium' | 'high' = 'medium';
  if (soil.p !== undefined) {
    if (soil.p < 10) { pFactor = 1.25; pStatus = 'low'; }
    else if (soil.p > 25) { pFactor = 0.75; pStatus = 'high'; }
  }

  let kFactor = 1.0;
  let kStatus: 'low' | 'medium' | 'high' = 'medium';
  if (soil.k !== undefined) {
    if (soil.k < 110) { kFactor = 1.25; kStatus = 'low'; }
    else if (soil.k > 280) { kFactor = 0.75; kStatus = 'high'; }
  }

  // Farm-wide target pure nutrients
  const netN = Math.round(rdf.nKgPerAcre * nFactor * safeAcres * 10) / 10;
  const netP = Math.round(rdf.pKgPerAcre * pFactor * safeAcres * 10) / 10;
  const netK = Math.round(rdf.kKgPerAcre * kFactor * safeAcres * 10) / 10;

  // 1. DAP (18-46-0) supplies all Phosphorus
  const dapKg = Math.round(netP / 0.46);
  const dapBags = Math.ceil(dapKg / 50);
  const nFromDap = dapKg * 0.18;

  // 2. Urea (46% N) supplies remaining Nitrogen
  const remainingN = Math.max(0, netN - nFromDap);
  const ureaKg = Math.round(remainingN / 0.46);
  const ureaBags = Math.ceil(ureaKg / 45); // standard Indian 45kg neem-coated bag

  // 3. MOP (0-0-60 K2O) supplies all Potassium
  const mopKg = Math.round(netK / 0.60);
  const mopBags = Math.ceil(mopKg / 50);

  // Secondary & Micronutrients
  let zincSulphate: { totalKg: number; timing: string } | undefined = undefined;
  if (soil.ph !== undefined && soil.ph > 7.5) {
    zincSulphate = {
      totalKg: Math.round(10 * safeAcres),
      timing: 'Apply Zinc Sulphate 21% @ 10 kg/acre as basal dose to alkaline soil to prevent Khaira disease / zinc deficiency.',
    };
  }

  let sulfurOrGypsum: { totalKg: number; timing: string } | undefined = undefined;
  if (rdf.sulfurKgPerAcre || cropKey.includes('mustard')) {
    sulfurOrGypsum = {
      totalKg: Math.round(10 * safeAcres),
      timing: 'Apply Agricultural Sulfur 90% @ 10 kg/acre at sowing for oil content and resistance against white rust.',
    };
  }

  let fymCompostTons: number | undefined = undefined;
  if (soil.organicCarbon !== undefined && soil.organicCarbon < 0.5) {
    fymCompostTons = Math.round(4 * safeAcres * 10) / 10;
  }

  // Application Splits
  const basalUreaKg = Math.round(ureaKg * 0.33);
  const top1UreaKg = Math.round(ureaKg * 0.33);
  const top2UreaKg = Math.max(0, ureaKg - basalUreaKg - top1UreaKg);

  const applicationSchedule = [
    {
      stage: 'At sowing time',
      daysAfterSowing: 'Day 0',
      fertilizers: [
        `DAP: ${dapKg} kg (${dapBags} Bags)`,
        `MOP: ${mopKg} kg (${mopBags} Bags)`,
        `Urea: ${basalUreaKg} kg (${Math.ceil(basalUreaKg / 45)} Bags)`,
        ...(zincSulphate ? [`Zinc Sulphate: ${zincSulphate.totalKg} kg`] : []),
        ...(sulfurOrGypsum ? [`Sulfur: ${sulfurOrGypsum.totalKg} kg`] : []),
      ],
      instructionsEn: 'Put all DAP, all MOP and one-third urea in the soil rows, a little below the seed, before sowing.',
      instructionsHi: 'बुवाई के समय समस्त डीएपी, समस्त पोटाश तथा 1/3 यूरिया बीज से 4-5 सेमी नीचे कतारों में डालें।',
    },
    {
      stage: 'First urea spread (shoots coming)',
      daysAfterSowing: '21-25 days after sowing',
      fertilizers: [`Urea: ${top1UreaKg} kg (${Math.ceil(top1UreaKg / 45)} Bags)`],
      instructionsEn: 'Spread one-third urea just before first water, or in wet soil in the evening.',
      instructionsHi: 'पहली सिंचाई से ठीक पहले या शाम के समय नम खेत में 1/3 यूरिया का छिड़काव करें।',
    },
    {
      stage: 'Second urea spread (crop growing fast)',
      daysAfterSowing: '40-45 days after sowing',
      fertilizers: [`Urea: ${top2UreaKg} kg (${Math.ceil(top2UreaKg / 45)} Bags)`],
      instructionsEn: 'Spread the last one-third urea before second water.',
      instructionsHi: 'कल्ले फूटने की अंतिम अवस्था पर दूसरी सिंचाई से पूर्व बची हुई 1/3 यूरिया का छिड़काव करें।',
    },
  ];

  return {
    crop: rdf.crop,
    acreage: safeAcres,
    soilAdjustments: {
      nitrogenStatus: nStatus,
      nitrogenFactor: nFactor,
      phosphorusStatus: pStatus,
      phosphorusFactor: pFactor,
      potassiumStatus: kStatus,
      potassiumFactor: kFactor,
    },
    targetNutrientsKg: {
      netN,
      netP,
      netK,
    },
    commercialBags: {
      urea: {
        bagWeightKg: 45,
        totalKg: ureaKg,
        totalBags: ureaBags,
        perAcreKg: Math.round(ureaKg / safeAcres),
        timing: 'Give in 3 parts: at sowing, after 21 days, after 45 days',
      },
      dap: {
        bagWeightKg: 50,
        totalKg: dapKg,
        totalBags: dapBags,
        perAcreKg: Math.round(dapKg / safeAcres),
        timing: 'Give the full amount at sowing time',
      },
      mop: {
        bagWeightKg: 50,
        totalKg: mopKg,
        totalBags: mopBags,
        perAcreKg: Math.round(mopKg / safeAcres),
        timing: 'Give the full amount at sowing time',
      },
      zincSulphate,
      sulfurOrGypsum,
      fymCompostTons,
    },
    applicationSchedule,
    citation: rdf.citation,
    statutoryWarning:
      'Do not spread urea in a water-filled field or in hot midday sun. Spread it when the soil has some wetness.',
  };
}
