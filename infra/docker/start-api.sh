#!/bin/sh
# Start the API inside the single container.
# Every optional setting gets a safe default here, so a missing secret can
# never crash the container. Required secrets get a random value and a warning.
set -e

warn() { echo "[start-api] $*" >&2; }

if [ -z "$AUTH_SECRET" ]; then
  AUTH_SECRET=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
  warn "AUTH_SECRET is not set. Using a random value. Users must log in again after a restart."
fi

if [ -z "$ADMIN_SECRET" ]; then
  ADMIN_SECRET=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
  warn "ADMIN_SECRET is not set. Using a random value."
fi

if [ -z "$MARKET_WEBHOOK_SECRET" ]; then
  MARKET_WEBHOOK_SECRET=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
  warn "MARKET_WEBHOOK_SECRET is not set. Using a random value."
fi

export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-4000}"
export HOST="${HOST:-0.0.0.0}"
export AUTH_REQUIRED="${AUTH_REQUIRED:-true}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost}"
export MONGODB_URI="${MONGODB_URI:-mongodb://127.0.0.1:27017/harvesta}"
export RAG_SERVICE_URL="${RAG_SERVICE_URL:-http://127.0.0.1:4102}"
export AUTH_SECRET ADMIN_SECRET MARKET_WEBHOOK_SECRET

# Optional values: safe defaults, never empty strings that break parsing.
export GEMINI_API_KEY="${GEMINI_API_KEY:-}"
export GEMINI_MODEL="${GEMINI_MODEL:-gemini-3.5-flash-lite}"
export GEMINI_BASE_URL="${GEMINI_BASE_URL:-https://generativelanguage.googleapis.com/v1beta}"
export GROQ_API_KEY="${GROQ_API_KEY:-}"
export GROQ_MODEL="${GROQ_MODEL:-qwen/qwen3.8-27b}"
export GROQ_STT_MODEL="${GROQ_STT_MODEL:-whisper-large-v3-turbo}"
export GROQ_BASE_URL="${GROQ_BASE_URL:-https://api.groq.com/openai/v1}"
export OPENWEATHER_API_KEY="${OPENWEATHER_API_KEY:-}"
export LOCAL_MODEL_URL="${LOCAL_MODEL_URL:-http://127.0.0.1:11434}"
export LOCAL_MODEL_NAME="${LOCAL_MODEL_NAME:-farm-ai-q4}"
export AI_TEMPERATURE="${AI_TEMPERATURE:-0.2}"
export AI_MAX_OUTPUT_TOKENS="${AI_MAX_OUTPUT_TOKENS:-1024}"
export CLERK_SECRET_KEY="${CLERK_SECRET_KEY:-}"
export GOOGLE_CLIENT_ID="${GOOGLE_CLIENT_ID:-}"
export GOOGLE_CLIENT_SECRET="${GOOGLE_CLIENT_SECRET:-}"
export API_PUBLIC_URL="${API_PUBLIC_URL:-}"

exec node services/api/dist/server.js
