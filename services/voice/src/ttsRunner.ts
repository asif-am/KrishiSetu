import { spawn, spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import { VoiceServiceError, type PythonTarget, type VoiceAudioResult } from "./voiceTypes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_SCRIPT = path.resolve(__dirname, "../tts_worker.py");
const ttsMemoryCache = new Map<string, VoiceAudioResult>();

let cachedPythonTarget: PythonTarget | null | undefined;
let cachedPythonProbeErrors: string[] = [];

function getTtsConfig() {
  return {
    configuredPython: process.env.PYTHON_EXECUTABLE?.trim() || "",
    workerTimeoutMs: Number(process.env.TTS_WORKER_TIMEOUT_MS) || 12000,
    localVoiceUrl: process.env.LOCAL_VOICE_URL ?? "http://127.0.0.1:4110",
  };
}

export function resolvePythonTarget(): { target: PythonTarget | null; errors: string[] } {
  if (cachedPythonTarget !== undefined) {
    return { target: cachedPythonTarget, errors: cachedPythonProbeErrors };
  }

  const { configuredPython } = getTtsConfig();
  const candidates: Array<{ command: string; prefixArgs: string[] }> = [];
  if (configuredPython) candidates.push({ command: configuredPython, prefixArgs: [] });

  if (process.platform === "win32") {
    candidates.push(
      { command: "py", prefixArgs: ["-3.11"] },
      { command: "py", prefixArgs: ["-3.12"] },
      { command: "py", prefixArgs: ["-3.13"] },
      { command: "python", prefixArgs: [] },
      { command: "python3", prefixArgs: [] },
    );
  } else {
    candidates.push({ command: "python3", prefixArgs: [] }, { command: "python", prefixArgs: [] });
  }

  let bestTarget: PythonTarget | null = null;
  let bestScore = -1;
  const probeErrors: string[] = [];

  for (const cand of candidates) {
    const label = [cand.command, ...cand.prefixArgs].join(" ");
    try {
      const res = spawnSync(cand.command, [...cand.prefixArgs, WORKER_SCRIPT, "--check"], {
        encoding: "utf8",
        timeout: 3000,
      });
      if (res.error || res.status !== 0) {
        probeErrors.push(`${label}: ${res.error?.message || res.stderr?.trim() || `exit ${res.status}`}`);
        continue;
      }
      const parsed = JSON.parse((res.stdout || "").trim()) as {
        ok?: boolean;
        capabilities?: { python?: string; edge_tts?: boolean; piper?: boolean };
      };
      if (!parsed.ok || !parsed.capabilities) continue;

      const edgeOk = Boolean(parsed.capabilities.edge_tts);
      const piperOk = Boolean(parsed.capabilities.piper);
      const score = (piperOk ? 2 : 0) + (edgeOk ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = {
          command: cand.command,
          prefixArgs: cand.prefixArgs,
          executable: parsed.capabilities.python || cand.command,
          capabilities: { edge_tts: edgeOk, piper: piperOk },
        };
      }
      if (edgeOk && piperOk) break;
    } catch (err) {
      probeErrors.push(`${label}: ${(err as Error).message}`);
    }
  }

  cachedPythonTarget = bestTarget;
  cachedPythonProbeErrors = probeErrors;
  return { target: cachedPythonTarget, errors: cachedPythonProbeErrors };
}

export async function isLocalVoiceEngineAvailable(): Promise<boolean> {
  try {
    const { localVoiceUrl } = getTtsConfig();
    const res = await fetch(`${localVoiceUrl}/health`, { signal: AbortSignal.timeout(600) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function synthesizeWithLocalEngine(
  text: string,
  language = "hi",
  mode: "online" | "offline" = "offline",
): Promise<VoiceAudioResult> {
  const { localVoiceUrl } = getTtsConfig();
  const res = await fetch(`${localVoiceUrl}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language, mode }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new VoiceServiceError(
      `Local TTS engine error (${res.status}): ${errText || res.statusText}`,
      503,
      "TTS_UNAVAILABLE",
    );
  }
  const mimeType = res.headers.get("content-type") || "audio/wav";
  const voice =
    res.headers.get("x-tts-voice") || (language.startsWith("hi") ? "hi_IN-priyamvada-medium" : "en_US-lessac-high");
  return {
    audioBase64: Buffer.from(await res.arrayBuffer()).toString("base64"),
    mimeType,
    sourceMimeType: mimeType,
    language,
    voice,
    provider: res.headers.get("x-tts-provider") || "piper",
    model: voice,
    cachedAt: Date.now(),
  };
}

export async function synthesizeWithTtsWorker(
  text: string,
  language = "hi",
  mode: "online" | "offline" = "online",
): Promise<VoiceAudioResult> {
  const cacheKey = `${mode}:${language}:${text.trim()}`;
  const cached = ttsMemoryCache.get(cacheKey);
  if (cached) return cached;

  const { target, errors: probeErrors } = resolvePythonTarget();
  if (!target) {
    throw new VoiceServiceError("TTS unavailable: no usable Python executable found.", 503, "TTS_UNAVAILABLE", {
      probeErrors,
    });
  }

  const hasRequired =
    mode === "offline" ? target.capabilities.piper : target.capabilities.edge_tts || target.capabilities.piper;
  if (!hasRequired) {
    const missing = mode === "offline" ? "piper-tts" : "edge-tts or piper-tts";
    throw new VoiceServiceError(
      `TTS unavailable in ${mode} mode: required Python packages (${missing}) are missing in ${target.executable}.`,
      503,
      "TTS_UNAVAILABLE",
      { python: target.executable, capabilities: target.capabilities, mode },
    );
  }

  const { workerTimeoutMs } = getTtsConfig();
  return new Promise((resolve, reject) => {
    const child = spawn(target.command, [...target.prefixArgs, "-u", WORKER_SCRIPT], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdoutData = "";
    let stderrData = "";
    let settled = false;

    const fail = (err: VoiceServiceError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    };

    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore kill error
      }
      fail(
        new VoiceServiceError(`TTS worker timed out after ${workerTimeoutMs}ms.`, 503, "TTS_UNAVAILABLE", {
          python: target.executable,
          capabilities: target.capabilities,
        }),
      );
    }, workerTimeoutMs);

    child.stdout.on("data", (d) => { stdoutData += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderrData += d.toString("utf8"); });
    child.on("error", (err) => {
      fail(
        new VoiceServiceError(`Failed to spawn TTS worker: ${err.message}`, 503, "TTS_UNAVAILABLE", {
          python: target.executable,
          capabilities: target.capabilities,
        }),
      );
    });

    child.on("close", (code) => {
      if (settled) return;
      clearTimeout(timer);

      let parsed: any = null;
      try {
        if (stdoutData.trim()) parsed = JSON.parse(stdoutData.trim());
      } catch {
        parsed = null;
      }

      if (code !== 0 || !parsed?.ok || !parsed?.audioBase64) {
        const message = parsed?.error || stderrData.trim() || `TTS worker exited with code ${code}`;
        fail(
          new VoiceServiceError(
            message,
            503,
            parsed?.code || "TTS_UNAVAILABLE",
            parsed?.diagnostics || {
              python: target.executable,
              capabilities: target.capabilities,
              exitCode: code,
            },
          ),
        );
        return;
      }

      const result: VoiceAudioResult = {
        audioBase64: parsed.audioBase64,
        mimeType: parsed.mimeType || "audio/mpeg",
        sourceMimeType: parsed.mimeType || "audio/mpeg",
        language,
        voice: parsed.voice || (language.startsWith("hi") ? "hi-IN-SwaraNeural" : "en-IN-NeerjaNeural"),
        provider: parsed.provider || (mode === "online" ? "edge-tts" : "piper"),
        model: parsed.voice || "neural-tts",
        cachedAt: Date.now(),
      };
      if (ttsMemoryCache.size > 150) {
        const firstKey = ttsMemoryCache.keys().next().value;
        if (firstKey) ttsMemoryCache.delete(firstKey);
      }
      ttsMemoryCache.set(cacheKey, result);
      settled = true;
      resolve(result);
    });

    child.stdin.write(JSON.stringify({ text, language, mode }), "utf8");
    child.stdin.end();
  });
}

export async function synthesizeSpeechWithFallback(
  text: string,
  language: string,
  mode: "online" | "offline",
): Promise<VoiceAudioResult> {
  try {
    return await synthesizeWithTtsWorker(text, language, mode);
  } catch (workerErr) {
    if (await isLocalVoiceEngineAvailable()) {
      try {
        return await synthesizeWithLocalEngine(text, language, mode);
      } catch (localErr) {
        console.warn("[VOICE/TTS] Local engine HTTP fallback also failed:", localErr);
      }
    }
    throw workerErr;
  }
}

export function ensureLocalVoiceEngine(): void {
  void synthesizeWithTtsWorker("System ready", "en", "online")
    .then(() => console.log("[VOICE] Edge Neural TTS worker verified and warm."))
    .catch((e) => console.warn("[VOICE] TTS worker warm-up notice:", e.message));
}
