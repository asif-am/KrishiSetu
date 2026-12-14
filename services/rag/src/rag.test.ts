import { describe, it, expect } from 'vitest';
import { rank } from './retriever.js';
import { chunkDocument } from './chunker.js';
import type { KnowledgeChunk } from './types.js';

const chunk = (over: Partial<KnowledgeChunk>): KnowledgeChunk => ({
  id: 'doc-1', chunkId: 'doc-1-0', chunkIndex: 0,
  title: 'Wheat irrigation', source: 'Guide',
  content: 'Wheat needs irrigation at CRI stage 21 days.',
  crop: 'wheat', category: 'irrigation', language: 'en', tags: ['wheat'],
  ...over,
});

describe('rag rank', () => {
  it('ranks a matching chunk first', () => {
    const chunks = [chunk({}), chunk({ id: 'doc-2', chunkId: 'doc-2-0', title: 'Rice blast', content: 'Rice blast fungus.', crop: 'rice' })];
    const out = rank({ query: 'wheat irrigation CRI', crop: 'wheat' }, chunks);
    expect(out[0]?.id).toBe('doc-1-0');
  });
  it('returns empty for a no-answer query', () => {
    const out = rank({ query: 'quantum blockchain crypto' }, [chunk({})]);
    expect(out).toEqual([]);
  });
  it('caps chunks per document by default', () => {
    const chunks = [0, 1, 2].map((i) => chunk({ chunkId: `doc-1-${i}`, chunkIndex: i, content: `Wheat irrigation point ${i} CRI water.` }));
    const out = rank({ query: 'wheat irrigation' }, chunks);
    expect(out.length).toBeLessThanOrEqual(2);
  });
  it('dedupe removes identical content', () => {
    const chunks = [chunk({}), chunk({ chunkId: 'doc-9-0', id: 'doc-9' })];
    const out = rank({ query: 'wheat irrigation' }, chunks);
    expect(out.length).toBe(1);
  });
});

describe('chunker', () => {
  it('returns no chunks for empty content', () => {
    expect(chunkDocument({ id: 'e', title: 'E', source: 'S', content: '   ' })).toEqual([]);
  });
  it('splits a long document with overlap', () => {
    const doc = { id: 'big', title: 'Big', source: 'S', content: 'Sentence here. '.repeat(400) };
    const out = chunkDocument(doc);
    expect(out.length).toBeGreaterThan(1);
    expect(out.every((c) => c.chunkId.startsWith('big-'))).toBe(true);
  });
});
