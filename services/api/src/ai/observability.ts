/**
 * Lightweight in-process AI observability.
 *
 * Records per-stage timing, provider outcomes, token use and an estimated
 * cost for every request. No external service is required. The snapshot is
 * exposed on GET /assistant/status so latency, failure and cost questions
 * can be answered from data instead of guesses.
 *
 * Cost figures are rough list-price estimates per 1M tokens and exist only
 * for trend tracking. They are not billing records.
 */

export interface StageTimings {
  dbContextMs: number;
  weatherMs: number;
  ragMs: number;
  visionMs: number;
  modelMs: number;
  totalMs: number;
}

export interface AiMetricsSnapshot {
  requests: number;
  safetyBlocks: number;
  offlineFallbacks: number;
  actionProposals: number;
  actionExecutions: number;
  byProvider: Record<string, { calls: number; failures: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number }>;
  byIntent: Record<string, number>;
  stageTotalsMs: Record<keyof StageTimings, number>;
  uptimeSeconds: number;
}

const STARTED_AT = Date.now();

const RATES_PER_1M: Record<string, { input: number; output: number }> = {
  gemini: { input: 0.3, output: 2.5 },
  groq: { input: 0.25, output: 1.0 },
  hybrid: { input: 0.3, output: 2.5 },
  'local-q4': { input: 0, output: 0 },
};

function emptyProvider() {
  return { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 };
}

const metrics = {
  requests: 0,
  safetyBlocks: 0,
  offlineFallbacks: 0,
  actionProposals: 0,
  actionExecutions: 0,
  byProvider: {} as AiMetricsSnapshot['byProvider'],
  byIntent: {} as Record<string, number>,
  stageTotalsMs: { dbContextMs: 0, weatherMs: 0, ragMs: 0, visionMs: 0, modelMs: 0, totalMs: 0 } as Record<keyof StageTimings, number>,
};

export function estimateCostUsd(provider: string, inputTokens = 0, outputTokens = 0): number {
  const base = provider.startsWith('gemini') || provider === 'gemini' ? RATES_PER_1M.gemini
    : provider.includes('groq') ? RATES_PER_1M.groq
    : provider.includes('hybrid') ? RATES_PER_1M.hybrid
    : RATES_PER_1M['local-q4'];
  if (!base) return 0;
  return Number(((inputTokens / 1_000_000) * base.input + (outputTokens / 1_000_000) * base.output).toFixed(6));
}

export function recordRequest(intent: string): void {
  metrics.requests += 1;
  metrics.byIntent[intent] = (metrics.byIntent[intent] ?? 0) + 1;
}

export function recordSafetyBlock(): void { metrics.safetyBlocks += 1; }
export function recordOfflineFallback(): void { metrics.offlineFallbacks += 1; }
export function recordActionProposal(): void { metrics.actionProposals += 1; }
export function recordActionExecution(): void { metrics.actionExecutions += 1; }

export function recordProviderCall(provider: string, ok: boolean, inputTokens = 0, outputTokens = 0): void {
  const key = provider || 'unknown';
  const row = (metrics.byProvider[key] ??= emptyProvider());
  row.calls += 1;
  if (!ok) row.failures += 1;
  row.inputTokens += inputTokens || 0;
  row.outputTokens += outputTokens || 0;
  row.estimatedCostUsd = Number((row.estimatedCostUsd + estimateCostUsd(key, inputTokens, outputTokens)).toFixed(6));
}

export function recordStageTimings(timings: Partial<StageTimings>): void {
  for (const key of Object.keys(metrics.stageTotalsMs) as Array<keyof StageTimings>) {
    const value = timings[key];
    if (typeof value === 'number' && Number.isFinite(value)) metrics.stageTotalsMs[key] += value;
  }
}

/** One structured log line per request. Safe to ship to any log collector. */
export function logAiRequest(fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ scope: 'ai-assistant', ts: new Date().toISOString(), ...fields }));
}

export function getMetricsSnapshot(): AiMetricsSnapshot {
  return {
    requests: metrics.requests,
    safetyBlocks: metrics.safetyBlocks,
    offlineFallbacks: metrics.offlineFallbacks,
    actionProposals: metrics.actionProposals,
    actionExecutions: metrics.actionExecutions,
    byProvider: metrics.byProvider,
    byIntent: metrics.byIntent,
    stageTotalsMs: metrics.stageTotalsMs,
    uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
  };
}

/** Test hook: clear counters between unit test cases. */
export function resetMetricsForTests(): void {
  metrics.requests = 0;
  metrics.safetyBlocks = 0;
  metrics.offlineFallbacks = 0;
  metrics.actionProposals = 0;
  metrics.actionExecutions = 0;
  metrics.byProvider = {};
  metrics.byIntent = {};
  metrics.stageTotalsMs = { dbContextMs: 0, weatherMs: 0, ragMs: 0, visionMs: 0, modelMs: 0, totalMs: 0 };
}
