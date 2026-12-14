import type { Intent, SafetyResult, SupportedLanguage } from '../types.js';

const EXPERT_MESSAGES: Partial<Record<SupportedLanguage, string>> = {
  en: 'If the problem is severe or uncertain, contact a local agriculture expert.',
  hi: 'यदि समस्या गंभीर है या निश्चित नहीं है, तो स्थानीय कृषि विशेषज्ञ से संपर्क करें।',
};

/**
 * Output safety pass. The model answer is checked before it reaches the
 * farmer. Known banned chemicals, invented extreme doses, and institute
 * names (ICAR and named research institutes, in English and Hindi) are
 * removed. This does not replace agronomist review; it stops the worst
 * leaks and keeps source labels out of the answer body.
 */
const BANNED_OUTPUT_TERMS = [
  'endosulfan', 'monocrotophos', 'methyl parathion', 'phosphamidon', 'carbufuran', 'phorate', 'lindane',
  'एंडोसल्फान', 'मोनोक्रोटोफॉस', 'मिथाइल पैराथियान', 'फॉस्फामिडॉन', 'कार्बोफ्यूरान', 'फोरेट', 'लिंडेन',
];

const INSTITUTE_PHRASES_EN = [
  'according to the Indian Council of Agricultural Research',
  'according to the Indian Institute of Wheat and Barley Research',
  'according to the Indian Institute of Rice Research',
  'according to the Indian Institute of',
  'as per the Indian Council of Agricultural Research',
  'as per the Indian Institute of',
  'according to ICAR',
  'as per ICAR',
  'per ICAR',
  'ICAR standards',
  'ICAR standard',
  'ICAR guidelines',
  'ICAR recommended',
  'ICAR-IISS',
  'ICAR-IIWBR',
  'ICAR-KVK',
  'ICAR',
  'Indian Institute of Wheat and Barley Research (IIWBR)',
  'Indian Institute of Wheat and Barley Research',
  'Indian Institute of Rice Research (IIRR)',
  'Indian Institute of Rice Research',
  'Indian Institute of Soil Science',
  'Indian Institute of',
  'National Research Centre for Integrated Pest Management',
  'Central Potato Research Institute',
  'Central Institute for Cotton Research',
  'Directorate of Rapeseed-Mustard Research',
  'KVK National Agricultural Advisory',
  'Package of Practices for Rabi Crops',
  'Package of Practices',
];

const INSTITUTE_PHRASES_HI = [
  'भारतीय कृषि अनुसंधान संस्थान (आईसीएआर) के मानकों के अनुसार',
  'भारतीय कृषि अनुसंधान संस्थान (आईसीएआर)',
  'भारतीय कृषि अनुसंधान संस्थान',
  'भारतीय गेहूं और जौ अनुसंधान संस्थान (आईआईडब्लूबीआर) के मानकों के अनुसार',
  'भारतीय गेहूं और जौ अनुसंधान संस्थान (आईआईडब्लूबीआर)',
  'भारतीय गेहूं और जौ अनुसंधान संस्थान',
  'भारतीय गेहूं एवं जौ अनुसंधान संस्थान (आईआईडब्ल्यूबीआर) के अनुसार',
  'भारतीय गेहूं एवं जौ अनुसंधान संस्थान (आईआईडब्ल्यूबीआर)',
  'भारतीय गेहूं एवं जौ अनुसंधान संस्थान',
  'भारतीय गेहूं अनुसंधान संस्थान',
  'भारतीय चावल अनुसंधान संस्थान',
  'भारतीय मृदा विज्ञान संस्थान',
  'आईसीएआर के मानकों के अनुसार',
  'आईसीएआर के अनुसार',
  'आईसीएआर',
  'आईआईडब्लूबीआर',
  'आईआईडब्ल्यूबीआर',
  'भारतीय गेहूं एवं जव अनुसंधान संस्थान (IIWBR) के मानकों के अनुसार',
  'भारतीय गेहूं एवं जव अनुसंधान संस्थान (IIWBR)',
  'भारतीय गेहूं एवं जव अनुसंधान संस्थान',
  '(IIWBR)',
  'IIWBR',
];

function stripInstitutePhrasesEN(text: string): string {
  let out = text;
  for (const phrase of INSTITUTE_PHRASES_EN) {
    out = out.split(phrase).join('');
    if (phrase.includes('(')) {
      // No amount of "(IIWBR)" style leftovers should remain either.
      out = out.split(phrase.replace(/ \([^)]*\)$/, '')).join('');
    }
  }
  // Any remaining "Indian ... Institute" phrase: remove ONLY that name
  // phrase (up to the Institute word, plus an optional "(...)" suffix).
  // The rest of the sentence stays. The old rule ate to end-of-sentence.
  out = out.replace(/\bIndian\s+(?:[A-Za-z&\-,]+\s+){0,8}?(?:Institute|Research Centre|Research Center)\b(?:\s*\([^)]*\))?/gi, '');
  out = out.replace(/\bKVK\b/g, '');
  out = out.replace(/\bIIWBR\b/g, '');
  // Clean connectors left dangling after the name was removed, so the
  // sentence reads well: "According to , the crop..." -> "The crop..."
  out = out.replace(/(\d+)\s+to\s+(\d+)\s+Days After Sowing \(DAS\)/gi, '$1-$2 DAS');
  out = out.replace(/(\d+)\s*-\s*(\d+)\s+Days After Sowing \(DAS\)/gi, '$1-$2 DAS');
  out = out.replace(/\b(according to|as per|based on)\s+the\s*,/gi, '');
  out = out.replace(/\b(according to|as per|based on)\s+the\s+(?=[a-z])/gi, '');
  out = out.replace(/\b(according to|as per|per|based on|following)\s*,/gi, '');
  out = out.replace(/\b(according to|as per|per|based on|following)\s+(?=[.\n])/gi, '');
  out = out.replace(/^\s*(according to|as per|based on)(\s+the)?\s*[,.:]\s*/i, '');
  out = out.replace(/\s+,/g, ',');
  out = out.replace(/\s*,\s*,/g, ',');
  out = out.replace(/\s+\.\s*/g, '. ');
  out = out.replace(/\(\s*\)/g, '');
  out = out.replace(/([\(\[])\s+(?=[A-Za-z])/g, '');
  out = out.replace(/\s+([\]\)])/, ' $1');
  out = out.replace(/[\(\[]\s*[\]\)]/g, '');
  out = out.replace(/\(\s*(?=[^()]*$)/g, '');
  out = out.replace(/(?<![(\[])\s*[\)\]](?=\s)/g, '');
  out = out.replace(/ {2,}/g, ' ');
  out = out.replace(/\n\s*\n\s*\n/g, '\n\n');
  return out.trim();
}

function stripInstitutePhrasesHI(text: string): string {
  let out = text;
  for (const phrase of INSTITUTE_PHRASES_HI) {
    out = out.split(phrase).join('');
  }
  // Any remaining "<words> अनुसंधान संस्थान" phrase: remove ONLY that
  // name phrase (up to संस्थान, plus an optional "(...)" suffix).
  // The rest of the sentence stays. The old rule ate the whole sentence.
  out = out.replace(/[^।\n]*?अनुसंधान\s*संस्थान(?:\s*\([^)]*\))?/g, '');
  // Clean connectors left dangling after the name was removed, so the
  // sentence reads well: "के मानकों के अनुसार, गेहूं..." -> "गेहूं...".
  out = out.replace(/के\s+मानकों\s+के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/के\s+बारे\s+में\s+के\s+दिशा-निर्देश\s*/g, ' ');
  // Leftover after name removal: "के लिए के दिशा-निर्देशों ..." keeps
  // only "के लिए" and drops just the dangling guideline phrase. The
  // rest of the sentence stays (no whole-sentence removal).
  out = out.replace(/के\s+लिए\s+के\s+(?:दिशा[-\s]?निर्देशों?|दिशानिर्देशों?)(?:\s+के\s+अनुसार)?\s*/g, 'के लिए ');
  out = out.replace(/के\s+लिए\s+(?:दिशा[-\s]?निर्देशों?|दिशानिर्देशों?)\s+/g, 'के लिए ');
  out = out.replace(/के\s+के\s+/g, 'के ');
  out = out.replace(/के\s+दिशा-निर्देशों\s+के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/दिशा-निर्देशों\s+के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/^\s*के\s+मानकों\s+के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/^\s*के\s+अनुसार\s*,?\s*/g, '');
  out = out.replace(/\s+,/g, ',');
  out = out.replace(/\s*,\s*,/g, ',');
  out = out.replace(/\s+।\s*/g, '। ');
  out = out.replace(/\(\s*\)/g, '');
  out = out.replace(/\(\s*(?=[^()]*$)/g, '');
  out = out.replace(/(?<![(\[])\s*[\)\]](?=\s)/g, '');
  out = out.replace(/ {2,}/g, ' ');
  out = out.replace(/\n\s*\n\s*\n/g, '\n\n');
  return out.trim();
}

export function stripInstituteNames(answer: string, language: SupportedLanguage): string {
  const isHindi = language === 'hi';
  let out = isHindi ? stripInstitutePhrasesHI(answer) : stripInstitutePhrasesEN(answer);
  // Both scripts can appear in one answer. Strip the other script too,
  // so a Hindi answer cannot keep English institute names (and reverse).
  out = isHindi ? stripInstitutePhrasesEN(out) : stripInstitutePhrasesHI(out);
  return out.trim();
}

export function sanitizeModelOutput(answer: string, language: SupportedLanguage): string {
  answer = stripInstituteNames(answer, language);
  const lower = answer.toLowerCase();
  const isHindi = language === 'hi';
  const leaksBanned = BANNED_OUTPUT_TERMS.some((term) => lower.includes(term.toLowerCase()));
  // Extreme per-litre doses such as "50 ml/L" or "100 ml per litre" look invented.
  const extremeDose = /(\b[2-9][0-9]{1,2}\s*(ml|g)\s*(\/\s*l|per\s+litre|per\s+liter)|\b(50|100|200)\s*(ml|g)\s*(\/\s*l|per\s+litre|per\s+liter))/i.test(answer);
  if (!leaksBanned && !extremeDose) return answer;
  const note = isHindi
    ? '⚠️ सुरक्षा सूचना: इस उत्तर में असुरक्षित या अत्यधिक मात्रा वाली जानकारी मिली, इसलिए उसे हटा दिया गया है। कृपया दवा के लेबल पर लिखी मात्रा ही अपनाएं और स्थानीय कृषि विशेषज्ञ से सलाह लें।'
    : '⚠️ Safety note: This answer contained an unsafe or extreme dose, so that part was removed. Please follow the dose printed on the product label and consult your local agriculture expert.';
  return `${note}\n\n${answer.replace(/[^\n]*?(?:endosulfan|monocrotophos|methyl parathion|phosphamidon|carbufuran|phorate|lindane|एंडोसल्फान|मोनोक्रोटोफॉस|मिथाइल पैराथियान|फॉस्फामिडॉन|कार्बोफ्यूरान|फोरेट|लिंडेन)[^\n]*/gi, '').trim()}`;
}
export function finalizeAnswer(
  answer: string,
  language: SupportedLanguage,
  intent: Intent,
  safety: SafetyResult,
): string {
  let result = sanitizeModelOutput(answer, language).trim();

  // Strip accidental prompt echoes from small edge models
  if (/^(\[?(FARM & FIELD DOSSIER|किसान व खेत का विवरण)\]?|किसान व खेत का)/i.test(result)) {
    const match = result.search(/(?:Agronomist Advice:|मेरी सलाह:|Based on|According to|नमस्ते|Hello|Hi\b|Dear\b|1\.)/i);
    if (match > 0) result = result.slice(match).trim();
  }

  if (safety.warnings.length) {
    result += '\n\n⚠️ ' + safety.warnings.join('\n⚠️ ');
  }

  if (safety.riskLevel === 'high' || intent === 'disease_detection') {
    result += '\n\n' + (EXPERT_MESSAGES[language] ?? EXPERT_MESSAGES.en);
  }

  return result;
}
