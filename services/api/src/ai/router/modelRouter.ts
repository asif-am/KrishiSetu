import type { Intent, ModelSelection } from '../types.js';

interface RouterInput {
  intent: Intent;
  requiresVision: boolean;
  requiresFarmData: boolean;
  requiresRag: boolean;
  messageLength: number;
}

const HYBRID_INTENTS = new Set<Intent>([
  'crop_advice', 'fertilizer_advice', 'soil_analysis', 'pest_control', 'irrigation', 'disease_detection',
]);

export function selectModel({ intent, requiresVision, requiresFarmData, requiresRag, messageLength }: RouterInput): ModelSelection {
  if (intent === 'location_query' || intent === 'general_question') {
    return { tier: 'local', reason: 'Simple personal or greeting question; the saved profile and rules can answer it.' };
  }
  if (requiresVision) {
    return { tier: 'cloud', reason: 'Image understanding requires a multimodal model.' };
  }
  if (requiresRag && requiresFarmData && HYBRID_INTENTS.has(intent)) {
    return { tier: 'hybrid', reason: 'The request combines agricultural knowledge with personal farm data.' };
  }
  if (!requiresRag && !requiresFarmData && messageLength <= 300) {
    return { tier: 'local', reason: 'The request is simple enough for the local model.' };
  }
  return { tier: 'cloud', reason: 'The request requires general-purpose reasoning or knowledge.' };
}
