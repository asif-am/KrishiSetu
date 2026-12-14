import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import { z } from 'zod';
import { retrieve, getKnowledgeSlice } from './retriever.js';
import { seedKnowledgeBase } from './ingester.js';
import { chunkDocument } from './chunker.js';
import { addChunks, deleteDocument, getStoreStats, loadStoreFromDisk } from './store.js';
import type { KnowledgeDocument } from './types.js';

const app = express();

const RAG_API_KEY = process.env.RAG_API_KEY || '';

function requireRagKey(req: Request, res: Response, next: () => void) {
  if (!RAG_API_KEY) return next();
  if (req.get('x-rag-key') === RAG_API_KEY) return next();
  return res.status(401).json({ error: 'Unauthorized.' });
}
const PORT = Number(process.env.RAG_PORT ?? 4102);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(['/ingest', '/reindex', '/documents', '/sync'], requireRagKey);

const retrievalSchema = z.object({
  query: z.string().min(1).max(5000),
  intent: z.string().max(100).optional(),
  language: z.string().max(30).optional(),
  state: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
  crop: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  season: z.string().max(50).optional(),
  soilType: z.string().max(50).optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

const ingestSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(250),
  source: z.string().max(200).optional().default('Agricultural Advisory Bulletin'),
  content: z.string().min(10),
  url: z.string().url().optional(),
  state: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
  crop: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  language: z.string().max(30).optional(),
  season: z.string().max(50).optional(),
  soilType: z.string().max(50).optional(),
  growthStage: z.string().max(80).optional(),
  tags: z.array(z.string()).optional(),
});

const syncSchema = z.object({
  crops: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .transform((val) => (!val ? [] : Array.isArray(val) ? val : val.split(',').map((s) => s.trim()).filter(Boolean))),
  state: z.string().max(100).optional(),
  soil: z.string().max(100).optional(),
  language: z.string().max(30).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

function handleRoute(
  handler: (req: Request, res: Response) => void,
  validationErrorMessage: string,
  serverErrorMessage: string,
  logPrefix: string,
) {
  return (req: Request, res: Response) => {
    try {
      handler(req, res);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: validationErrorMessage, details: error.issues });
      }
      console.error(`[RAG] ${logPrefix}:`, error);
      res.status(500).json({ error: serverErrorMessage });
    }
  };
}

app.get(['/health', '/api/v1/health'], (_req, res) => {
  res.json({ ok: true, service: 'rag', version: '4.0.0', stats: getStoreStats() });
});

app.get('/stats', (_req, res) => {
  res.json({ ok: true, stats: getStoreStats() });
});

app.post(
  '/retrieve',
  handleRoute(
    (req, res) => {
      const request = retrievalSchema.parse(req.body);
      const sources = retrieve(request);
      res.json({ ok: true, query: request.query, count: sources.length, sources });
    },
    'Invalid retrieval request.',
    'RAG retrieval failed.',
    'Retrieval error',
  ),
);

app.post(
  '/ingest',
  handleRoute(
    (req, res) => {
      const payload = Array.isArray(req.body) ? req.body : [req.body];
      let totalChunksAdded = 0;
      const documentIds: string[] = [];

      for (let i = 0; i < payload.length; i++) {
        const data = ingestSchema.parse(payload[i]);
        const docId = data.id || `manual-ingest-${Date.now()}-${i + 1}`;
        const doc: KnowledgeDocument = {
          ...data,
          id: docId,
          source: data.source || 'Verified Agricultural Extension',
        };
        const chunks = chunkDocument(doc);
        if (chunks.length > 0) {
          addChunks(chunks, true);
          totalChunksAdded += chunks.length;
          documentIds.push(docId);
        }
      }

      res.status(201).json({
        ok: true,
        message: `Successfully ingested ${documentIds.length} document(s) (${totalChunksAdded} chunks).`,
        documentIds,
        totalChunksAdded,
        stats: getStoreStats(),
      });
    },
    'Invalid document ingestion payload.',
    'Failed to ingest document.',
    'Ingestion error',
  ),
);

app.delete('/documents/:id', (req, res) => {
  const docId = req.params.id;
  if (!deleteDocument(docId)) {
    return res.status(404).json({ error: `Document ${docId} not found.` });
  }
  res.json({
    ok: true,
    message: `Document ${docId} and its chunks deleted successfully.`,
    stats: getStoreStats(),
  });
});

app.post(
  '/reindex',
  handleRoute(
    (_req, res) => {
      seedKnowledgeBase(true);
      res.json({ ok: true, message: 'Knowledge base re-indexed successfully.', stats: getStoreStats() });
    },
    'Invalid reindex request.',
    'Re-indexing failed.',
    'Reindex failed',
  ),
);

const handleKnowledgeSync = handleRoute(
  (req, res) => {
    const params = syncSchema.parse(req.method === 'GET' ? req.query : req.body);
    const chunks = getKnowledgeSlice(params);
    res.json({
      ok: true,
      count: chunks.length,
      cropsSynced: params.crops,
      stateSynced: params.state,
      chunks,
      timestamp: new Date().toISOString(),
    });
  },
  'Invalid knowledge sync request.',
  'RAG knowledge sync failed.',
  'Knowledge sync error',
);

app.get('/sync', handleKnowledgeSync);
app.post('/sync', handleKnowledgeSync);

if (!loadStoreFromDisk()) {
  seedKnowledgeBase(false);
}

app.listen(PORT, () => {
  console.log(`[RAG] Agricultural Knowledge Engine running on http://localhost:${PORT}`);
  console.log('[RAG] Knowledge Base Status:', getStoreStats());
});
