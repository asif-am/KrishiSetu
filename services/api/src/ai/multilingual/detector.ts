import type {
  LanguageResult,
  SupportedLanguage,
} from '../types.js';

const hindiKeywords = new Set([
  'kya', 'kaise', 'kab', 'kaha', 'kaun', 'kitna', 'kitni', 'kyu', 'kyon',
  'aap', 'tum', 'mera', 'meri', 'mere', 'hum', 'hamara', 'kar', 'karo', 'kare', 'karein',
  'sakte', 'sakta', 'sakti', 'ho', 'hai', 'hain', 'tha', 'thi', 'the', 'batao', 'bataiye',
  'fasal', 'gehu', 'gehun', 'dhan', 'makka', 'sarso', 'tamatar', 'chawal', 'aalu',
  'pani', 'khad', 'kisan', 'sinchai', 'mitti',
  'keet', 'rog', 'upchar', 'dawa', 'dawai', 'paudhe', 'patte', 'patti',
  'namaste', 'namaskar', 'pranam', 'bhai', 'sahayata', 'madad', 'bataye',
  'hoga', 'hogi', 'chahiye', 'lagana', 'roktham', 'kheti', 'beej', 'kisaan', 'keede',
  'aur', 'kal', 'parso', 'kaisa', 'kaisi', 'rahega', 'rahegi', 'rahenge', 'barish', 'mausam', 'hawa', 'badal', 'dhoop', 'dhup'
]);

const englishKeywords = new Set([
  'what', 'how', 'when', 'where', 'why', 'which', 'who', 'tell', 'me', 'can', 'you',
  'crop', 'wheat', 'rice', 'fertilizer', 'soil', 'water', 'irrigation', 'field', 'acres',
  'farmer', 'disease', 'pest', 'treatment', 'tomato', 'yield', 'hello', 'hi', 'hey',
  'dose', 'schedule', 'symptoms', 'management', 'nitrogen', 'phosphorus', 'potassium',
  'urea', 'dap', 'potash', 'npk', 'zinc', 'sulfur', 'gypsum', 'apply', 'application',
  'rust', 'yellow', 'blight', 'spray', 'fungicide', 'pesticide', 'insecticide', 'organic',
  'seed', 'plant', 'leaf', 'leaves', 'price', 'market', 'mandi', 'weather', 'rain',
  'give', 'advice', 'recommendation', 'good', 'morning', 'stage', 'control', 'cure', 'prevent',
  'use', 'using', 'need', 'should', 'would', 'is', 'are', 'was', 'were', 'for', 'with', 'in', 'on', 'at'
]);

export function detectLanguage(text: string, preferred?: SupportedLanguage): LanguageResult {
  const originalText = text.trim();
  const preferredLanguage: SupportedLanguage | undefined =
    preferred === 'hi' || preferred === 'en' ? preferred : undefined;

  if (!originalText) {
    return {
      language: preferredLanguage ?? 'en',
      confidence: 1,
      originalText,
      normalizedText: '',
    };
  }

  // 1. Devanagari script (Hindi). Latin words inside a Hindi sentence do not
  // override the script, unless the farmer explicitly chose English.
  if (/[\u0900-\u097F]/.test(originalText)) {
    return {
      language: 'hi',
      confidence: 0.99,
      originalText,
      normalizedText: originalText,
    };
  }

  // 2. Phonetic Hindi / Hinglish keywords
  const words = originalText.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, '')).filter(Boolean);
  let hindiMatches = 0;
  let englishMatches = 0;

  for (const w of words) {
    if (hindiKeywords.has(w)) hindiMatches++;
    if (englishKeywords.has(w)) englishMatches++;
  }

  // Strong, clear signal wins. Weak or tied signal falls back to the
  // language the farmer selected in the app.
  if (hindiMatches > englishMatches && hindiMatches >= 2) {
    return { language: 'hi', confidence: 0.9, originalText, normalizedText: originalText };
  }
  if (englishMatches > hindiMatches) {
    return { language: 'en', confidence: 0.9, originalText, normalizedText: originalText };
  }
  if (preferredLanguage) {
    return { language: preferredLanguage, confidence: 0.6, originalText, normalizedText: originalText };
  }
  if (hindiMatches > englishMatches) {
    return { language: 'hi', confidence: 0.7, originalText, normalizedText: originalText };
  }
  return { language: 'en', confidence: 0.6, originalText, normalizedText: originalText };
}
