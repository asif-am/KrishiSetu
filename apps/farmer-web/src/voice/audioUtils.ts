/**
 * Audio recording & sentence streaming utilities for RealtimeVoiceAssistant.
 */

export function detectSupportedMimeType(): string {
  if (typeof window === "undefined" || !window.MediaRecorder) {
    return "audio/webm";
  }

  const candidateTypes = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/ogg",
    "audio/mp4",
  ];

  for (const mimeType of candidateTypes) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return "audio/webm";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(",")[1];
      resolve(base64String);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Splits streaming token buffer into clean sentence chunks for pipelined TTS.
 * Supports Hindi purna viram (।), punctuation (? !), and periods.
 */
export function extractCompleteSentence(buffer: string): { sentence: string; remainder: string } | null {
  const match = buffer.match(/([।!?\n]|(?<=[a-zA-Z\u0900-\u097F]{2,})\.\s+)/);
  if (!match || match.index === undefined) {
    return null;
  }
  const splitIndex = match.index + match[0].length;
  const sentence = buffer.slice(0, splitIndex).trim();
  const remainder = buffer.slice(splitIndex);

  if (sentence.length >= 2) {
    return { sentence, remainder };
  }
  return null;
}
