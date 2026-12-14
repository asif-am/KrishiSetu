import type { AIMessage, AIProvider, ProviderRequest, ProviderResponse } from '../types.js';

const GROQ_BASE_URL = process.env.GROQ_BASE_URL?.trim() || 'https://api.groq.com/openai/v1';
const configuredGroqModel = process.env.GROQ_MODEL?.trim();
const GROQ_MODEL = (configuredGroqModel && !configuredGroqModel.includes('prompt-guard') && !configuredGroqModel.includes('llama-3.3-70b-versatile'))
  ? configuredGroqModel
  : 'qwen/qwen3.8-27b';
const TIMEOUT_MS = Number(process.env.GROQ_TIMEOUT_MS ?? process.env.CLOUD_MODEL_TIMEOUT_MS ?? 12000);

interface GroqResponse {
  id?: string;
  model?: string;
  choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  error?: { message?: string };
}

function convertMessages(messages: AIMessage[], systemPrompt: string) {
  return [
    { role: 'system', content: systemPrompt },
    ...messages
      .filter((m) => m.role !== 'system' && m.content?.trim())
      .map((m) => ({ role: m.role, content: m.content })),
  ];
}

export class GroqProvider implements AIProvider {
  name = 'groq';
  tier = 'cloud' as const;

  isAvailable(): boolean {
    return Boolean(process.env.GROQ_API_KEY?.trim());
  }

  async generate(request: ProviderRequest): Promise<ProviderResponse> {
    if (request.image) {
      throw new Error('Groq fallback does not support vision requests in this pipeline.');
    }
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');

    const candidateModels = [GROQ_MODEL, 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b'].filter((v, i, a) => a.indexOf(v) === i);
    let lastError: Error | null = null;

    for (const model of candidateModels) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            messages: convertMessages(request.messages, request.systemPrompt),
            temperature: Math.max(0.01, Math.min(2, request.temperature ?? 0.2)),
            max_tokens: request.maxOutputTokens ?? 1024,
          }),
        });
        const payload = (await response.json()) as GroqResponse;
        if (!response.ok) {
          throw new Error(payload.error?.message || `Groq HTTP ${response.status}`);
        }
        const text = payload.choices?.[0]?.message?.content?.trim() ?? '';
        if (!text) throw new Error('Groq returned an empty response.');
        return {
          text,
          provider: this.name,
          model: payload.model || model,
          inputTokens: payload.usage?.prompt_tokens,
          outputTokens: payload.usage?.completion_tokens,
          metadata: { finishReason: payload.choices?.[0]?.finish_reason, totalTokens: payload.usage?.total_tokens },
        };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError ?? new Error('All Groq candidate models failed.');
  }

  async generateStream(request: ProviderRequest, onToken: (token: string) => void, signal?: AbortSignal): Promise<ProviderResponse> {
    if (request.image) throw new Error('Groq fallback does not support vision streaming.');
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');

    const candidateModels = [GROQ_MODEL, 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b'].filter((v, i, a) => a.indexOf(v) === i);
    let lastError: Error | null = null;

    for (const model of candidateModels) {
      if (signal?.aborted) throw new Error('Stream request was aborted.');

      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort, { once: true });
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, Accept: 'text/event-stream' },
          signal: controller.signal,
          body: JSON.stringify({
            model,
            messages: convertMessages(request.messages, request.systemPrompt),
            temperature: Math.max(0.01, Math.min(2, request.temperature ?? 0.2)),
            max_tokens: request.maxOutputTokens ?? 1024,
            stream: true,
          }),
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as GroqResponse;
          throw new Error(payload.error?.message || `Groq HTTP ${response.status}`);
        }
        if (!response.body) throw new Error('Groq stream body is empty.');

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let activeModel = model;
        let finishReason: string | undefined;

        const consume = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) return;
          const data = trimmed.slice(5).trim();
          if (!data || data === '[DONE]') return;
          try {
            const event = JSON.parse(data) as {
              model?: string;
              choices?: Array<{ delta?: { content?: string }; finish_reason?: string }>;
            };
            if (event.model) activeModel = event.model;
            const token = event.choices?.[0]?.delta?.content ?? '';
            if (token) { fullText += token; onToken(token); }
            finishReason = event.choices?.[0]?.finish_reason ?? finishReason;
          } catch { /* ignore malformed SSE frame */ }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) consume(line);
        }
        if (buffer) consume(buffer);
        if (!fullText.trim()) throw new Error('Groq returned an empty streaming response.');
        return { text: fullText.trim(), provider: this.name, model: activeModel, metadata: { finishReason } };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError ?? new Error('All Groq streaming candidate models failed.');
  }
}

export const groqProvider = new GroqProvider();
