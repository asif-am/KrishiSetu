import type { KnowledgeDocument, KnowledgeChunk } from './types.js';

const DEFAULT_CHUNK_SIZE = 900;
const DEFAULT_OVERLAP = 150;

/**
 * Major 20 Indian crops and their multilingual/agronomic keyword patterns
 * for post-processing crop metadata inference when `chunk.crop` is undefined.
 */
const MAJOR_INDIAN_CROP_PATTERNS: Array<{ crop: string; pattern: RegExp }> = [
  { crop: 'wheat', pattern: /\b(wheat|gehun|gehu|triticum)\b|गेहूं|गेंहू/i },
  { crop: 'rice', pattern: /\b(rice|paddy|dhan|chawal|oryza)\b|धान|चावल/i },
  { crop: 'maize', pattern: /\b(maize|corn|makka|zea mays)\b|मक्का/i },
  { crop: 'sugarcane', pattern: /\b(sugarcane|sugar cane|ganna|saccharum)\b|गन्ना/i },
  { crop: 'cotton', pattern: /\b(cotton|kapas|gossypium)\b|कपास/i },
  { crop: 'mustard', pattern: /\b(mustard|rapeseed|sarson|sarso|brassica)\b|सरसों/i },
  { crop: 'soybean', pattern: /\b(soybean|soya bean|soya)\b|सोयाबीन/i },
  { crop: 'groundnut', pattern: /\b(groundnut|peanut|moongfali|mungfali|arachis)\b|मूंगफली/i },
  { crop: 'chickpea', pattern: /\b(chickpea|bengal gram|chana|cicer)\b|चना/i },
  { crop: 'pigeonpea', pattern: /\b(pigeonpea|pigeon pea|red gram|arhar|cajanus)\b|अरहर|तूर/i },
  { crop: 'potato', pattern: /\b(potato|potatoes|aalu|aloo|solanum tuberosum)\b|आलू/i },
  { crop: 'tomato', pattern: /\b(tomato|tomatoes|tamatar|lycopersicon)\b|टमाटर/i },
  { crop: 'onion', pattern: /\b(onion|onions|pyaz|pyaj|allium cepa)\b|प्याज/i },
  { crop: 'banana', pattern: /\b(banana|bananas|kela|musa)\b|केला/i },
  { crop: 'mango', pattern: /\b(mango|mangoes|mangifera)\b|आम/i },
  { crop: 'jowar', pattern: /\b(sorghum|jowar)\b|ज्वार/i },
  { crop: 'bajra', pattern: /\b(pearl millet|bajra|pennisetum)\b|बाजरा/i },
  { crop: 'ragi', pattern: /\b(finger millet|ragi|eleusine)\b|रागी/i },
  { crop: 'brinjal', pattern: /\b(brinjal|eggplant|aubergine|baingan)\b|बैंगन/i },
  { crop: 'chilli', pattern: /\b(chilli|chillies|chili|mirch|capsicum)\b|मिर्च/i },
];

/** Infer crop metadata from chunk title and content text when `crop` is undefined. */
export function inferCropFromContent(text: string): string | undefined {
  if (!text) return undefined;
  return MAJOR_INDIAN_CROP_PATTERNS.find((entry) => entry.pattern.test(text))?.crop;
}

/** Populate `crop` metadata from content/title on any chunk where `crop` is unset. */
export function inferMissingChunkCrops(chunks: KnowledgeChunk[]): KnowledgeChunk[] {
  for (const chunk of chunks) {
    if (!chunk.crop) {
      const inferred = inferCropFromContent(`${chunk.title || ''} ${chunk.content || ''}`);
      if (inferred) chunk.crop = inferred;
    }
  }
  return chunks;
}

export function chunkDocument(
  document: KnowledgeDocument,
  chunkSize = DEFAULT_CHUNK_SIZE,
  overlap = DEFAULT_OVERLAP,
): KnowledgeChunk[] {
  const text = document.content.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (!text) return [];
  if (overlap >= chunkSize) {
    throw new Error('Chunk overlap must be smaller than chunk size.');
  }

  const chunks: KnowledgeChunk[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);

    if (end < text.length) {
      const minBoundary = start + chunkSize * 0.55;
      const sentenceEnd = Math.max(
        text.lastIndexOf('. ', end),
        text.lastIndexOf('। ', end),
        text.lastIndexOf('\n', end),
      );
      if (sentenceEnd > minBoundary) {
        end = sentenceEnd + 1;
      } else {
        const wordEnd = text.lastIndexOf(' ', end);
        if (wordEnd > minBoundary) end = wordEnd;
      }
    }

    const content = text.slice(start, end).trim();
    if (content) {
      chunks.push({ ...document, chunkId: `${document.id}-${chunkIndex}`, chunkIndex, content });
    }

    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);
    chunkIndex++;
  }

  return inferMissingChunkCrops(chunks);
}
