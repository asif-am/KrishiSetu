import fs from 'node:fs';
import path from 'node:path';
import { chunkDocument } from './chunker.js';
import { addChunks, getStoreStats, hasDocument, saveStoreToDisk } from './store.js';
import { seedDocuments } from './seed.js';
import type { KnowledgeDocument, KnowledgeChunk } from './types.js';

const SCRIPT_RANGES: Array<[number, number, string]> = [
  [0x0900, 0x097f, 'hi'],
  [0x0a80, 0x0aff, 'gu'],
  [0x0980, 0x09ff, 'bn'],
  [0x0b80, 0x0bff, 'ta'],
  [0x0c00, 0x0c7f, 'te'],
  [0x0a00, 0x0a7f, 'pa'],
];

function detectScriptLanguage(text: string): string {
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    const match = SCRIPT_RANGES.find(([min, max]) => code >= min && code <= max);
    if (match) return match[2];
  }
  return 'en';
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

function flushIngestedChunks(chunks: KnowledgeChunk[], logMessage: string): void {
  if (!chunks.length) return;
  addChunks(chunks, false);
  saveStoreToDisk();
  console.log(logMessage);
}

export function ingestCsvAdvice(csvFilePath: string, maxRows = 1000): number {
  if (!fs.existsSync(csvFilePath)) {
    console.warn(`[RAG/Ingest] CSV dataset not found at ${csvFilePath}`);
    return 0;
  }

  const lines = fs.readFileSync(csvFilePath, 'utf-8').replace(/\r\n/g, '\n').split('\n');
  if (lines.length < 2) return 0;

  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const colMap = new Map(headers.map((name, idx) => [name, idx]));
  const getCol = (cols: string[], name: string) => {
    const idx = colMap.get(name);
    return idx !== undefined && idx >= 0 ? cols[idx] : undefined;
  };

  let ingestedCount = 0;
  let rowIndex = 0;
  let lineIdx = 1;
  const chunksToSave: KnowledgeChunk[] = [];

  while (lineIdx < lines.length && rowIndex < maxRows) {
    let rawRow = lines[lineIdx];
    while ((rawRow.match(/"/g) || []).length % 2 !== 0 && lineIdx + 1 < lines.length) {
      rawRow += '\n' + lines[++lineIdx];
    }
    lineIdx++;

    const cols = parseCsvLine(rawRow);
    if (cols.length < 5) continue;

    const id = getCol(cols, 'id') || `in-agri-csv-${rowIndex + 1}`;
    if (hasDocument(id)) {
      rowIndex++;
      continue;
    }

    const crop = getCol(cols, 'crop_primary') || 'general';
    const category = getCol(cols, 'category') || 'agronomy';
    const question = getCol(cols, 'question')?.trim() || '';
    const answer = getCol(cols, 'answer')?.trim() || getCol(cols, 'enhanced_completion')?.trim() || '';
    const region = getCol(cols, 'region') || '';
    const season = getCol(cols, 'season') || '';
    const soil = getCol(cols, 'soil_type') || '';
    const stage = getCol(cols, 'growth_stage') || '';
    const practice = getCol(cols, 'farming_practice') || '';
    const severity = getCol(cols, 'severity') || '';

    if (!answer || answer.length < 30) continue;

    const shortTitle =
      question.split('\n')[0].replace(/^\[[^\]]+\]\s*/, '').slice(0, 90) || `${crop} agronomic advice`;

    const docContent = [
      `TOPIC: ${shortTitle}`,
      crop ? `CROP: ${crop}` : '',
      region ? `AGRO-CLIMATIC REGION: ${region}` : '',
      season ? `SEASON: ${season}` : '',
      soil ? `SOIL TYPE: ${soil}` : '',
      stage ? `GROWTH STAGE: ${stage}` : '',
      'RECOMMENDED AGRONOMIC ACTION:',
      answer,
    ].filter(Boolean).join('\n');

    const doc: KnowledgeDocument = {
      id,
      title: `${crop ? crop.toUpperCase() + ' · ' : ''}${shortTitle}`,
      source: 'ICAR-KVK National Agricultural Advisory Extension',
      content: docContent,
      crop,
      category,
      region,
      state: region.replace(/_/g, ' '),
      season,
      soilType: soil,
      growthStage: stage,
      severity,
      language: detectScriptLanguage(`${question} ${answer}`),
      publishedAt: '2024-2025',
      tags: [crop, category, season, soil, stage, practice, region].filter(Boolean),
    };

    chunksToSave.push(...chunkDocument(doc));
    ingestedCount++;
    rowIndex++;
  }

  flushIngestedChunks(
    chunksToSave,
    `[RAG/Ingest] Successfully ingested ${ingestedCount} documents (${chunksToSave.length} chunks) from CSV.`,
  );
  return ingestedCount;
}

export function ingestKisanvaaniQa(jsonlPath: string, maxItems = 500): number {
  if (!fs.existsSync(jsonlPath)) return 0;

  const lines = fs.readFileSync(jsonlPath, 'utf-8').replace(/\r\n/g, '\n').split('\n');
  let ingested = 0;
  const chunksToSave: KnowledgeChunk[] = [];

  for (let i = 0; i < lines.length && ingested < maxItems; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const item = JSON.parse(line);
      const q = (item.question || '').trim();
      const a = (item.answers || item.answer || '').trim();
      const id = `kv-qa-${i + 1}`;
      if (q.length < 15 || a.length < 35 || hasDocument(id)) continue;

      chunksToSave.push(
        ...chunkDocument({
          id,
          title: q.slice(0, 100),
          source: 'Kisanvaani Verified Agricultural Q&A',
          content: `QUESTION: ${q}\n\nRECOMMENDED PRACTICE: ${a}`,
          category: 'general_agronomy',
          language: detectScriptLanguage(`${q} ${a}`),
          tags: ['agronomy', 'practices', 'farming'],
        }),
      );
      ingested++;
    } catch {
      // ignore malformed lines
    }
  }

  flushIngestedChunks(
    chunksToSave,
    `[RAG/Ingest] Successfully ingested ${ingested} Q&A items from Kisanvaani.`,
  );
  return ingested;
}

export function seedKnowledgeBase(forceReindex = false): void {
  const stats = getStoreStats();
  if (!forceReindex && stats.totalChunks > 20) {
    console.log(`[RAG/Seed] Knowledge base already contains ${stats.totalChunks} chunks across ${stats.uniqueDocuments} documents.`);
    return;
  }

  console.log('[RAG/Seed] Initializing knowledge base indexing...');
  const seedChunks = seedDocuments.flatMap((doc) => (hasDocument(doc.id) ? [] : chunkDocument(doc)));
  if (seedChunks.length > 0) {
    addChunks(seedChunks, false);
    console.log(`[RAG/Seed] Indexed ${seedChunks.length} baseline ICAR standard chunks.`);
  }

  ingestCsvAdvice(path.resolve(process.cwd(), 'data/datasets/qa/indian_agri_advice_multilingual.csv'), 800);
  ingestKisanvaaniQa(path.resolve(process.cwd(), 'data/datasets/qa/kisanvaani_qa.jsonl'), 300);

  saveStoreToDisk();
  const finalStats = getStoreStats();
  console.log(`[RAG/Seed] Indexing complete! Total knowledge base: ${finalStats.totalChunks} chunks in ${finalStats.uniqueDocuments} documents.`);
}
