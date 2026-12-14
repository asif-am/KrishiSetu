// Automatic topic for a Kisan Chopal post. The farmer writes a question
// in plain words (English, Hindi or Hinglish); the server reads the title,
// the message and the crop name and files the post under one topic, so
// other farmers find it with the right filter pill. No model call: a
// fixed keyword score is fast, free and predictable.

export type PostCategory = 'pest' | 'mandi' | 'irrigation' | 'general';

const KEYWORDS: Record<PostCategory, string[]> = {
  pest: [
    'pest', 'insect', 'disease', 'virus', 'bacterial', 'fungal', 'fungus',
    'rust', 'blight', 'wilt', 'leaf curl', 'curl', 'spots', 'spot on leaf',
    'aphid', 'whitefly', 'white fly', 'caterpillar', 'larva', 'borer',
    'mite', 'thrips', 'bollworm', 'armyworm', 'pesticide', 'insecticide',
    'fungicide', 'neem oil', 'yellow leaves', 'yellowing', 'holes in leaf',
    'कीट', 'रोग', 'कीटनाशक', 'कवकनाशी', 'सफेद मक्खी', 'सफ़ेद मक्खी',
    'रतुआ', 'झुलसा', 'मरोडिया', 'मरोड़िया', 'इल्ली', 'माहू', 'तेला',
    'फफूंद', 'धब्बे', 'पत्तियां मुड़', 'पत्तियाँ मुड़', 'सूखी पत्ती',
    'तना छेदक', 'छेदक', 'गिडार', 'सुंडी', 'कीड़ा',
  ],
  mandi: [
    'mandi', 'msp', 'market price', 'price', 'rates', 'bhav', 'bhaav',
    'sell', 'selling', 'procurement', 'nafed', 'fci', 'e-uparjan', 'e uparjan',
    'support price', 'quintal rate', 'per quintal',
    'मंडी', 'मण्डी', 'भाव', 'कीमत', 'दर', 'बिक्री', 'बेचना', 'बेचूं',
    'न्यूनतम समर्थन', 'खरीद मूल्य', 'क्विंटल',
  ],
  irrigation: [
    'irrigation', 'drip', 'sprinkler', 'canal', 'drought', 'rainfall',
    'watering', 'field capacity', 'waterlogging', 'water logging',
    'सिंचाई', 'पानी दें', 'पानी देना', 'बूंद-बूंद', 'बूंद बूंद', 'फव्वारा',
    'नहर', 'सूखा', 'बारिश', 'जल निकासी', 'पानी जमा',
  ],
  // 'general' carries the "Crop Advisory" label in the app: fertilizer,
  // soil, sowing, variety, dose and growth-stage questions land here.
  general: [
    'fertilizer', 'fertiliser', 'urea', 'npk', 'dap', 'potash', 'manure',
    'soil test', 'soil health', 'sowing', 'seed rate', 'variety', 'dosage',
    'dose', 'yield', 'growth stage', 'top dressing', 'basal dose',
    'खाद', 'यूरिया', 'डीएपी', 'पोटाश', 'गोबर', 'मृदा', 'मिट्टी परीक्षण',
    'बुवाई', 'बीज', 'किस्म', 'मात्रा', 'उपज', 'टॉप ड्रेसिंग', 'पोषक',
    'एनपीके',
  ],
};

// On a tie the more urgent topic wins: a disease question that also
// mentions a spray schedule must not hide under crop advisory.
const PRIORITY: PostCategory[] = ['pest', 'irrigation', 'mandi', 'general'];

function countHits(text: string, words: string[]): number {
  let hits = 0;
  for (const word of words) {
    if (text.includes(word)) hits += 1;
  }
  return hits;
}

export function classifyPost(input: {
  title?: string;
  content?: string;
  crop?: string;
}): PostCategory {
  const title = (input.title || '').toLowerCase();
  const body = `${input.content || ''} ${input.crop || ''}`.toLowerCase();

  let best: PostCategory = 'general';
  let bestScore = 0;
  for (const category of PRIORITY) {
    // Title words carry more weight than words in the message body.
    const score = countHits(title, KEYWORDS[category]) * 2 + countHits(body, KEYWORDS[category]);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}
