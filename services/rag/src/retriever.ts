import { getChunks } from './store.js';
import { INDIC_SYNONYMS, STOP_WORDS } from './indicSynonyms.js';
import type {
  KnowledgeChunk,
  RetrievalRequest,
  RetrievalResult,
  KnowledgeSyncRequest,
} from './types.js';

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Hindi verb and derived forms to their base action word.
// मaps are general language knowledge, not guide text.
const HINDI_FORM_MAP: Record<string, string[]> = {
  'दें': ['दे', 'देना', 'दिया'],
  'दे': ['देना', 'दिया'],
  'दिया': ['देना'],
  'देना': ['दे'],
  'करें': ['कर', 'करना'],
  'कर': ['करना'],
  'करना': ['कर'],
  'है': [],
  'हैं': [],
  'समय': ['कब', 'सही'],
  'कब': ['समय'],
  'सही': ['समय'],
};

function tokenize(value: string): string[] {
  const rawTokens = normalize(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  const expanded = new Set<string>();
  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    expanded.add(token);
    HINDI_FORM_MAP[token]?.forEach((s) => expanded.add(s));
    INDIC_SYNONYMS[token]?.forEach((s) => expanded.add(s));
    if (i + 1 < rawTokens.length) {
      const next = rawTokens[i + 1];
      const bigramSyns = INDIC_SYNONYMS[`${token} ${next}`] ?? INDIC_SYNONYMS[`${token}_${next}`];
      bigramSyns?.forEach((s) => expanded.add(s));
    }
  }
  return [...expanded];
}

export interface RankOptions {
  /** Floor for the final blended score. Default 0.25 inside rank(). */
  minScore?: number;
  /** Max chunks from the same document in the returned list. Default 2. */
  perDocumentCap?: number;
  /** Drop near-duplicate content. Default true. */
  dedupeContent?: boolean;
}

function contentKey(content: string): string {
  return normalize(content).slice(0, 240);
}

interface NormalizedChunk {
  title: string;
  content: string;
  tags: string;
  tagList: string[];
  crop: string;
  category: string;
  state: string;
  language: string;
  season: string;
}

const chunkCache = new WeakMap<KnowledgeChunk, NormalizedChunk>();

function getNormalizedChunk(chunk: KnowledgeChunk): NormalizedChunk {
  let cached = chunkCache.get(chunk);
  if (!cached) {
    const tagList = (chunk.tags ?? []).map(normalize).filter(Boolean);
    cached = {
      title: normalize(chunk.title),
      content: normalize(chunk.content),
      tags: tagList.join(' '),
      tagList,
      crop: normalize(chunk.crop || ''),
      category: normalize(chunk.category || ''),
      state: normalize(chunk.state || chunk.region || ''),
      language: normalize(chunk.language || ''),
      season: normalize(chunk.season || ''),
    };
    chunkCache.set(chunk, cached);
  }
  return cached;
}

const matchesEither = (a: string, b: string) => Boolean(a && b && (a.includes(b) || b.includes(a)));

function scoreChunk(
  norm: NormalizedChunk,
  queryTokens: string[],
  maxPossibleWeight: number,
  filters: { crop?: string; state?: string; lang?: string; category?: string; season?: string },
  idfWeights?: Map<string, number>,
): number {
  let matched = 0;
  let weighted = 0;

  for (const token of queryTokens) {
    const w = idfWeights?.get(token) ?? 1;
    let tokenWeight = 0;
    if (norm.title.includes(token)) tokenWeight += 3.0 * w;
    if (matchesEither(norm.crop, token)) tokenWeight += 3.0 * w;
    if (norm.tags.includes(token)) tokenWeight += 2.0 * w;
    if (norm.category.includes(token)) tokenWeight += 1.5 * w;
    if (norm.content.includes(token)) tokenWeight += 1.0 * w;

    if (tokenWeight > 0) {
      weighted += tokenWeight;
      matched++;
    }
  }

  if (matched === 0) return 0;

  const lexical = (matched / queryTokens.length) * 0.6 + Math.min(1.0, weighted / maxPossibleWeight) * 0.4;

  let metadata = 0;
  if (filters.crop && matchesEither(filters.crop, norm.crop)) metadata += 0.25;
  if (filters.state && matchesEither(filters.state, norm.state)) metadata += 0.15;
  if (filters.lang && norm.language === filters.lang) metadata += 0.10;
  if (filters.category && norm.category === filters.category) metadata += 0.15;
  if (filters.season && norm.season === filters.season) metadata += 0.10;

  return Math.min(1.0, lexical * 0.7 + metadata * 0.3);
}

export function rank(request: RetrievalRequest, chunks: KnowledgeChunk[], options: RankOptions = {}): RetrievalResult[] {
  const minScore = options.minScore ?? 0.25;
  const perDocumentCap = options.perDocumentCap ?? 2;
  const dedupeContent = options.dedupeContent ?? true;
  const queryTokens = tokenize(request.query);
  if (!queryTokens.length) return [];

  const filters = {
    crop: request.crop ? normalize(request.crop) : undefined,
    state: request.state ? normalize(request.state) : undefined,
    lang: request.language ? normalize(request.language) : undefined,
    category: request.category ? normalize(request.category) : undefined,
    season: request.season ? normalize(request.season) : undefined,
  };
  // IDF weights: rare query words (chemical names, diseases) count more
  // than common words (wheat, soil) that appear in many chunks.
  const df = new Map<string, number>();
  for (const chunk of chunks) {
    const n = getNormalizedChunk(chunk);
    const hay = `${n.title} ${n.crop} ${n.tags} ${n.content}`;
    for (const tok of new Set(queryTokens)) {
      if (hay.includes(tok)) df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }
  const idfWeights = new Map<string, number>();
  for (const tok of queryTokens) {
    const freq = df.get(tok) ?? 0;
    const idf = Math.log(1 + (chunks.length + 1) / (freq + 1));
    idfWeights.set(tok, Math.min(3, Math.max(0.5, idf)));
  }
  const maxPossibleWeight = queryTokens.reduce((sum, tok) => sum + 4.0 * (idfWeights.get(tok) ?? 1), 0);
  const results: RetrievalResult[] = [];

  for (const chunk of chunks) {
    const combined = scoreChunk(getNormalizedChunk(chunk), queryTokens, maxPossibleWeight, filters, idfWeights);
    if (combined < minScore) continue;

    results.push({
      id: chunk.chunkId,
      title: chunk.title,
      source: chunk.source,
      content: chunk.content,
      score: Number(combined.toFixed(3)),
      url: chunk.url,
      state: chunk.state || chunk.region,
      region: chunk.region,
      crop: chunk.crop,
      category: chunk.category,
      language: chunk.language,
      publishedAt: chunk.publishedAt,
    });
  }

  results.sort((a, b) => b.score - a.score);

  // Diversity pass: at most `perDocumentCap` chunks per document, and no
  // near-duplicate content twice. This keeps the top-5 useful for the model.
  const seenContent = new Set<string>();
  const perDoc = new Map<string, number>();
  const diversified: RetrievalResult[] = [];
  for (const r of results) {
    const docKey = r.id.replace(/-\d+$/, '');
    if ((perDoc.get(docKey) ?? 0) >= perDocumentCap) continue;
    if (dedupeContent) {
      const key = contentKey(r.content);
      if (seenContent.has(key)) continue;
      seenContent.add(key);
    }
    perDoc.set(docKey, (perDoc.get(docKey) ?? 0) + 1);
    diversified.push(r);
  }
  return diversified;
}

export function retrieve(request: RetrievalRequest): RetrievalResult[] {
  if (!request.query?.trim()) return [];
  const floor = Number(process.env.RAG_MIN_SCORE ?? 0.25);
  return rank(request, getChunks(), { minScore: Number.isFinite(floor) ? floor : 0.25 }).slice(0, request.limit ?? 5);
}

export function getKnowledgeSlice(request: KnowledgeSyncRequest): KnowledgeChunk[] {
  const normalizedCrops = (request.crops ?? []).map(normalize).filter(Boolean);
  const normalizedState = request.state ? normalize(request.state) : undefined;
  const normalizedSoil = request.soil ? normalize(request.soil) : undefined;
  const limit = request.limit ?? 30;

  const cropMatches: KnowledgeChunk[] = [];
  const secondaryMatches: KnowledgeChunk[] = [];
  const seenIds = new Set<string>();

  for (const chunk of getChunks()) {
    if (seenIds.has(chunk.chunkId)) continue;
    const norm = getNormalizedChunk(chunk);

    const isCropMatch =
      normalizedCrops.length > 0 &&
      normalizedCrops.some(
        (crop) =>
          matchesEither(norm.crop, crop) ||
          norm.tagList.some((t) => matchesEither(t, crop)) ||
          norm.title.includes(crop),
      );

    if (isCropMatch) {
      cropMatches.push(chunk);
      seenIds.add(chunk.chunkId);
      continue;
    }

    const isCoreStandard =
      !norm.crop ||
      norm.crop === 'general' ||
      norm.tagList.includes('general') ||
      norm.tagList.includes('soil') ||
      norm.tagList.includes('ipm');

    const isStateMatch = Boolean(
      normalizedState &&
        (matchesEither(norm.state, normalizedState) || norm.tagList.some((t) => t.includes(normalizedState))),
    );

    const isSoilMatch = Boolean(
      normalizedSoil &&
        (norm.tagList.some((t) => t.includes(normalizedSoil)) || norm.content.includes(normalizedSoil)),
    );

    if ((isStateMatch && isCoreStandard) || isCoreStandard || isSoilMatch) {
      secondaryMatches.push(chunk);
      seenIds.add(chunk.chunkId);
    }
  }

  return [...cropMatches, ...secondaryMatches].slice(0, limit);
}
