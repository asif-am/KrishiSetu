export type SupportedLanguage = 'en' | 'hi';

export type InputMode =
  | 'text'
  | 'voice'
  | 'image';

export type Intent =
  | 'general_question'
  | 'crop_advice'
  | 'disease_detection'
  | 'soil_analysis'
  | 'fertilizer_advice'
  | 'irrigation'
  | 'weather'
  | 'pest_control'
  | 'market_price'
  | 'farm_management'
  | 'location_query'
  | 'emergency'
  | 'unknown';

export type ModelTier =
  | 'local'
  | 'hybrid'
  | 'cloud';

export type MessageRole =
  | 'system'
  | 'user'
  | 'assistant';

export interface AIMessage {
  role: MessageRole;
  content: string;
}

export interface VisionInput {
  mimeType: string;
  data: string;
  filename?: string;
}

export interface AssistantRequest {
  message: string;

  language?: SupportedLanguage;

  inputMode?: InputMode;

  image?: VisionInput;

  farmId?: string;

  fieldId?: string;

  /** Crop picked by the farmer on screen. Answers focus on this crop. */
  cropId?: string;

  farmerId?: string;

  ownerId?: string;

  conversationId?: string;

  conversation?: AIMessage[];

  preferredModel?: ModelTier;

  /** Client-supplied context is advisory only. The server re-reads the farm
   *  from the database and never trusts these values as facts. */
  farmContext?: Record<string, any>;

  /** True when the farmer confirmed a proposed data change from chat. */
  confirmAction?: boolean;
}

export interface LanguageResult {
  language: SupportedLanguage;
  confidence: number;
  originalText: string;
  normalizedText: string;
}

export interface IntentResult {
  intent: Intent;
  confidence: number;
  requiresVision: boolean;
  requiresFarmData: boolean;
  requiresRag: boolean;
}

export interface FarmContext {
  farm: Record<string, unknown> | null;
  fields: Record<string, unknown>[];
  crops: Record<string, unknown>[];
  soilTests: Record<string, unknown>[];
  activities?: Record<string, unknown>[];
  openRecommendations?: Record<string, unknown>[];
}

export interface RagSource {
  id: string;
  title: string;
  source: string;
  content: string;

  score?: number;
  url?: string;
  state?: string;
  crop?: string;
  language?: string;
  publishedAt?: string;
}

export interface VisionResult {
  success: boolean;

  crop?: string;

  cropHi?: string;

  disease?: string;

  diseaseHi?: string;

  scientificName?: string;

  pathogenType?: string;

  severity?: string;

  confidence?: number;

  symptoms?: string[];

  observations?: string[];

  recommendation?: string;

  diagnosisRecordId?: string;

  raw?: unknown;
}

export interface SafetyResult {
  allowed: boolean;

  riskLevel:
    | 'low'
    | 'medium'
    | 'high';

  warnings: string[];
}

export interface ModelSelection {
  tier: ModelTier;
  reason: string;
}

export interface ProviderRequest {
  systemPrompt: string;

  messages: AIMessage[];

  temperature?: number;

  maxOutputTokens?: number;

  image?: VisionInput;

  language?: SupportedLanguage;

  farmContext?: Record<string, any>;

  /** Aborts the provider call when the shared request deadline passes. */
  signal?: AbortSignal;
}

export interface ProviderResponse {
  text: string;

  provider: string;

  model: string;

  inputTokens?: number;

  outputTokens?: number;

  metadata?: Record<string, unknown>;
}

export interface AIProvider {
  name: string;

  tier: ModelTier;

  isAvailable(): boolean;

  generate(
    request: ProviderRequest,
  ): Promise<ProviderResponse>;

  generateStream?(
    request: ProviderRequest,
    onToken: (token: string) => void,
    signal?: AbortSignal,
  ): Promise<ProviderResponse>;
}

/** A chat change that must wait for the farmer to confirm before it writes. */
export interface ProposedFarmAction {
  actionType: string;
  label: string;
  payload: Record<string, unknown>;
}

export interface AssistantResponse {
  answer: string;

  language: SupportedLanguage;

  intent: Intent;

  intentConfidence: number;

  model: ModelSelection;

  provider: string;

  safety: SafetyResult;

  sources: RagSource[];

  vision?: VisionResult;

  actions: Array<{
    type: string;
    label: string;
    payload?: Record<string, unknown>;
  }>;

  /** Set when a data change needs farmer confirmation. Nothing was written. */
  proposedAction?: ProposedFarmAction;

  metadata?: Record<string, unknown>;
}