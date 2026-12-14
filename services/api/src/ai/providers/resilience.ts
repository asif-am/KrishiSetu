/**
 * Provider resilience: a per-provider circuit breaker plus one shared
 * deadline for a whole request. If a provider fails repeatedly it is
 * skipped for a cool-down period, so one slow provider cannot eat the
 * full response budget on every request.
 *
 * Retries are deliberately not added: the provider chain (Gemini -> Groq ->
 * local) already provides fallback, and blind retries multiply cost.
 */

export const REQUEST_DEADLINE_MS = Number(process.env.AI_REQUEST_DEADLINE_MS ?? 20_000);

export function withRequestDeadline<T>(work: (signal: AbortSignal) => Promise<T>, deadlineMs = REQUEST_DEADLINE_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('AI request deadline exceeded')), deadlineMs);
  return work(controller.signal).finally(() => clearTimeout(timer));
}

interface CircuitState {
  failures: number;
  openUntil: number;
}

const circuits = new Map<string, CircuitState>();
const FAILURE_THRESHOLD = 3;
const COOLDOWN_MS = 30_000;

export function isCircuitOpen(provider: string): boolean {
  const state = circuits.get(provider);
  return Boolean(state && state.openUntil > Date.now());
}

export function recordProviderOutcome(provider: string, ok: boolean): void {
  const state = circuits.get(provider) ?? { failures: 0, openUntil: 0 };
  if (ok) {
    state.failures = 0;
    state.openUntil = 0;
  } else {
    state.failures += 1;
    if (state.failures >= FAILURE_THRESHOLD) {
      state.openUntil = Date.now() + COOLDOWN_MS;
      state.failures = 0;
    }
  }
  circuits.set(provider, state);
}

/** Test hook. */
export function resetCircuitsForTests(): void {
  circuits.clear();
}
