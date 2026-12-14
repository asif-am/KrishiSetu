import { geminiProvider } from './gemini.js';
import { localQ4Provider } from './localQ4.js';
import { hybridProvider } from './hybrid.js';
import { groqProvider } from './groq.js';
import { isCircuitOpen, recordProviderOutcome, withRequestDeadline } from './resilience.js';
import { recordOfflineFallback, recordProviderCall } from '../observability.js';
import type { AIProvider, ModelTier, ProviderRequest, ProviderResponse } from '../types.js';

const providers: Record<ModelTier, AIProvider> = {
  local: localQ4Provider,
  hybrid: hybridProvider,
  cloud: geminiProvider,
};

export function getProvider(tier: ModelTier): AIProvider {
  return providers[tier];
}

export function getProviderStatus() {
  return [
    ...Object.entries(providers).map(([tier, provider]) => ({
      tier,
      provider: provider.name,
      available: provider.isAvailable(),
      circuitOpen: isCircuitOpen(provider.name),
    })),
    { tier: 'cloud-fallback', provider: groqProvider.name, available: groqProvider.isAvailable(), circuitOpen: isCircuitOpen(groqProvider.name) },
  ];
}

function isOfflineFallback(res: ProviderResponse): boolean {
  return Boolean((res.metadata as any)?.offlineFallback);
}

export async function executeModel(tier: ModelTier, request: ProviderRequest): Promise<ProviderResponse> {
  if (tier === 'local') {
    return withRequestDeadline(async (signal) => {
      const res = await localQ4Provider.generate({ ...request, signal });
      recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
      if (isOfflineFallback(res)) recordOfflineFallback();
      return res;
    });
  }

  return withRequestDeadline(async (signal) => {
    const chain: AIProvider[] = [providers[tier], geminiProvider, groqProvider];
    const seen = new Set<string>();

    for (const provider of chain) {
      if (seen.has(provider.name)) continue;
      seen.add(provider.name);
      if (!provider.isAvailable() || isCircuitOpen(provider.name)) continue;
      if (signal.aborted) break;
      try {
        const res = await provider.generate({ ...request, signal });
        recordProviderOutcome(provider.name, true);
        recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
        return res;
      } catch (error) {
        recordProviderOutcome(provider.name, false);
        recordProviderCall(provider.name, false);
        console.warn(`[AI] ${provider.name} failed:`, error);
      }
    }

    if (localQ4Provider.isAvailable()) {
      console.info('[AI] Falling back to Local Q4 model (offline mode active).');
      const res = await localQ4Provider.generate({ ...request, signal });
      recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
      recordOfflineFallback();
      return res;
    }

    throw new Error('No AI model provider is currently available.');
  });
}

export async function executeModelStream(
  tier: ModelTier,
  request: ProviderRequest,
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<ProviderResponse> {
  if (tier === 'local') {
    if (localQ4Provider.generateStream) {
      const res = await localQ4Provider.generateStream(request, onToken, signal);
      recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
      if (isOfflineFallback(res)) recordOfflineFallback();
      return res;
    }
    const res = await localQ4Provider.generate(request);
    onToken(res.text);
    recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
    if (isOfflineFallback(res)) recordOfflineFallback();
    return res;
  }

  // Hybrid has no streaming method. Streaming therefore goes straight to
  // the cloud chain, which is also cheaper. This is intentional.
  const chain: AIProvider[] = tier === 'hybrid' ? [geminiProvider, groqProvider] : [providers[tier], geminiProvider, groqProvider];
  const seen = new Set<string>();

  for (const provider of chain) {
    if (seen.has(provider.name)) continue;
    seen.add(provider.name);
    if (!provider.isAvailable() || !provider.generateStream || isCircuitOpen(provider.name)) continue;
    try {
      const res = await provider.generateStream({ ...request, signal }, onToken, signal);
      recordProviderOutcome(provider.name, true);
      recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
      return res;
    } catch (error) {
      recordProviderOutcome(provider.name, false);
      recordProviderCall(provider.name, false);
      console.warn(`[AI] ${provider.name} stream failed:`, error);
    }
  }

  if (localQ4Provider.isAvailable()) {
    console.info('[AI] Streaming falling back to Local Q4 model.');
    const res = await localQ4Provider.generate(request);
    onToken(res.text);
    recordProviderCall(res.provider, true, res.inputTokens, res.outputTokens);
    recordOfflineFallback();
    return res;
  }

  throw new Error('No AI model provider is currently available for streaming.');
}
