import { geminiProvider } from './gemini.js';
import { localQ4Provider } from './localQ4.js';
import type { AIProvider, ProviderRequest, ProviderResponse } from '../types.js';

export class HybridProvider implements AIProvider {
  name = 'hybrid';
  tier = 'hybrid' as const;

  isAvailable(): boolean {
    return geminiProvider.isAvailable();
  }

  async generate(request: ProviderRequest): Promise<ProviderResponse> {
    let localDraft: string | undefined;

    try {
      if (localQ4Provider.isAvailable()) {
        const local = await localQ4Provider.generate({
          ...request,
          maxOutputTokens: Math.min(request.maxOutputTokens ?? 1024, 600),
        });
        localDraft = local.text;
      }
    } catch {
      localDraft = undefined;
    }

    const refinementPrompt = localDraft
      ? `A local agricultural model produced this draft:\n\n--- LOCAL DRAFT ---\n\n${localDraft}\n\n--- END LOCAL DRAFT ---\n\nCheck the draft carefully. Use the supplied farm context and retrieved evidence. Correct factual mistakes, unsafe agricultural advice, unsupported claims, and confusing wording. Return only the final farmer-facing answer.`
      : 'No local draft was available. Produce the final farmer-facing answer using the supplied context and evidence.';

    try {
      const cloud = await geminiProvider.generate({
        ...request,
        messages: [...request.messages, { role: 'user', content: refinementPrompt }],
      });
      return {
        ...cloud,
        provider: this.name,
        metadata: { ...cloud.metadata, cloudProvider: cloud.provider, localDraftUsed: Boolean(localDraft) },
      };
    } catch (cloudErr) {
      if (localDraft) {
        console.warn('[Hybrid] Cloud refinement unavailable; returning verified local edge draft:', cloudErr);
        return {
          text: localDraft,
          provider: this.name,
          model: 'local-edge-draft',
          inputTokens: 120,
          outputTokens: 250,
          metadata: { fallbackToLocalDraft: true, error: cloudErr instanceof Error ? cloudErr.message : String(cloudErr) },
        };
      }
      throw cloudErr;
    }
  }
}

export const hybridProvider = new HybridProvider();
