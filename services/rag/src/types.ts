export interface KnowledgeDocument {
  id: string;
  title: string;
  source: string;
  content: string;

  url?: string;
  state?: string;
  region?: string;
  crop?: string;
  category?: string;
  language?: string;
  season?: string;
  soilType?: string;
  growthStage?: string;
  severity?: string;
  sourceType?: string;
  publishedAt?: string;

  tags?: string[];
}

export interface KnowledgeChunk extends KnowledgeDocument {
  chunkId: string;
  chunkIndex: number;
}

export interface RetrievalRequest {
  query: string;
  intent?: string;
  language?: string;
  state?: string;
  region?: string;
  crop?: string;
  category?: string;
  season?: string;
  soilType?: string;
  limit?: number;
}

export interface RetrievalResult {
  id: string;
  title: string;
  source: string;
  content: string;
  score: number;

  url?: string;
  state?: string;
  region?: string;
  crop?: string;
  category?: string;
  language?: string;
  publishedAt?: string;
}

export interface KnowledgeSyncRequest {
  crops?: string[];
  state?: string;
  soil?: string;
  language?: string;
  limit?: number;
}

export interface KnowledgeSyncResponse {
  ok: boolean;
  count: number;
  cropsSynced: string[];
  stateSynced?: string;
  chunks: KnowledgeChunk[];
  timestamp: string;
}

export interface IngestDocumentRequest {
  id?: string;
  title: string;
  source?: string;
  content: string;
  url?: string;
  state?: string;
  region?: string;
  crop?: string;
  category?: string;
  language?: string;
  season?: string;
  soilType?: string;
  growthStage?: string;
  tags?: string[];
}

export interface IngestResponse {
  ok: boolean;
  documentId: string;
  chunksCount: number;
  totalKnowledgeBaseChunks: number;
}
