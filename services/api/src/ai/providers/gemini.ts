import type {
  AIMessage,
  AIProvider,
  ProviderRequest,
  ProviderResponse,
} from '../types.js';

const GEMINI_BASE_URL =
  process.env.GEMINI_BASE_URL?.trim() ||
  'https://generativelanguage.googleapis.com/v1beta';

const configuredGeminiModel = process.env.GEMINI_MODEL?.trim();
const GEMINI_MODEL = configuredGeminiModel || 'gemini-3.5-flash';

const TIMEOUT_MS =
  Number(
    process.env.GEMINI_TIMEOUT_MS ??
      process.env.CLOUD_MODEL_TIMEOUT_MS ??
      8000,
  );

interface GeminiPart {
  text?: string;

  inlineData?: {
    mimeType: string;
    data: string;
  };
}

interface GeminiContent {
  role: 'user' | 'model';

  parts: GeminiPart[];
}

interface GeminiPayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };

    finishReason?: string;
  }>;

  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };

  error?: {
    message?: string;
  };
}

function convertMessages(
  messages: AIMessage[],
): GeminiContent[] {
  const nonSystem = messages.filter(
    (message) =>
      message.role !== 'system' &&
      Boolean(message.content && message.content.trim().length > 0),
  );

  // Gemini API requires the first turn to be from 'user'. Drop any leading assistant/model greeting.
  const firstUserIdx = nonSystem.findIndex((m) => m.role === 'user');
  const validTurns = firstUserIdx >= 0 ? nonSystem.slice(firstUserIdx) : nonSystem;

  const result: GeminiContent[] = [];
  for (const turn of validTurns) {
    const role: 'user' | 'model' = turn.role === 'assistant' ? 'model' : 'user';
    const last = result[result.length - 1];
    if (last && last.role === role) {
      last.parts.push({
        text: turn.content,
      });
    } else {
      result.push({
        role,
        parts: [
          {
            text: turn.content,
          },
        ],
      });
    }
  }

  if (result.length === 0) {
    result.push({
      role: 'user',
      parts: [
        {
          text: 'Hello',
        },
      ],
    });
  }

  return result;
}

/*
 * A retired model name answers 404 on every call. Remember it for the life of
 * the process so the next request does not pay for the failed call again.
 */
const unavailableModels = new Set<string>();

function isRetiredModel(status: number, message: string): boolean {
  return status === 404 || /no longer available|not found/i.test(message);
}

function candidateModels(): string[] {
  const all = [GEMINI_MODEL, 'gemini-3.5-flash-lite'].filter((v, i, a) => a.indexOf(v) === i);
  const live = all.filter((model) => !unavailableModels.has(model));
  return (live.length > 0 ? live : all).slice(0, 2);
}

/** One request body for both the plain and the streaming call. */
function requestBody(request: ProviderRequest) {
  return {
    systemInstruction: { parts: [{ text: request.systemPrompt }] },
    contents: contentsWithImage(request),
    generationConfig: {
      temperature: request.temperature ?? 0.2,
      maxOutputTokens: request.maxOutputTokens ?? 1024,
    },
  };
}

function contentsWithImage(request: ProviderRequest): GeminiContent[] {
  const contents = convertMessages(request.messages);
  if (!request.image) return contents;
  let target = [...contents].reverse().find((m) => m.role === 'user');
  if (!target) {
    target = { role: 'user', parts: [] };
    contents.push(target);
  }
  target.parts.push({
    inlineData: { mimeType: request.image.mimeType, data: request.image.data },
  });
  return contents;
}

export class GeminiProvider
  implements AIProvider
{
  name = 'gemini';

  tier = 'cloud' as const;

  isAvailable(): boolean {
    return Boolean(
      process.env.GEMINI_API_KEY?.trim(),
    );
  }

  async generate(
    request: ProviderRequest,
  ): Promise<ProviderResponse> {
    const apiKey =
      process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured.',
      );
    }

    const models = candidateModels();

    let lastError: Error | null = null;

    for (const currentModel of models) {
      const url =
        `${GEMINI_BASE_URL}/models/` +
        `${encodeURIComponent(currentModel)}` +
        `:generateContent?key=` +
        encodeURIComponent(apiKey);

      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        TIMEOUT_MS,
      );

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify({
            ...requestBody(request),
          }),
        });

        const payload = (await response.json()) as GeminiPayload;

        if (!response.ok) {
          const message = payload.error?.message || `Gemini HTTP ${response.status}`;
          if (isRetiredModel(response.status, message)) unavailableModels.add(currentModel);
          throw new Error(message);
        }

        const text =
          payload.candidates?.[0]?.content?.parts
            ?.map((part) => part.text ?? '')
            .join('')
            .trim() ?? '';

        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }

        return {
          text,
          provider: this.name,
          model: currentModel,
          inputTokens: payload.usageMetadata?.promptTokenCount,
          outputTokens: payload.usageMetadata?.candidatesTokenCount,
          metadata: {
            finishReason: payload.candidates?.[0]?.finishReason,
            totalTokens: payload.usageMetadata?.totalTokenCount,
          },
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`[AI/Gemini] Model ${currentModel} error, trying next candidate:`, lastError.message);
      } finally {
        clearTimeout(timeout);
      }
    }

    throw lastError ?? new Error('All Gemini candidate models failed.');
  }

  async generateStream(
    request: ProviderRequest,
    onToken: (token: string) => void,
    signal?: AbortSignal,
  ): Promise<ProviderResponse> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured.');
    }

    const models = candidateModels();

    let lastError: Error | null = null;

    for (const currentModel of models) {
      if (signal?.aborted) {
        throw new Error('Stream request was aborted.');
      }

      const url =
        `${GEMINI_BASE_URL}/models/` +
        `${encodeURIComponent(currentModel)}` +
        `:streamGenerateContent?alt=sse&key=` +
        encodeURIComponent(apiKey);

      const controller = new AbortController();
      const abortHandler = () => controller.abort();
      if (signal) {
        signal.addEventListener('abort', abortHandler, { once: true });
      }
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
          body: JSON.stringify(requestBody(request)),
        });

        if (!response.ok) {
          const errText = await response.text();
          if (isRetiredModel(response.status, errText)) unavailableModels.add(currentModel);
          throw new Error(`Gemini stream HTTP ${response.status}: ${errText.slice(0, 150)}`);
        }

        if (!response.body) {
          throw new Error('Response body is null');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';
        let lineBuffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split('\n');
          lineBuffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith('data: ')) continue;
            const dataStr = line.slice(6).trim();
            if (dataStr === '[DONE]') continue;

            try {
              const parsed = JSON.parse(dataStr) as GeminiPayload;
              const delta =
                parsed.candidates?.[0]?.content?.parts
                  ?.map((part) => part.text ?? '')
                  .join('') ?? '';

              if (delta) {
                fullText += delta;
                onToken(delta);
              }
            } catch {
              // ignore partial line parse errors
            }
          }
        }

        if (lineBuffer.trim().startsWith('data: ')) {
          try {
            const parsed = JSON.parse(lineBuffer.trim().slice(6)) as GeminiPayload;
            const delta =
              parsed.candidates?.[0]?.content?.parts
                ?.map((part) => part.text ?? '')
                .join('') ?? '';
            if (delta) {
              fullText += delta;
              onToken(delta);
            }
          } catch {}
        }

        if (!fullText.trim()) {
          throw new Error('Gemini streaming returned an empty response.');
        }

        return {
          text: fullText.trim(),
          provider: this.name,
          model: currentModel,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`[AI/Gemini/Stream] Model ${currentModel} error, trying next candidate:`, lastError.message);
      } finally {
        clearTimeout(timeout);
        if (signal) {
          signal.removeEventListener('abort', abortHandler);
        }
      }
    }

    throw lastError ?? new Error('All Gemini candidate streaming models failed.');
  }
}

export const geminiProvider =
  new GeminiProvider();