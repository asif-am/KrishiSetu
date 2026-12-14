export class VoiceServiceError extends Error {
  statusCode: number;
  code: string;
  diagnostics?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 502,
    code = "VOICE_ERROR",
    diagnostics?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "VoiceServiceError";
    this.statusCode = statusCode;
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

export interface PythonTarget {
  command: string;
  prefixArgs: string[];
  executable: string;
  capabilities: {
    edge_tts: boolean;
    piper: boolean;
  };
}

export interface VoiceAudioResult {
  audioBase64: string;
  mimeType: string;
  sourceMimeType: string;
  language: string;
  voice: string;
  provider: string;
  model: string;
  cachedAt: number;
}

export interface SttResult {
  text: string;
  language: string;
  confidence?: number;
  provider: string;
  model: string;
}

export interface AiResult {
  text: string;
  provider: string;
  model: string;
}
