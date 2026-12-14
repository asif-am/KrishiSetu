import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inferMissingChunkCrops } from './chunker.js';
import type { KnowledgeChunk } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = process.env.RAG_STORE_PATH
  ? path.resolve(process.cwd(), process.env.RAG_STORE_PATH)
  : path.resolve(__dirname, '../../../data/knowledge/knowledge_store.json');

let chunks: KnowledgeChunk[] = [];
const docIdToChunkIndices = new Map<string, number[]>();
const seenChunkIds = new Set<string>();

function rebuildIndex(): void {
  docIdToChunkIndices.clear();
  seenChunkIds.clear();
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    seenChunkIds.add(chunk.chunkId);
    const indices = docIdToChunkIndices.get(chunk.id) ?? [];
    indices.push(i);
    docIdToChunkIndices.set(chunk.id, indices);
  }
}

export function loadStoreFromDisk(): boolean {
  try {
    if (!fs.existsSync(STORE_PATH)) return false;
    const loaded = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
    if (Array.isArray(loaded) && loaded.length > 0) {
      chunks = inferMissingChunkCrops(loaded);
      rebuildIndex();
      console.log(`[RAG/Store] Loaded ${chunks.length} chunks from persistent store at ${STORE_PATH}`);
      return true;
    }
  } catch (err) {
    console.warn('[RAG/Store] Failed to load store from disk:', err);
  }
  return false;
}

export function saveStoreToDisk(): void {
  try {
    const dir = path.dirname(STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(chunks, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('[RAG/Store] Failed to save store to disk:', err);
  }
}

export function hasDocument(docId: string): boolean {
  return docIdToChunkIndices.has(docId);
}

export function addChunk(chunk: KnowledgeChunk, autoSave = true): void {
  addChunks([chunk], autoSave);
}

export function addChunks(newChunks: KnowledgeChunk[], autoSave = true): void {
  if (!newChunks.length) return;
  inferMissingChunkCrops(newChunks);
  for (const chunk of newChunks) {
    if (seenChunkIds.has(chunk.chunkId)) continue;
    seenChunkIds.add(chunk.chunkId);
    const index = chunks.length;
    chunks.push(chunk);
    const indices = docIdToChunkIndices.get(chunk.id) ?? [];
    indices.push(index);
    docIdToChunkIndices.set(chunk.id, indices);
  }
  if (autoSave) saveStoreToDisk();
}

export function deleteDocument(docId: string): boolean {
  if (!docIdToChunkIndices.has(docId)) return false;
  chunks = chunks.filter((c) => c.id !== docId);
  rebuildIndex();
  saveStoreToDisk();
  return true;
}

export function getChunks(): KnowledgeChunk[] {
  if (chunks.length === 0) loadStoreFromDisk();
  return [...chunks];
}

export function clearStore(): void {
  chunks = [];
  docIdToChunkIndices.clear();
  seenChunkIds.clear();
  saveStoreToDisk();
}

export function getStoreStats() {
  const uniqueDocIds = new Set<string>();
  const sources = new Set<string>();
  const languages = new Set<string>();
  const crops = new Set<string>();
  const states = new Set<string>();
  const categories = new Set<string>();

  for (const item of chunks) {
    uniqueDocIds.add(item.id);
    if (item.source) sources.add(item.source);
    if (item.language) languages.add(item.language);
    if (item.crop) crops.add(item.crop);
    const region = item.state || item.region;
    if (region) states.add(region);
    if (item.category) categories.add(item.category);
  }

  return {
    totalChunks: chunks.length,
    uniqueDocuments: uniqueDocIds.size,
    sourcesCount: sources.size,
    sources: Array.from(sources).slice(0, 15),
    languages: Array.from(languages),
    crops: Array.from(crops).slice(0, 20),
    states: Array.from(states).slice(0, 15),
    categories: Array.from(categories),
    storagePath: STORE_PATH,
  };
}
