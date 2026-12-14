import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { VoiceServiceError, type SttResult } from "./voiceTypes.js";
import {
  askGemini,
  isValidBase64,
  stripBase64Prefix,
  transcribeWithGemini,
} from "./geminiVoiceClient.js";
import {
  ensureLocalVoiceEngine,
  isLocalVoiceEngineAvailable,
  resolvePythonTarget,
  synthesizeSpeechWithFallback,
} from "./ttsRunner.js";

const app = express();
const PORT = Number(process.env.PORT) || 4109;
const MAX_AUDIO_BASE64_CHARS = Number(process.env.MAX_AUDIO_BASE64_CHARS) || 10 * 1024 * 1024;
const MAX_TTS_TEXT_CHARS = Number(process.env.MAX_TTS_TEXT_CHARS) || 5000;
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS) || 15000;
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "http://localhost:5173";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GROQ_API_KEY = process.env.GROQ_API_KEY ?? "";
const GROQ_BASE_URL = process.env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1";
const GROQ_STT_MODEL = process.env.GROQ_STT_MODEL?.trim() || "whisper-large-v3-turbo";

const STT_PROVIDER = process.env.STT_PROVIDER?.trim() || "gemini";
const STT_MODEL = process.env.STT_MODEL?.trim() || "gemini-2.5-flash";
const AI_PROVIDER = process.env.AI_PROVIDER?.trim() || "gemini";
const AI_MODEL = process.env.AI_MODEL?.trim() || "gemini-2.5-flash";
const TTS_PROVIDER = process.env.TTS_PROVIDER?.trim() || "gemini";
const TTS_MODEL = process.env.TTS_MODEL?.trim() || "gemini-3.1-flash-tts-preview";
const TTS_VOICE = process.env.TTS_VOICE ?? "Kore";
const LOCAL_VOICE_URL = process.env.LOCAL_VOICE_URL ?? "http://127.0.0.1:4110";

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
const capacitorOrigins = ["https://localhost", "http://localhost", "capacitor://localhost"];
app.use(
  cors({
    origin:
      CORS_ORIGIN === "*"
        ? true
        : Array.from(
            new Set([
              ...CORS_ORIGIN.split(",").map((v) => v.trim()).filter(Boolean),
              ...capacitorOrigins,
            ]),
          ),
    credentials: true,
  }),
);
app.use(express.json({ limit: "12mb" }));

async function transcribeWithGroq(
  audioBase64: string,
  mimeType = "audio/webm",
  language = "auto",
): Promise<SttResult> {
  if (!GROQ_API_KEY.trim()) throw new Error("GROQ_API_KEY is not configured.");
  const binary = Buffer.from(audioBase64, "base64");
  const extension = mimeType.includes("wav") ? "wav" : mimeType.includes("mp4") ? "mp4" : mimeType.includes("mpeg") ? "mp3" : "webm";
  const form = new FormData();
  form.append("file", new Blob([binary], { type: mimeType }), `farm-voice.${extension}`);
  form.append("model", GROQ_STT_MODEL);
  form.append("response_format", "json");
  form.append("temperature", "0");
  if (language && language !== "auto") form.append("language", language.split("-")[0]);

  const response = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    language?: string;
    error?: { message?: string };
  };
  if (!response.ok) {
    const msg = payload.error?.message || `Groq STT HTTP ${response.status}`;
    throw new VoiceServiceError(msg, response.status === 400 ? 400 : 502, response.status === 400 ? "INVALID_AUDIO" : "STT_PROVIDER_ERROR");
  }
  return {
    text: payload.text?.trim() || "",
    provider: "groq",
    model: GROQ_STT_MODEL,
    language: payload.language || language,
    confidence: 0.9,
  };
}

async function transcribeWithLocalWhisper(audioBase64: string, language = "auto"): Promise<SttResult> {
  const res = await fetch(`${LOCAL_VOICE_URL}/stt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio: audioBase64, language }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Local Whisper STT error (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { text: string; language: string; confidence?: number; provider?: string };
  return {
    text: data.text || "",
    provider: data.provider || "whisper-base",
    model: "faster-whisper-base",
    language: data.language || language,
    confidence: data.confidence ?? 0.95,
  };
}

app.get("/health", (_req, res) => {
  const { target: pythonTarget, errors: pythonErrors } = resolvePythonTarget();
  res.json({
    ok: true,
    service: "farm-ai-voice",
    port: PORT,
    stt: {
      configured: STT_PROVIDER.length > 0 && (STT_PROVIDER !== "gemini" || GEMINI_API_KEY.length > 0),
      provider: STT_PROVIDER,
      model: STT_MODEL,
    },
    ai: {
      configured: AI_PROVIDER.length > 0 && (AI_PROVIDER !== "gemini" || GEMINI_API_KEY.length > 0),
      provider: AI_PROVIDER,
      model: AI_MODEL,
    },
    tts: {
      configured: Boolean(pythonTarget && (pythonTarget.capabilities.edge_tts || pythonTarget.capabilities.piper)),
      provider: TTS_PROVIDER,
      model: TTS_MODEL,
      voice: TTS_VOICE,
      python: pythonTarget?.executable ?? null,
      capabilities: pythonTarget?.capabilities ?? { edge_tts: false, piper: false },
      ...(pythonErrors.length > 0 && !pythonTarget ? { diagnostics: pythonErrors } : {}),
    },
  });
});

app.post("/stt", async (req, res) => {
  try {
    const { audioBase64, mimeType, language, mode } = req.body ?? {};
    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      return res.status(400).json({ error: "audioBase64 is required.", code: "INVALID_AUDIO" });
    }
    if (audioBase64.length > MAX_AUDIO_BASE64_CHARS) {
      return res.status(413).json({ error: "Audio payload exceeds maximum allowed size.", code: "INVALID_AUDIO" });
    }
    if (!isValidBase64(audioBase64)) {
      return res.status(400).json({ error: "Invalid base64 audio payload.", code: "INVALID_AUDIO" });
    }
    if (Buffer.from(stripBase64Prefix(audioBase64).replace(/\s+/g, ""), "base64").length === 0) {
      return res.status(400).json({ error: "Decoded audio payload is empty.", code: "INVALID_AUDIO" });
    }

    const mime = typeof mimeType === "string" && mimeType.trim() ? mimeType : "audio/webm";
    if (!mime.toLowerCase().startsWith("audio/")) {
      return res.status(400).json({ error: "A valid audio MIME type is required.", code: "INVALID_AUDIO" });
    }

    const requestedMode = typeof mode === "string" ? mode.trim().toLowerCase() : "online";
    if (requestedMode === "offline") {
      try {
        return res.json(await transcribeWithLocalWhisper(audioBase64, language));
      } catch (localErr) {
        const msg = localErr instanceof Error ? localErr.message : String(localErr);
        return res.status(502).json({
          error: `Offline speech recognition failed: ${msg}`,
          code: "STT_PROVIDER_ERROR",
          provider: "whisper-base",
        });
      }
    }

    const primaryProvider = STT_PROVIDER.toLowerCase();
    if (!new Set(["gemini", "groq", "local", "whisper"]).has(primaryProvider)) {
      return res.status(501).json({
        error: `STT provider "${STT_PROVIDER}" is not implemented.`,
        code: "STT_PROVIDER_NOT_IMPLEMENTED",
        provider: STT_PROVIDER,
        model: STT_MODEL,
      });
    }

    const providerErrors: Array<{ provider: string; code: string; message: string }> = [];
    const attempts: Array<{ name: string; run: () => Promise<SttResult | null> }> = [
      {
        name: "gemini",
        run: async () => {
          if (primaryProvider !== "gemini") return null;
          if (!GEMINI_API_KEY.trim()) throw new Error("GEMINI_API_KEY is not configured.");
          return transcribeWithGemini(audioBase64, mime, language);
        },
      },
      {
        name: "groq",
        run: async () => {
          if (!GROQ_API_KEY.trim()) {
            if (primaryProvider === "groq") throw new Error("GROQ_API_KEY is not configured.");
            return null;
          }
          const result = await transcribeWithGroq(audioBase64, mime, language);
          if (!result.text) throw new Error("Groq STT returned an empty transcription.");
          return result;
        },
      },
      {
        name: "whisper-base",
        run: async () => {
          if (!(await isLocalVoiceEngineAvailable())) {
            throw new Error(`Local voice engine unavailable at ${LOCAL_VOICE_URL}.`);
          }
          return transcribeWithLocalWhisper(audioBase64, language);
        },
      },
    ];

    for (const attempt of attempts) {
      try {
        const result = await attempt.run();
        if (result) return res.json(result);
      } catch (err) {
        const code = err instanceof VoiceServiceError ? err.code : "STT_PROVIDER_ERROR";
        const message = err instanceof Error ? err.message : String(err);
        providerErrors.push({ provider: attempt.name, code, message });
        console.warn(`[VOICE/STT] ${attempt.name} STT failed:`, message);
      }
    }

    const clientAudioErr = providerErrors.find((e) => e.code === "INVALID_AUDIO");
    if (clientAudioErr) {
      return res.status(400).json({
        error: clientAudioErr.message,
        code: "INVALID_AUDIO",
        provider: STT_PROVIDER,
        model: STT_MODEL,
        details: providerErrors,
      });
    }

    return res.status(502).json({
      error: `Speech recognition failed: ${providerErrors[0]?.message || "No STT providers succeeded."}`,
      code: "STT_PROVIDER_ERROR",
      provider: STT_PROVIDER,
      model: STT_MODEL,
      details: providerErrors,
    });
  } catch (error) {
    console.error("[VOICE/STT]", error);
    const status = error instanceof VoiceServiceError ? error.statusCode : 502;
    const code = error instanceof VoiceServiceError ? error.code : "STT_PROVIDER_ERROR";
    return res.status(status).json({ error: error instanceof Error ? error.message : "Speech recognition failed.", code });
  }
});

app.post("/ask", async (req, res) => {
  try {
    const { text, language } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "text is required." });
    }
    if (text.length > MAX_TTS_TEXT_CHARS) {
      return res.status(400).json({ error: "text is too long." });
    }
    if (AI_PROVIDER === "gemini") {
      return res.json(await askGemini(text, language));
    }
    return res.status(501).json({
      error: `AI provider "${AI_PROVIDER}" is not implemented.`,
      provider: AI_PROVIDER,
      model: AI_MODEL,
    });
  } catch (error) {
    console.error("[VOICE/AI]", error);
    return res.status(502).json({ error: "AI request failed." });
  }
});

app.post("/tts", async (req, res) => {
  try {
    const { text, language, mode } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "text is required.", code: "INVALID_TTS_INPUT" });
    }
    if (text.length > MAX_TTS_TEXT_CHARS) {
      return res.status(400).json({ error: "text is too long.", code: "INVALID_TTS_INPUT" });
    }

    const requestedLanguage = typeof language === "string" && language.trim() ? language.trim() : "en";
    const requestedMode = typeof mode === "string" && mode.trim().toLowerCase() === "offline" ? "offline" : "online";
    return res.json(await synthesizeSpeechWithFallback(text.trim(), requestedLanguage, requestedMode));
  } catch (error) {
    console.error("[VOICE/TTS]", error);
    const status = error instanceof VoiceServiceError ? error.statusCode : 503;
    const code = error instanceof VoiceServiceError ? error.code : "TTS_UNAVAILABLE";
    const diagnostics = error instanceof VoiceServiceError ? error.diagnostics : undefined;
    return res.status(status).json({
      error: error instanceof Error ? error.message : "Text-to-speech failed.",
      code,
      provider: TTS_PROVIDER,
      ...(diagnostics ? { diagnostics } : {}),
    });
  }
});

app.listen(PORT, () => {
  console.log(`[VOICE] Voice service running on http://localhost:${PORT}`);
  console.log(`[VOICE] STT: ${STT_PROVIDER}/${STT_MODEL} | AI: ${AI_PROVIDER}/${AI_MODEL} | TTS: ${TTS_PROVIDER}/${TTS_MODEL} (${TTS_VOICE})`);
  ensureLocalVoiceEngine();
});
