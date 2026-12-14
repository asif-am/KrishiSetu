import { VoiceServiceError, type AiResult, type SttResult } from "./voiceTypes.js";

const SUPPORTED_MIME_TYPES = new Set([
  "audio/webm", "audio/ogg", "audio/mp4", "audio/m4a",
  "audio/mpeg", "audio/mp3", "audio/wav", "audio/aac",
  "audio/flac", "audio/opus",
]);

const LANGUAGE_LOCALE_MAP: Record<string, string> = { en: "en-IN", hi: "hi-IN" };
const LANGUAGE_NAME_MAP: Record<string, string> = {
  en: "English",
  "en-in": "Indian English",
  hi: "Hindi",
  "hi-in": "Hindi",
};

const SCRIPT_PATTERNS: Array<[RegExp, string]> = [
  [/[\u0900-\u097F]/, "hi"],
  [/[\u0980-\u09FF]/, "bn"],
  [/[\u0A00-\u0A7F]/, "pa"],
  [/[\u0A80-\u0AFF]/, "gu"],
  [/[\u0B80-\u0BFF]/, "ta"],
  [/[\u0C00-\u0C7F]/, "te"],
  [/[\u0C80-\u0CFF]/, "kn"],
];

const HINDI_ROMAN_KEYWORDS = new Set([
  "kya", "kaise", "kab", "kaha", "kitna", "gehu", "dhan", "fasal",
  "sinchai", "khad", "urea", "mitti", "dawai", "rog", "kisan", "namaste",
]);

export function stripBase64Prefix(value: string): string {
  const comma = value.indexOf(",");
  return comma >= 0 ? value.slice(comma + 1) : value;
}

export function isValidBase64(value: string): boolean {
  const clean = stripBase64Prefix(value).replace(/\s+/g, "");
  return clean.length > 0 && clean.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(clean);
}

export function normalizeMimeType(mimeType: string): string {
  const value = mimeType.split(";")[0].trim().toLowerCase();
  return SUPPORTED_MIME_TYPES.has(value) ? value : "audio/webm";
}

function normalizeLanguageCode(language?: string): string | undefined {
  if (!language?.trim() || language === "auto") return undefined;
  const val = language.trim();
  return val.includes("-") ? val : (LANGUAGE_LOCALE_MAP[val.toLowerCase()] ?? val);
}

function languageName(language?: string): string {
  if (!language || language === "auto") return "the language spoken by the farmer";
  return LANGUAGE_NAME_MAP[language.toLowerCase()] ?? language;
}

function detectLanguage(text: string, requested?: string): string {
  if (requested && requested !== "auto") return requested;
  for (const [pattern, code] of SCRIPT_PATTERNS) {
    if (pattern.test(text)) return code;
  }
  const words = text.toLowerCase().split(/\s+/);
  return words.some((w) => HINDI_ROMAN_KEYWORDS.has(w)) ? "hi" : "en";
}

function getGeminiConfig() {
  const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not configured.");
  return {
    apiKey,
    timeoutMs: Number(process.env.REQUEST_TIMEOUT_MS) || 15000,
    sttModel: process.env.STT_MODEL?.trim() || "gemini-2.5-flash",
    aiModel: process.env.AI_MODEL?.trim() || "gemini-2.5-flash",
  };
}

async function postGemini(model: string, payload: Record<string, unknown>, apiKey: string, timeoutMs: number) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as any;
  return { response, data };
}

export async function transcribeWithGemini(
  audioBase64: string,
  mimeType: string,
  language?: string,
): Promise<SttResult> {
  const { apiKey, timeoutMs, sttModel } = getGeminiConfig();
  const finalMimeType = normalizeMimeType(mimeType);
  const cleanBase64 = stripBase64Prefix(audioBase64).replace(/\s+/g, "");
  const audioBuffer = Buffer.from(cleanBase64, "base64");
  if (audioBuffer.length === 0) {
    throw new VoiceServiceError("The recorded audio is empty.", 400, "INVALID_AUDIO");
  }

  const promptText =
    language && language !== "auto"
      ? `Transcribe this audio in ${languageName(language)}. Return only the spoken transcription. Do not translate it, summarize it, explain it, or add commentary.`
      : "Transcribe this audio exactly. Return only the spoken transcription. Do not translate it, summarize it, explain it, or add commentary. Preserve the language spoken.";

  console.log("[VOICE/STT/GEMINI] Inline request:", {
    model: sttModel,
    mimeType: finalMimeType,
    bytes: audioBuffer.length,
    language: normalizeLanguageCode(language),
  });

  const started = performance.now();
  const { response, data } = await postGemini(
    sttModel,
    {
      contents: [
        {
          role: "user",
          parts: [{ inlineData: { mimeType: finalMimeType, data: cleanBase64 } }, { text: promptText }],
        },
      ],
    },
    apiKey,
    timeoutMs,
  );
  console.log(`[VOICE/STT/GEMINI] STT: ${Math.round(performance.now() - started)} ms`);

  if (!response.ok) {
    console.error("[VOICE/STT/GEMINI] STT failed:", { status: response.status, model: sttModel, error: data?.error });
    const message = data?.error?.message ?? `Gemini STT failed (${response.status}).`;
    throw new VoiceServiceError(message, response.status === 400 ? 400 : 502, response.status === 400 ? "INVALID_AUDIO" : "STT_PROVIDER_ERROR");
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string; audioTranscription?: { text?: string } }) => part.audioTranscription?.text ?? part.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new VoiceServiceError("Gemini STT returned no transcription.", 502, "STT_PROVIDER_ERROR");
  }
  console.log("[VOICE/STT/GEMINI] Transcript:", text);

  return {
    text,
    language: detectLanguage(text, language),
    confidence: 0.98,
    provider: "gemini",
    model: sttModel,
  };
}

export async function askGemini(text: string, language?: string): Promise<AiResult> {
  const { apiKey, timeoutMs, aiModel } = getGeminiConfig();
  const systemInstruction = [
    "You are Farm AI, a helpful agricultural assistant for Indian farmers.",
    "Answer the farmer's question clearly and practically in simple language.",
    `Respond in ${languageName(language)} whenever possible without unnecessary translation.`,
    "Do not invent pesticide dosages, medicine doses, government schemes, prices, weather conditions, or other time-sensitive facts.",
    "Provide practical step-by-step guidance for crop diseases, pests, fertilizer, irrigation, soil, and weather.",
    "Keep normal voice-assistant responses concise unless detailed information is requested.",
  ].join("\n");

  const candidateModels = [...new Set([aiModel, "gemini-3.5-flash-lite", "gemini-3.5-flash"])];
  let lastError: Error | null = null;

  for (const modelName of candidateModels) {
    try {
      const { response, data } = await postGemini(
        modelName,
        {
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: text.trim() }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 512 },
        },
        apiKey,
        timeoutMs,
      );
      if (!response.ok) throw new Error(data?.error?.message ?? `Gemini AI failed (${response.status}).`);
      const answer = data?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part.text ?? "")
        .join("")
        .trim();
      if (!answer) throw new Error("Gemini AI returned empty response.");
      return { text: answer, provider: "gemini", model: modelName };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[VOICE/AI/GEMINI] Model ${modelName} failed or high demand, trying next candidate:`, msg);
      lastError = err instanceof Error ? err : new Error(msg);
    }
  }

  throw lastError ?? new Error("All Gemini candidate models failed.");
}
