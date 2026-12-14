#!/bin/sh
# Start the RAG knowledge service inside the single container.
set -e

export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-4102}"
export RAG_PORT="${RAG_PORT:-4102}"
export RAG_STORE_PATH="${RAG_STORE_PATH:-/data/rag/knowledge_store.json}"

mkdir -p "$(dirname "$RAG_STORE_PATH")" /app/data/knowledge

if [ ! -f "$RAG_STORE_PATH" ] && [ -f /app/data/knowledge/knowledge_store.json ]; then
  cp /app/data/knowledge/knowledge_store.json "$RAG_STORE_PATH"
  echo "[start-rag] Copied the packaged knowledge file to $RAG_STORE_PATH"
fi

exec node services/rag/dist/server.js
