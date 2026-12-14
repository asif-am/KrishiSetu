# V4 Architecture

Text/voice/image -> multilingual layer -> intent router -> farm context -> hybrid retrieval/live data/vision -> safety gate -> local Q4 or cloud LLM -> response/citations -> neural TTS.

Offline path: local LLM + local RAG cache + local ASR/TTS + local disease inference + encrypted local queue -> sync when online.

Core principle: deterministic systems calculate/validate; RAG supplies evidence; LLM explains and plans language; safety layer can block/escalate.