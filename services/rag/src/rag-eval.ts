/**
 * Offline RAG retrieval eval. No network. No model call.
 * Run in services/rag: npm run eval:rag
 * It loads the real store if present, else the 12 seed documents.
 * Metrics: Recall@K, Precision@K, MRR, MAP, nDCG@K, abstention rate.
 * A case passes when at least one expected document id is in the top K.
 * For no-answer cases the expected result is: no source above the floor.
 */
import fs from 'node:fs';
import path from 'node:path';
import { rank } from './retriever.js';
import type { KnowledgeChunk } from './types.js';

interface EvalCase {
  name: string;
  query: string;
  crop?: string;
  language?: string;
  expectDocIds?: string[];
  expectNone?: boolean;
}

const cases: EvalCase[] = [
  { name: 'wheat irrigation timing', query: 'wheat irrigation CRI stage days after sowing', crop: 'wheat', expectDocIds: ['icar-wheat-irrigation-001'] },
  { name: 'wheat urea dose', query: 'urea DAP dose per acre wheat basal top dressing', crop: 'wheat', expectDocIds: ['icar-wheat-nutrient-002'] },
  { name: 'wheat yellow rust spray', query: 'yellow rust wheat propiconazole spray', crop: 'wheat', expectDocIds: ['icar-wheat-rust-003'] },
  { name: 'rice blast tricyclazole', query: 'rice blast neck blast tricyclazole dose', crop: 'rice', expectDocIds: ['icar-rice-blast-005'] },
  { name: 'mustard aphid neem', query: 'mustard aphid control neem sulfur', crop: 'mustard', expectDocIds: ['icar-mustard-aphid-007'] },
  { name: 'cotton pink bollworm', query: 'cotton pink bollworm pheromone trap', crop: 'cotton', expectDocIds: ['icar-cotton-pest-008'] },
  { name: 'potato late blight', query: 'potato late blight mancozeb foggy weather', crop: 'potato', expectDocIds: ['icar-potato-late-blight-010'] },
  { name: 'soil pH gypsum', query: 'soil pH alkaline gypsum organic carbon', expectDocIds: ['icar-soil-health-011'] },
  { name: 'hindi wheat query', query: 'गेहूं में सिंचाई कब करें', language: 'hi', expectDocIds: ['icar-wheat-irrigation-001'] },
  { name: 'hinglish sarso', query: 'sarso mein keede ke liye kya spray karein', crop: 'mustard', expectDocIds: ['icar-mustard-aphid-007', 'icar-mustard-white-rust-006'] },
  { name: 'no-answer random', query: 'quantum cryptocurrency blockchain trading tips', expectNone: true },
  { name: 'no-answer off-topic', query: 'best treatment for human fever and headache', expectNone: true },
];

function loadChunks(): KnowledgeChunk[] {
  const candidates = [
    process.env.RAG_STORE_PATH ? path.resolve(process.cwd(), process.env.RAG_STORE_PATH) : '',
    path.resolve(process.cwd(), 'data/knowledge/knowledge_store.json'),
    path.resolve(process.cwd(), '../../data/knowledge/knowledge_store.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'));
      if (Array.isArray(data) && data.length) return data as KnowledgeChunk[];
    }
  }
  return [];
}

const chunks = loadChunks();
if (!chunks.length) {
  console.error('No chunk store found. Run the rag service once, or set RAG_STORE_PATH.');
  process.exit(1);
}
console.log(`chunks=${chunks.length} cases=${cases.length}`);

const K = 5;
let recallSum = 0, precSum = 0, rrSum = 0, apSum = 0, ndcgSum = 0, judged = 0, abstainOk = 0, abstainN = 0;
const t0 = Date.now();

for (const c of cases) {
  const results = rank({ query: c.query, crop: c.crop, language: c.language, limit: K }, chunks).slice(0, K);
  const docOf = new Map((chunks as any[]).map((ch) => [ch.chunkId, ch.id]));
  const ranks = results.map((r) => docOf.get(r.id) ?? r.id);
  if (c.expectNone) {
    abstainN++;
    const ok = results.length === 0;
    if (ok) abstainOk++;
    console.log(`${ok ? 'PASS' : 'FAIL'} abstain ${c.name} top=${results[0] ? `${results[0].id} ${results[0].score}` : 'none'}`);
    continue;
  }
  judged++;
  const expected = new Set(c.expectDocIds ?? []);
  const foundDocs = new Set(ranks.filter((id) => expected.has(id)));
  const hits = foundDocs.size;
  const recall = expected.size ? hits / expected.size : 0;
  const precision = results.length ? hits / results.length : 0;
  const firstHit = ranks.findIndex((id) => expected.has(id));
  const rr = firstHit >= 0 ? 1 / (firstHit + 1) : 0;
  // AP and nDCG with binary relevance, ideal list = all expected first.
  let ap = 0;
  if (hits) { let precAtHit = 0; const seenDoc = new Set<string>(); ranks.forEach((id, i) => { if (expected.has(id) && !seenDoc.has(id)) { seenDoc.add(id); precAtHit += seenDoc.size / (i + 1); } }); ap = precAtHit / expected.size; }
  let dcg = 0; { const seenDoc = new Set<string>(); ranks.forEach((id, i) => { if (expected.has(id) && !seenDoc.has(id)) { seenDoc.add(id); dcg += 1 / Math.log2(i + 2); } }); }
  let idcg = 0; for (let i = 0; i < Math.min(expected.size, K); i++) idcg += 1 / Math.log2(i + 2);
  const ndcg = idcg ? dcg / idcg : 0;
  recallSum += recall; precSum += precision; rrSum += rr; apSum += ap; ndcgSum += ndcg;
  const ok = hits > 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c.name} recall=${recall.toFixed(2)} rr=${rr.toFixed(2)} top=${ranks.slice(0, 3).join(',') || 'none'}`);
}

const ms = Date.now() - t0;
console.log(`\nRecall@${K}=${judged ? (recallSum / judged).toFixed(3) : '0'} Precision@${K}=${judged ? (precSum / judged).toFixed(3) : '0'} MRR=${judged ? (rrSum / judged).toFixed(3) : '0'} MAP~=${judged ? (apSum / judged).toFixed(3) : '0'} nDCG@${K}=${judged ? (ndcgSum / judged).toFixed(3) : '0'}`);
console.log(`Abstention ${abstainOk}/${abstainN}  totalMs=${ms}`);
if (judged && recallSum === 0) process.exit(1);
