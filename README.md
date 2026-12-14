# Harvesta

Agronomic advisory platform for Indian farmers. Farm and crop records, hyperlocal weather with a
spray-decision window, soil health card interpretation and fertilizer dosing, mandi prices, a crop
health scanner, and a multilingual assistant whose answers are grounded in ICAR packages of
practices and cite the document they came from.

Live app: https://harvesta.fly.dev

## Stack

| Part | Location | Stack |
| --- | --- | --- |
| Farmer app (views) | `apps/farmer-web` | React 19, Vite, TypeScript, Capacitor (Android) |
| API (models, controllers, routes) | `services/api` | Express 5, TypeScript, MongoDB with Mongoose, JWT, bcryptjs, Zod |
| Retrieval | `services/rag` | Vector store over the ICAR corpus, cosine similarity |
| Voice | `services/voice` | Indic STT/TTS gateway |

## Server layout (MVC)

```
services/api/src/
  config/        env.ts, db.ts (Mongoose connection)
  models/        Mongoose schemas: User, Farm, Field, Crop, SoilTest, CommunityPost, Alert, SyncOperation
  controllers/   request handlers: auth, farm, field, crop, soil, community, sync, weather, market, assistant
  routes/        Express routers, mounted under /api/v1
  middleware/    auth (JWT + optional Clerk), async wrapper
  services/      store (one data layer), weather, market, soil health, AI pipeline
  validation/    Zod schemas

shared/types.d.ts   domain types imported by both the API and the web app
```

Controllers validate input, call `db.<entity>.*` from `services/store.ts`, and answer. The store
uses Mongoose models only. MongoDB is required: when `MONGODB_URI` is missing or the server is down,
the API prints a clear error and exits with code 1. It never writes to a local JSON file.

## Getting started

```bash
npm install
cp .env.example .env          # MongoDB URI, JWT secret, model and weather keys
docker compose -f infra/docker/docker-compose.yml up -d mongo
```

Without Docker, any local MongoDB works. `MONGODB_URI` is required; the API stops at startup if it
is not set, for example `MONGODB_URI=mongodb://127.0.0.1:27017/harvesta`.

Run the services in separate terminals:

```bash
npm run dev:api     # 4000
npm run dev:rag     # 4102
npm run dev:voice   # 4109
npm run dev:web     # 5173
```

The assistant uses a local model through Ollama at `LOCAL_MODEL_URL` by default. Set a cloud key
(`GEMINI_API_KEY` / `GROQ_API_KEY`) to use hosted inference instead. With neither reachable the app
still answers from retrieval and says so rather than inventing advice.

## Checks

```bash
npm run typecheck   # API and web
npm run build       # services and web bundle
npm test            # integration suite in tests/
npm run qa
```

## Android

```bash
npm run build:web
cd apps/farmer-web && npx cap sync android
```

`.github/workflows/build-apk.yml` builds the debug APK.

## Documentation

- `docs/ARCHITECTURE.md` — request flow and service boundaries
- `docs/INTEGRATION-MATRIX.md` — contracts between services and their failure behaviour
- `docs/PRODUCTION_CHECKLIST.md` — what is still open before a real release
- `DESIGN.md` — design system
- `docs/FarmAI_Complete_System_Specification.pdf` — full system specification

## Licence

Course project — not for redistribution.
