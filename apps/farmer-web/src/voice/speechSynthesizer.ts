/**
 * Speech synthesis is split in two steps.
 *
 * 1. prepareSpeech() gets the sound ready. It makes no sound and it never
 *    stops sound that is playing. It is safe to run for later sentences
 *    while an earlier sentence plays.
 *
 * 2. playPrepared() plays one ready sentence. It resolves only when the
 *    sound ends. It never calls the stop function, so it cannot cut the
 *    sentence that plays before it.
 *
 * speakNatural() is the old one-call form. It prepares, then plays. It
 * stops the sound that plays before it, as the old code did. New queue
 * code must not use it for look-ahead work.
 */

import { playAcousticInhale } from './breathSynthesizer';
import { SPEECH_URL } from '../api';

const TTS_FETCH_TIMEOUT_MS = 8000;

export interface NaturalSpeechOptions {
  text: string;
  language: string;
  isOnline: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: Error) => void;
}

/** A sentence whose sound is ready to play. It makes no sound by itself. */
export interface PreparedSpeech {
  /** The text that plays, in the language the server was asked for. */
  text: string;
  language: string;
  isOnline: boolean;
  /** Server made the sound. False means the browser voice must speak it. */
  hasAudio: boolean;
  /** Full data: URL for the audio element. Empty when hasAudio is false. */
  audioSrc: string;
  /** True when the sentence was empty. Nothing plays. */
  empty: boolean;
}

function detectSpeechLanguage(text: string, langHint: string): 'hi' | 'en' {
  const detected = detectLanguageFromQuery(text);
  return detected || (langHint.startsWith('hi') ? 'hi' : 'en');
}

const ORDINAL_MAPS = {
  hi: {
    punct: '।',
    fallbackPrefix: 'बिंदु',
    ordinals: {
      '1': 'पहला', '2': 'दूसरा', '3': 'तीसरा', '4': 'चौथा', '5': 'पांचवां',
      '6': 'छठा', '7': 'सातवां', '8': 'आठवां', '9': 'नौवां', '10': 'दसवां',
    } as Record<string, string>,
  },
  en: {
    punct: '.',
    fallbackPrefix: 'Point',
    ordinals: {
      '1': 'First', '2': 'Second', '3': 'Third', '4': 'Fourth', '5': 'Fifth',
      '6': 'Sixth', '7': 'Seventh', '8': 'Eighth', '9': 'Ninth', '10': 'Tenth',
    } as Record<string, string>,
  },
};

const HINDI_KEYWORDS = new Set([
  'kya', 'kaise', 'kab', 'kaha', 'kaun', 'kitna', 'kitni', 'kyu', 'kyon',
  'aap', 'tum', 'mera', 'meri', 'mere', 'hum', 'hamara', 'kar', 'karo', 'kare', 'karein',
  'sakte', 'sakta', 'sakti', 'ho', 'hai', 'hain', 'tha', 'thi', 'the', 'batao', 'bataiye',
  'fasal', 'gehu', 'gehun', 'dhan', 'makka', 'sarso', 'tamatar', 'chawal', 'aalu',
  'pani', 'khad', 'kisan', 'sinchai', 'mitti',
  'keet', 'rog', 'upchar', 'dawa', 'dawai', 'paudhe', 'patte', 'patti',
  'namaste', 'namaskar', 'pranam', 'bhai', 'sahayata', 'madad', 'bataye',
  'hoga', 'hogi', 'chahiye', 'lagana', 'roktham', 'kheti', 'beej', 'kisaan', 'keede',
  'aur', 'kal', 'parso', 'kaisa', 'kaisi', 'rahega', 'rahegi', 'rahenge', 'barish', 'mausam', 'hawa', 'badal', 'dhoop', 'dhup',
]);

const ENGLISH_KEYWORDS = new Set([
  'what', 'how', 'when', 'where', 'why', 'which', 'who', 'tell', 'me', 'can', 'you',
  'crop', 'wheat', 'rice', 'fertilizer', 'soil', 'water', 'irrigation', 'field', 'acres',
  'farmer', 'disease', 'pest', 'treatment', 'tomato', 'yield', 'hello', 'hi', 'hey',
  'dose', 'schedule', 'symptoms', 'management', 'nitrogen', 'phosphorus', 'potassium',
  'urea', 'dap', 'potash', 'npk', 'apply', 'application', 'use', 'using',
  'rust', 'yellow', 'blight', 'spray', 'price', 'rates', 'weather', 'rain', 'is', 'are', 'for',
]);

export function cleanTextForSpeech(raw: string, langHint = 'hi'): string {
  const isHindi = langHint.startsWith('hi') || /[\u0900-\u097F]/.test(raw);
  const { punct, fallbackPrefix, ordinals } = ORDINAL_MAPS[isHindi ? 'hi' : 'en'];
  const pauseChar = `${punct} `;

  let text = raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[[^\]]+\]\([^\)]+\)/g, '$1')
    .replace(/[*#_~`>]/g, '')
    .replace(/\|/g, ' ')
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '');

  text = text
    .replace(/^\s*(\d+)[\.\)]\s+/gm, (_m, num) => `${pauseChar}${ordinals[num] || `${fallbackPrefix} ${num}`}: `)
    .replace(/^\s*[-•*]\s+/gm, pauseChar);

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (/[.!?:।]$/.test(l) ? l : `${l}${punct}`));

  return lines.join(' ').replace(/\s+/g, ' ').replace(/[।\.]{2,}/g, pauseChar).trim();
}

export function warmupVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve([]);
  return Promise.resolve(window.speechSynthesis.getVoices());
}

let activePlaybackCancelled = false;
let activeAudioElement: HTMLAudioElement | null = null;

export function stopNaturalSpeech(): void {
  activePlaybackCancelled = true;
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {}
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

function getTtsUrl(): string {
  // Use the voice server address the app knows. Reading the page host was
  // wrong on a phone: there the page host is the phone itself.
  const base = SPEECH_URL.replace(/\/$/, '');
  return `${base}/tts`;
}

/**
 * Step 1: get the sound ready. This function makes no sound.
 * It does not stop current sound and it does not reset the play flag,
 * so it is safe to run for later sentences while an earlier one plays.
 * A failed fetch returns a prepared item with hasAudio false. The player
 * then uses the browser voice.
 */
export async function prepareSpeech(options: {
  text: string;
  language: string;
  isOnline: boolean;
  signal?: AbortSignal;
}): Promise<PreparedSpeech> {
  const language = detectSpeechLanguage(options.text, options.language);
  const cleaned = cleanTextForSpeech(options.text, language);
  if (!cleaned) {
    return { text: '', language, isOnline: options.isOnline, hasAudio: false, audioSrc: '', empty: true };
  }

  const mode: 'online' | 'offline' = options.isOnline ? 'online' : 'offline';
  const engine = mode === 'online' ? 'Edge Neural TTS' : 'Piper Neural TTS';
  try {
    const response = await fetch(getTtsUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleaned.length > 850 ? cleaned.slice(0, 850) : cleaned,
        language,
        mode,
      }),
      signal: options.signal ?? AbortSignal.timeout(TTS_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`${engine} gateway returned HTTP ${response.status}`);
    const data = await response.json();
    if (!data?.audioBase64) throw new Error(`${engine} returned no audio`);
    return {
      text: cleaned,
      language,
      isOnline: options.isOnline,
      hasAudio: true,
      audioSrc: `data:${data.mimeType || 'audio/mpeg'};base64,${data.audioBase64}`,
      empty: false,
    };
  } catch (error) {
    // A caller abort is not a speech failure. Let the abort reach the
    // caller so a stopped queue does not fall back to the browser voice.
    if (options.signal?.aborted) throw error;
    console.warn(`[NaturalSpeech] ${engine} failed, browser voice will be used:`, error);
    return { text: cleaned, language, isOnline: options.isOnline, hasAudio: false, audioSrc: '', empty: false };
  }
}

function playAudioElement(src: string, onStart?: () => void): Promise<boolean> {
  const audio = new Audio(src);
  activeAudioElement = audio;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => settle(false), 45000);
    const settle = (success: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeAudioElement === audio) activeAudioElement = null;
      resolve(success);
    };

    audio.onplay = () => { if (!activePlaybackCancelled) onStart?.(); };
    audio.onended = () => settle(!activePlaybackCancelled);
    audio.onerror = () => settle(false);
    audio.play().catch(() => settle(false));
  });
}

/**
 * Plays one utterance with the browser voice. It does not cancel first:
 * the queue owns the order, and a cancel would stop the player itself.
 * The utterance onend alone decides success, so the code does not use
 * a short timer to cut a slow browser pause.
 */
function speakWithWebSpeechFallback(text: string, language: string, onStart?: () => void): Promise<boolean> {
  if (
    activePlaybackCancelled ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let safetyTimer: ReturnType<typeof setTimeout>;
    const settle = (success: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      resolve(success);
    };

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const isHindi = language.startsWith('hi');
      const targetLang = isHindi ? 'hi-IN' : 'en-IN';
      utterance.lang = targetLang;
      utterance.rate = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(isHindi ? 'hi' : 'en'));
      if (matchedVoice) utterance.voice = matchedVoice;

      safetyTimer = setTimeout(() => settle(false), 45000);
      utterance.onstart = () => { if (!activePlaybackCancelled) onStart?.(); };
      utterance.onend = () => settle(!activePlaybackCancelled);
      utterance.onerror = () => settle(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      settle(false);
    }
  });
}

/**
 * Step 2: play one prepared sentence. Resolves only when the sound ends.
 * This function does not call stopNaturalSpeech(), so a look-ahead call
 * for a later sentence cannot cut the sentence that plays now.
 * When the server made no sound, the browser voice speaks the text.
 * The soft breath sound plays only here, never in prepareSpeech(), so
 * look-ahead fetches stay silent.
 */
export async function playPrepared(
  prepared: PreparedSpeech,
  options?: { onStart?: () => void },
): Promise<boolean> {
  if (prepared.empty) return true;
  if (activePlaybackCancelled) return false;

  await playAcousticInhale();
  if (activePlaybackCancelled) return false;

  if (prepared.hasAudio) {
    const played = await playAudioElement(prepared.audioSrc, options?.onStart);
    if (played || activePlaybackCancelled) return played;
  }

  if (!activePlaybackCancelled) {
    return speakWithWebSpeechFallback(prepared.text, prepared.language, options?.onStart);
  }
  return false;
}

/**
 * Old one-call form for single messages: stop, prepare, then play.
 * Queue code must use prepareSpeech() and playPrepared() instead.
 */
export async function speakNatural(options: NaturalSpeechOptions): Promise<void> {
  const { onStart, onEnd, onError } = options;

  stopNaturalSpeech();
  activePlaybackCancelled = false;

  const prepared = await prepareSpeech({
    text: options.text,
    language: options.language,
    isOnline: options.isOnline,
  });
  if (prepared.empty) {
    onEnd?.();
    return;
  }
  if (activePlaybackCancelled) {
    onEnd?.();
    return;
  }

  const played = await playPrepared(prepared, { onStart });
  if (!played && !activePlaybackCancelled) {
    onError?.(new Error('Speech server unavailable and the browser voice failed too.'));
  }

  onEnd?.();
}

export function detectLanguageFromQuery(query: string): 'hi' | 'en' | null {
  if (!query?.trim()) return null;
  if (/[\u0900-\u097F]/.test(query)) return 'hi';

  const words = query.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, ''));
  let hindiMatches = 0;
  let enMatches = 0;
  for (const w of words) {
    if (HINDI_KEYWORDS.has(w)) hindiMatches++;
    if (ENGLISH_KEYWORDS.has(w)) enMatches++;
  }

  if (enMatches > 0 && enMatches >= hindiMatches) return 'en';
  if (hindiMatches > enMatches) return 'hi';
  return 'en';
}
