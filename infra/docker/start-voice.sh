#!/bin/sh
# Start the voice service inside the single container.
# Optional settings default here so a missing secret never crashes the container.
set -e

export NODE_ENV="${NODE_ENV:-production}"
export PORT="${PORT:-4109}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost}"

export GEMINI_API_KEY="${GEMINI_API_KEY:-}"
export GROQ_API_KEY="${GROQ_API_KEY:-}"
export GROQ_BASE_URL="${GROQ_BASE_URL:-https://api.groq.com/openai/v1}"
export GROQ_STT_MODEL="${GROQ_STT_MODEL:-whisper-large-v3-turbo}"

export STT_PROVIDER="${STT_PROVIDER:-gemini}"
export STT_MODEL="${STT_MODEL:-gemini-3.5-flash-lite}"
export AI_PROVIDER="${AI_PROVIDER:-gemini}"
export AI_MODEL="${AI_MODEL:-gemini-3.5-flash-lite}"
export TTS_PROVIDER="${TTS_PROVIDER:-gemini}"
export TTS_MODEL="${TTS_MODEL:-gemini-3.1-flash-tts-preview}"
export TTS_VOICE="${TTS_VOICE:-Kore}"
export LOCAL_VOICE_URL="${LOCAL_VOICE_URL:-http://127.0.0.1:4110}"
export PYTHON_EXECUTABLE="${PYTHON_EXECUTABLE:-python3}"

exec node services/voice/dist/voice.js
