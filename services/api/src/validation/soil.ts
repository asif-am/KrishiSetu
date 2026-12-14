export type SoilInput = {
  ph?: number;
  n?: number;
  p?: number;
  k?: number;
  organicCarbon?: number;
  ec?: number;
  moisture?: number;
};

export type SoilStatus = 'very_low' | 'low' | 'optimal' | 'high' | 'very_high';

export type SoilParameterResult = {
  value: number | null;
  status: SoilStatus | 'unknown';
  label: string;
  explanation: string;
};

export type SoilHealthAnalysis = {
  score: number;
  status: 'poor' | 'fair' | 'good' | 'excellent';
  summary: string;
  parameters: {
    ph: SoilParameterResult;
    nitrogen: SoilParameterResult;
    phosphorus: SoilParameterResult;
    potassium: SoilParameterResult;
    organicCarbon: SoilParameterResult;
    ec: SoilParameterResult;
    moisture: SoilParameterResult;
  };
  recommendations: string[];
};

type RangeSpec = { veryLow: number; low: number; optimalMin: number; optimalMax: number; high: number };
type ParamKey = keyof SoilHealthAnalysis['parameters'];

interface SoilParamSpec {
  paramKey: ParamKey;
  inputKey: keyof SoilInput;
  label: string;
  ranges: RangeSpec;
  explanations: Record<SoilStatus, string>;
  recommendStatuses: SoilStatus[];
  recommendation: string;
}

const SOIL_PARAM_SPECS: SoilParamSpec[] = [
  {
    paramKey: 'ph',
    inputKey: 'ph',
    label: 'pH',
    ranges: { veryLow: 5.5, low: 6, optimalMin: 6, optimalMax: 7.5, high: 8 },
    explanations: {
      very_low: 'Soil is strongly acidic.',
      low: 'Soil is acidic and may affect nutrient availability for some crops.',
      optimal: 'pH is generally favorable for many crops.',
      high: 'Soil is moderately alkaline.',
      very_high: 'Soil is strongly alkaline and may restrict availability of some nutrients.',
    },
    recommendStatuses: ['very_low', 'low', 'very_high'],
    recommendation: 'Investigate soil pH management with a local agronomist or soil-testing laboratory.',
  },
  {
    paramKey: 'nitrogen',
    inputKey: 'n',
    label: 'Nitrogen',
    ranges: { veryLow: 140, low: 220, optimalMin: 220, optimalMax: 400, high: 560 },
    explanations: {
      very_low: 'Nitrogen availability may be insufficient for healthy crop growth.',
      low: 'Nitrogen may limit vegetative growth.',
      optimal: 'Nitrogen level is within the screening range.',
      high: 'Nitrogen level is relatively high; avoid unnecessary nitrogen application.',
      very_high: 'Nitrogen level is very high; avoid applying additional nitrogen without a crop-specific recommendation.',
    },
    recommendStatuses: ['very_low', 'low'],
    recommendation: 'Review nitrogen management and split fertilizer applications according to crop stage.',
  },
  {
    paramKey: 'phosphorus',
    inputKey: 'p',
    label: 'Phosphorus',
    ranges: { veryLow: 10, low: 25, optimalMin: 25, optimalMax: 60, high: 80 },
    explanations: {
      very_low: 'Phosphorus may significantly limit root development and crop growth.',
      low: 'Phosphorus may need attention.',
      optimal: 'Phosphorus level is within the screening range.',
      high: 'Phosphorus is relatively high; avoid unnecessary phosphorus application.',
      very_high: 'Phosphorus is very high; additional phosphorus should generally be avoided unless specifically recommended.',
    },
    recommendStatuses: ['very_low', 'low'],
    recommendation: 'Consider a soil-test-based phosphorus management plan.',
  },
  {
    paramKey: 'potassium',
    inputKey: 'k',
    label: 'Potassium',
    ranges: { veryLow: 100, low: 180, optimalMin: 180, optimalMax: 300, high: 400 },
    explanations: {
      very_low: 'Potassium may be limiting crop development.',
      low: 'Potassium may need attention.',
      optimal: 'Potassium level is within the screening range.',
      high: 'Potassium is relatively high.',
      very_high: 'Potassium is very high; avoid unnecessary potassium application.',
    },
    recommendStatuses: ['very_low', 'low'],
    recommendation: 'Review potassium availability before the next fertilizer application.',
  },
  {
    paramKey: 'organicCarbon',
    inputKey: 'organicCarbon',
    label: 'Organic Carbon',
    ranges: { veryLow: 0.3, low: 0.5, optimalMin: 0.5, optimalMax: 0.75, high: 1.0 },
    explanations: {
      very_low: 'Organic carbon is very low and soil organic matter management may be beneficial.',
      low: 'Organic carbon could be improved.',
      optimal: 'Organic carbon is within the screening range.',
      high: 'Organic carbon is relatively high.',
      very_high: 'Organic carbon is very high; interpret together with soil type and management history.',
    },
    recommendStatuses: ['very_low', 'low'],
    recommendation: 'Consider maintaining organic matter through compost, crop residues, green manure, or other suitable organic inputs.',
  },
  {
    paramKey: 'ec',
    inputKey: 'ec',
    label: 'Electrical Conductivity',
    ranges: { veryLow: 0.15, low: 0.15, optimalMin: 0.15, optimalMax: 1, high: 2 },
    explanations: {
      very_low: 'EC is low.',
      low: 'EC is relatively low.',
      optimal: 'EC is within a generally low-to-normal range.',
      high: 'Elevated EC may indicate increasing salt concentration.',
      very_high: 'High EC can indicate salinity concerns.',
    },
    recommendStatuses: ['high', 'very_high'],
    recommendation: 'Monitor salinity and irrigation-water quality if elevated EC persists.',
  },
  {
    paramKey: 'moisture',
    inputKey: 'moisture',
    label: 'Soil Moisture',
    ranges: { veryLow: 15, low: 25, optimalMin: 25, optimalMax: 60, high: 80 },
    explanations: {
      very_low: 'Soil may be too dry for many crops.',
      low: 'Soil moisture is relatively low.',
      optimal: 'Moisture is within the configured screening range.',
      high: 'Moisture is relatively high.',
      very_high: 'Very high moisture may indicate waterlogging or excessive irrigation.',
    },
    recommendStatuses: ['very_low', 'low'],
    recommendation: 'Review irrigation timing and soil-water retention.',
  },
];

const RECOMMENDATION_ORDER: ParamKey[] = [
  'phosphorus', 'nitrogen', 'potassium', 'organicCarbon', 'ph', 'ec', 'moisture',
];

const STATUS_WEIGHTS: Record<SoilStatus, number> = {
  very_low: 25,
  low: 55,
  optimal: 100,
  high: 70,
  very_high: 35,
};

const SUMMARY_BY_STATUS: Record<SoilHealthAnalysis['status'], string> = {
  excellent: 'Soil indicators are generally in a favorable range.',
  good: 'Soil is generally suitable for cultivation with some areas to monitor.',
  fair: 'Some soil indicators need attention before or during crop production.',
  poor: 'Several soil indicators require attention and should be evaluated before making major fertilizer decisions.',
};

function classify(value: number | undefined, ranges: RangeSpec): SoilStatus | 'unknown' {
  if (value == null) return 'unknown';
  if (value < ranges.veryLow) return 'very_low';
  if (value < ranges.low) return 'low';
  if (value <= ranges.optimalMax && value >= ranges.optimalMin) return 'optimal';
  if (value <= ranges.high) return 'high';
  return 'very_high';
}

/**
 * Basic physical-range validation. Agronomic interpretation is handled by analyzeSoil().
 */
export function validateSoil(input: SoilInput): string[] {
  const errors: string[] = [];

  if (input.ph != null && (input.ph < 0 || input.ph > 14)) {
    errors.push('pH must be between 0 and 14');
  }
  if (input.moisture != null && (input.moisture < 0 || input.moisture > 100)) {
    errors.push('Moisture must be between 0 and 100%');
  }

  for (const [key, value] of Object.entries(input)) {
    if (value == null || typeof value !== 'number') continue;
    if (!Number.isFinite(value)) errors.push(`${key} must be a finite number`);
    if (value < 0 && key !== 'ph') errors.push(`${key} cannot be negative`);
  }

  return [...new Set(errors)];
}

/**
 * Produces a screening soil-health assessment using broad agronomic thresholds.
 */
export function analyzeSoil(input: SoilInput): SoilHealthAnalysis {
  const parameters = {} as SoilHealthAnalysis['parameters'];
  const statusByKey = {} as Record<ParamKey, SoilStatus | 'unknown'>;
  const specByKey = {} as Record<ParamKey, SoilParamSpec>;
  const scoredStatuses: SoilStatus[] = [];

  for (const spec of SOIL_PARAM_SPECS) {
    const value = input[spec.inputKey];
    const paramStatus = classify(value, spec.ranges);
    statusByKey[spec.paramKey] = paramStatus;
    specByKey[spec.paramKey] = spec;
    if (paramStatus !== 'unknown') scoredStatuses.push(paramStatus);

    parameters[spec.paramKey] = {
      value: value ?? null,
      status: paramStatus,
      label: spec.label,
      explanation: paramStatus === 'unknown' ? `${spec.label} was not provided.` : spec.explanations[paramStatus],
    };
  }

  const rawScore = scoredStatuses.length
    ? scoredStatuses.reduce((total, s) => total + STATUS_WEIGHTS[s], 0) / scoredStatuses.length
    : 0;
  const score = Math.round(Math.max(0, Math.min(100, rawScore)));
  const status: SoilHealthAnalysis['status'] =
    score >= 85 ? 'excellent' : score >= 70 ? 'good' : score >= 50 ? 'fair' : 'poor';

  const recommendations = RECOMMENDATION_ORDER
    .filter((key) => {
      const s = statusByKey[key];
      return s !== 'unknown' && specByKey[key].recommendStatuses.includes(s);
    })
    .map((key) => specByKey[key].recommendation);

  if (!recommendations.length) {
    recommendations.push('Maintain current soil-management practices and continue periodic soil testing.');
  }

  return { score, status, summary: SUMMARY_BY_STATUS[status], parameters, recommendations };
}
