import './loadEnv.js';

function optional(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function required(
  name: string,
  fallback?: string,
): string {
  const value = optional(name);

  if (value) {
    return value;
  }

  if (fallback !== undefined) {
    return fallback;
  }

  throw new Error(
    `[ENV] Missing required environment variable: ${name}`,
  );
}

function number(
  name: string,
  fallback: number,
): number {
  const value = optional(name);

  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    throw new Error(
      `[ENV] ${name} must be a valid number`,
    );
  }

  return parsed;
}

/**
 * Port numbers must be 1-65535. A value like "0" (a random port) or an empty
 * string would make the API listen on a port that no screen can reach, so it
 * falls back to the default instead.
 */
function portNumber(name: string, fallback: number): number {
  const raw = optional(name);
  if (!raw) {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    console.warn(`[ENV] Ignoring ${name}="${raw}" (must be 1-65535). Using ${fallback}.`);
    return fallback;
  }

  return parsed;
}

export const env = {
  nodeEnv: required(
    'NODE_ENV',
    'development',
  ),

  port: portNumber('PORT', 4000),

  mongoUri: optional('MONGODB_URI'),

  corsOrigin: required(
    'CORS_ORIGIN',
    'http://localhost:5173',
  ),

  authRequired: process.env.AUTH_REQUIRED === 'true' || process.env.NODE_ENV === 'production',
  authSecret: optional('AUTH_SECRET'),
  authTokenTtlSeconds: number('AUTH_TOKEN_TTL_SECONDS', 604800),

  /*
   * ========================================================
   * CLOUD MODEL
   * ========================================================
   */

  geminiApiKey: optional('GEMINI_API_KEY'),

  geminiModel: required(
    'GEMINI_MODEL',
    'gemini-2.5-flash',
  ),

  geminiBaseUrl: required(
    'GEMINI_BASE_URL',
    'https://generativelanguage.googleapis.com/v1beta',
  ),

  /*
   * ========================================================
   * LOCAL Q4 MODEL
   *
   * Compatible with an Ollama-style HTTP endpoint.
   * This allows us to later run a quantized local model
   * without changing the orchestration layer.
   * ========================================================
   */

  localModelUrl: required(
    'LOCAL_MODEL_URL',
    'http://127.0.0.1:11434',
  ),

  localModelName: required(
    'LOCAL_MODEL_NAME',
    'farm-ai-q4',
  ),

  localModelTimeoutMs: number(
    'LOCAL_MODEL_TIMEOUT_MS',
    15000,
  ),

  cloudModelTimeoutMs: number(
    'CLOUD_MODEL_TIMEOUT_MS',
    30000,
  ),

  /*
   * ========================================================
   * MODEL BEHAVIOUR
   * ========================================================
   */

  aiTemperature: number(
    'AI_TEMPERATURE',
    0.2,
  ),

  aiMaxOutputTokens: number(
    'AI_MAX_OUTPUT_TOKENS',
    1024,
  ),

  /*
   * ========================================================
   * EXISTING INTEGRATIONS
   * ========================================================
   */

  groqApiKey: optional('GROQ_API_KEY'),

  openWeatherApiKey: optional(
    'OPENWEATHER_API_KEY',
  ),
} as const;

export type AppEnv = typeof env;