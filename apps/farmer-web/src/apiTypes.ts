import type { Farm, Field, Crop, SoilTest, CommunityPost, CommunityComment, CommunityCategory, UserProfile, FarmerProfile } from "../../../shared/types";
export type { Farm, Field, Crop, SoilTest, CommunityPost, CommunityComment, CommunityCategory, UserProfile, FarmerProfile };

export type SpraySafetyStatus = 'SAFE' | 'CAUTION' | 'UNSAFE';

export interface SprayDecisionResult {
  overallStatus: SpraySafetyStatus;
  feasibilityScore: number;
  badgeEn: string;
  badgeHi: string;
  advisoryEn: string;
  advisoryHi: string;
  windFactor: {
    value: number;
    unit: string;
    status: 'optimal' | 'marginal' | 'hazardous';
    summaryEn: string;
    summaryHi: string;
  };
  rainFactor: {
    value: number;
    unit: string;
    status: 'optimal' | 'marginal' | 'hazardous';
    summaryEn: string;
    summaryHi: string;
  };
  tempFactor: {
    value: number;
    unit: string;
    status: 'optimal' | 'marginal' | 'hazardous';
    summaryEn: string;
    summaryHi: string;
  };
  humidityFactor: {
    value: number;
    unit: string;
    fungalRisk: 'low' | 'moderate' | 'high';
    warningEn: string;
    warningHi: string;
  };
  recommendedNozzle: string;
  recommendedSprayTimingEn: string;
  recommendedSprayTimingHi: string;
  statutoryChecklist: string[];
  hourlyWindows: Array<{
    timeStr: string;
    epoch: number;
    temp: number;
    windSpeed: number;
    rainProb: number;
    status: SpraySafetyStatus;
    labelEn: string;
    labelHi: string;
  }>;
  timestamp: string;
}

export type FertilizerPrescriptionResult = {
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
};

export type SoilOcrResult = {
  ph: number;
  ec: number;
  organicCarbon: number;
  n: number;
  p: number;
  k: number;
  sulphur?: number;
  zinc?: number;
  confidence: number;
  summary: string;
  recommendations: string[];
};

export type ModelMode =
  | "local"
  | "hybrid"
  | "cloud";

export type AIRequest = {
  text: string;
  language: string;
  farmId?: string;
  fieldId?: string;
  cropId?: string;
  hasImage?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
  preferredModelMode?: ModelMode;
  conversation?: Array<{
    role: "user" | "assistant" | "system";
    content: string;
  }>;
  farmContext?: Record<string, any>;
  confirmAction?: boolean;
};

export type AIResponse = {
  answer: string;
  language: string;
  intent: string;

  model: {
    mode: ModelMode;
    name: string;
  };

  safety: {
    level: "safe" | "caution" | "high";
    warnings: string[];
    requiresHumanReview: boolean;
  };

  context: {
    farmLoaded: boolean;
    fieldCount: number;
    cropCount: number;
    soilTestCount: number;
  };

  sources: string[];
  pipeline: string[];
  proposedAction?: { type?: string; actionType?: string; label?: string; payload?: Record<string, unknown> } | null;
  actions?: Array<{ type: string; label: string; payload?: Record<string, unknown> }>;
  reply?: string;
  intentConfidence?: number;
  provider?: string;
  [key: string]: unknown;
};

export type MandiRate = {
  id: string;
  commodity: string;
  hindiName: string;
  icon: string;
  category: 'cereals' | 'vegetables' | 'oilseeds' | 'spices' | 'pulses' | 'cash';
  mandi: string;
  district: string;
  state: string;
  variety: string;
  modalPricePerQtl: number;
  modalPricePerKg: number;
  minPricePerQtl: number;
  maxPricePerQtl: number;
  trendPct: number;
  isUp: boolean;
  arrivalQtl: number;
  arrivalDate: string;
  source: string;
  msp?: number;
  mspStatus?: 'ABOVE_MSP' | 'BELOW_MSP' | 'NEAR_MSP' | 'NOT_APPLICABLE';
  mspDiff?: number;
  procurementAdvisory?: string;
  isHighVolatility?: boolean;
};

/** A dated piece of advice the farmer can mark done. */
export type FarmReminder = {
  id: string;
  farmId?: string;
  fieldId?: string;
  cropId?: string;
  title: string;
  /** YYYY-MM-DD. The day the work is due. */
  dueOn: string;
  status: 'open' | 'done' | string;
  source?: string;
  doneAt?: string | null;
  createdAt?: string;
};

/** Says whether the mandi prices are live Government data or sample rows. */
export type MarketFeedStatus = {
  mode: 'live' | 'sample';
  source: string;
  fetchedAt: string | null;
  note?: string;
};

export type AIFarmAlert = {
  id: string;
  type: 'alert' | 'reminder';
  category: 'weather' | 'pest' | 'fertilizer' | 'market' | 'irrigation';
  icon: string;
  title: string;
  desc: string;
  badge: string;
  color: string;
  priority: 'high' | 'medium' | 'info';
  timestamp: string;
  tier?: 'act_now' | 'plan_today' | 'info';
  alertId?: string;
  read?: boolean;
  dismissed?: boolean;
  action?: {
    type: 'ask_ai' | 'open_fertilizer' | 'open_market' | 'open_soil' | 'open_weather';
    label: string;
    query?: string;
  };
};

export type StoredNotification = {
  id: string;
  alertId?: string;
  type?: string;
  category?: string;
  priority?: string;
  title?: string;
  desc?: string;
  payload?: AIFarmAlert;
  readAt?: string | null;
  dismissedAt?: string | null;
  dedupeKey?: string;
  generatedForDate?: string;
};

export type STTResponse = {
  text: string;
  language: string;
  confidence?: number | null;
  provider?: string;
  model?: string;
};

export type TTSResponse = {
  audioBase64: string;
  mimeType: string;
  language: string;
  voice: string;
  provider?: string;
  model?: string;
};
