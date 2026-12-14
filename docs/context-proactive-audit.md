# KrishiSetu — Context-Aware and Proactive Intelligence Audit

Date: 12 December 2026. Written in simple English (short sentences, active voice).

## Verdict in one paragraph

KrishiSetu is a context-aware chatbot with an on-demand alert screen. It is not yet a proactive intelligence system. The chat pipeline loads the farmer's own farm, field, crops and soil from MongoDB and puts them in the prompt. It does not invent location, soil or area. Crop age from the saved planting date now reaches the prompt. The alert screen makes rules-based alerts only when the farmer opens it. There is no background job, no push delivery, no activity ledger, no long-term memory store and no feedback loop in MongoDB. This audit fixed one P0 data-isolation fault, two P1 faults, and one P1 precision fault in alerts. The rest is recorded as P1–P3 work.

## 1. What exists, what is partial, what is missing

| Part | State | Evidence |
|---|---|---|
| Farmer profile (name, phone, language) | Implemented | `User` model; `preferredLanguage` used by detector fallback |
| Farm / field / crop / soil records | Implemented | `models/index.ts` (User, Farm, Field, Crop, SoilTest, CommunityPost) |
| Crop lifecycle | Partial | `plantingDate`, `stage` text, `expectedHarvestDate` saved; age computed at prompt time (Stage 2 fix); no stage engine per crop beyond wheat CRI |
| Activity records | Missing | No Activity model. No irrigation/fertilizer/spray history table |
| Preferences | Partial | Language only. No quiet hours, alert categories, experience level stored |
| Conversation history | Partial | Client sends history; server keeps last 4 turns for the prompt. Not stored server-side |
| Long-term memory | Missing | No memory store. Structured DB facts are the only memory |
| Weather | Implemented, with failsafe | OpenWeather → Open-Meteo → hardcoded sample (`offline-failsafe`). Alert engine now ignores the sample |
| Mandi prices | Implemented | Live feed used by market alert when district/state match |
| RAG knowledge base | Implemented | Word-match retrieval, IDF, floors, per-doc cap. Context passed is query/intent/language/state/first crop only |
| Chat pipeline | Implemented | Server-DB-only context, intent gating, crop-missing ask-first, output safety filter, deadline + circuit breaker |
| Notifications / alerts | Partial | On-demand `GET /api/v1/assistant/notifications`. No scheduler, no push, no delivery log. Read/dismiss state in browser `localStorage` only |
| Background jobs | Missing | No cron or worker in `server.ts` / `app.ts` |
| Feedback loop | Missing | No accept/reject/outcome endpoint. Ignored alerts are not treated as success or failure (verified) |
| Farmer data isolation | **Fixed in this audit** | See P0 below |

## 2. Data flow today (reactive chat)

```mermaid
flowchart LR
  F[Farmer opens app] --> API[POST /assistant/chat]
  API --> Auth[requireAuthInProduction]
  Auth --> Ctx[getFarmContext ownerId]
  Ctx --> DB[(MongoDB User Farm Field Crop Soil)]
  API --> W[Weather by farm coords only]
  API --> R[RAG retrieve query intent language state crop]
  API --> P[PII-free prompt assembly farmContextToPrompt]
  P --> M[Hybrid or cloud model]
  M --> S[Output safety filter stripInstituteNames]
  S --> A[Answer]
```

## 3. Data flow today (alerts, on demand only)

```mermaid
flowchart LR
  F[Farmer opens Alerts] --> N[GET /notifications]
  N --> Ctx2[getFarmContext ownerId]
  Ctx2 --> DB2[(MongoDB)]
  N --> Rule[Deterministic rules rain fungal soil CRI mandi]
  Rule --> D[Daily unique ids]
  D --> F
  F -. no background job, no push .-> X[No proactive delivery]
```

## 4. Proposed flow (no new infrastructure)

```mermaid
flowchart LR
  DB[(MongoDB structured facts)] --> Ctx[Context assembly intent-gated]
  Ctx --> Rule[Deterministic rules first crop age weather soil]
  Rule -->|not eligible| Q[Ask missing detail]
  Rule -->|eligible| RAG[RAG context-aware retrieval]
  RAG --> LLM[Model with grounded context]
  LLM --> Safe[Output safety]
  Safe -->|farmer asks| Chat[Chat answer]
  Rule -->|scheduled scan| Alert[Stored alert]
  Alert -->|same day same type| Skip[Dedupe skip]
  Alert --> Push[Push when a transport exists]
```

A scheduled scan needs only a timer in the API process or an external cron hitting an internal endpoint. It does not need Kafka or Redis. Push needs a real transport (for example FCM) before it can exist.

## 5. Findings and fixes made

### P0 — Cross-farmer data leak through alerts (Fixed)

- Problem: `generateAIFarmAlerts` called `getFarmContext(options.farmId, ...)` with no owner. `getFarmContext` with no owner returned another farmer's farm. Any caller could read another farmer's farm, crops and soil through alerts.
- Fix: `getFarmContext` returns empty data when `ownerId` is missing. `assistantController.alerts` requires `req.auth.userId` (401 without it) and passes it. `alertEngine` threads `ownerId` through.
- Files: `ai/context/farmContext.ts`, `ai/notifications/alertEngine.ts`, `controllers/assistantController.ts`.
- Test: unit test "makes no alert when owner is missing"; live test: no-token alerts = 401 (4 ms).

### P1 — Chat without farmId had no farm context (Fixed)

- Problem: `getFarmContext` returned empty when no farmId/fieldId was sent, even for an authenticated farmer. The web client usually sends farmId, but API callers and other clients did not get context.
- Fix: when no farmId is given, load the farmer's own newest farm (owner-checked list) and its first field.
- Live proof: chat with no farmId, Hindi, 200 in 4,356 ms hybrid; answer used the saved wheat crop and its age ("बुवाई से 21 दिन", CRI stage). Earlier behaviour would have answered generically.

### P1 — Crop age never reached the model (Fixed)

- Problem: the prompt showed crop name, variety and saved stage text only. `plantingDate` was never converted to days after sowing, so a "what today" question could not use the lifecycle.
- Fix: `farmContextToPrompt` now adds days after sowing from the saved `plantingDate` and expected harvest when present. No stage is invented. The system prompt now tells the model to estimate the stage from age and to say when it is not sure.
- Files: `ai/pipeline/assistantPipeline.ts`.
- Live proof: the Hindi answer above named CRI correctly from age 21 days.

### P1 — Alerts invented crop names and precise chemical doses (Fixed)

- Problem: with no crops, `cropDisplay` fell back to "Wheat & Tomato". The fungal alert named a disease, a chemical and a dose (Mancozeb @ 2g/L) from humidity alone. The soil-pH alert also gave a precise zinc dose.
- Fix: no invented crop name. Fungal alert text is now generic and label-based, with no dose and no disease name. Rain alert works with or without a crop name.
- Note: the soil-pH zinc sentence and the wheat CRI urea sentence (45–50 kg/acre at 20–25 days) remain. Both are fixed values from a saved soil test / official CRI window, not model inventions. They should still be moved behind a reviewed agronomy table before scale (P2).

### P1 — Fake weather could create real alerts (Fixed)

- Problem: when OpenWeather and Open-Meteo both failed, `getWeatherSnapshot` returned a hardcoded sample. The alert engine treated sample humidity/rain as live and could fire rain and fungal alerts.
- Fix: weather alerts fire only when `snapshot.weather.source !== 'offline-failsafe'`.
- Test: unit test with mocked failsafe weather (rain 90%, humidity 95%) produces zero weather/pest alerts.

### P2 — Duplicate alerts (Mitigated, not solved)

- Problem: alert ids were stable per type but had no day key. A dismissed alert id stayed dismissed forever in `localStorage`, and the same advice returned next day under the same id.
- Fix: `withDailyUniqueIds` appends the day key (`ai-alert-rain-irrigation-2026-12-12`) and keeps one alert per type per farm per day. The controller applies it.
- Remaining: true server-side dedupe needs a stored notification record with delivery state (P2).

### P2 — Alerts are pull-only (Not fixed; needs a transport decision)

- No cron, worker, queue or push exists. Alerts appear only when the farmer opens the Alerts screen. This is the main reason KrishiSetu is not yet proactive.
- Smallest correct step: one scheduled scan inside the API (generate + store alerts once per day per farmer), then a push transport (FCM/APNs) when the app ships.
- Priority: P1 for the product goal, P2 for engineering risk. It changes notification behaviour for farmers, so it needs a product decision on channels and quiet hours first.

### P2 — No activity ledger, memory store or feedback (Not fixed here)

- There is no record of irrigation, fertilizer or spray done; no record of recommendations given or their outcomes; no feedback endpoint. Disease follow-up cannot work without these.
- Recommended order: (1) Activity model + endpoints, (2) Recommendation record linked to chat/alert, (3) follow-up question generated from open recommendations, (4) feedback endpoint (applied / not applicable + reason). Structured tables first. Vector memory only if a measured retrieval problem appears.
- Ignoring an alert is never used as proof of success or failure. Verified: no code path reads dismiss state as an outcome.

### P2 — RAG context is thin (Not fixed here)

- Retrieval receives query, intent, language, state and first crop name only. Growth stage, days after sowing and soil condition are not used as retrieval metadata.
- The prompt-side age fix helps reasoning today. Metadata-aware retrieval is the next step when the guide set grows.

### P3 — Advanced memory and prediction (Future)

- Conversation summaries, episodic memory, stage prediction per crop/variety, and weather-impact scoring per crop. Build only after the structured activity + recommendation records exist and can be measured.

## 6. Memory architecture (current vs target)

| Type | Current | Target |
|---|---|---|
| Working memory | Last 4 conversation turns in prompt | Keep. No change |
| Short-term | Client history re-sent each request | Keep, or store server-side with the farmer record |
| Long-term facts | MongoDB User/Farm/Field/Crop/SoilTest rows | Keep as the only source of truth |
| Farm memory | Farm + field rows | Add activity rows per field |
| Crop memory | Crop row (dates, saved stage) | Add age/stage derivation per crop; add intervention history |
| Episodic | None | Recommendation + outcome rows |
| Procedural | RAG guides | Keep. Add crop-stage metadata to guides |

Rules that already hold and must stay: server DB is the only source for farm facts; client context is advisory only; owner check on every farm read; no invented defaults.

## 7. Proactive trigger workflow (verified current state)

| Trigger | Data needed | Mechanism | Delivery | State |
|---|---|---|---|---|
| Rain coming | Live forecast at farm coords | Deterministic rule in alertEngine | Alerts screen only | Implemented (pull) |
| Fungal risk | Live humidity ≥ 65 | Deterministic rule | Alerts screen only | Implemented (pull) |
| Soil pH / low N | Latest soil test | `analyzeSoil` | Alerts screen only | Implemented (pull) |
| Wheat CRI 20–25 days | Wheat + plantingDate | Deterministic rule | Alerts screen only | Implemented (pull) |
| Mandi move | Crop + district/state + live feed | Deterministic rule | Alerts screen only | Implemented (pull) |
| Irrigation / fertilizer reminders | Activity history | — | — | Missing (no activity data) |
| Pest outbreak | Reports + weather + season | — | — | Missing |
| Harvest readiness | plantingDate + duration | — | — | Missing |
| Unresolved follow-up | Recommendation record | — | — | Missing |

## 8. Test scenarios and actual results

Unit tests (`npx vitest run`): 49 passed (36 ai + 9 rag + 4 new alert tests). `npm run eval:ai`: 8/8. `npm run build` and `npx tsc --noEmit`: pass.

Live end-to-end (local MongoDB + RAG 4112 + API 5420, fresh accounts):

| Scenario | Request | Actual result |
|---|---|---|
| Active crop, no farmId | Chat Hindi "मेरी फसल के लिए आज क्या करूँ?" without farmId | 200, 4,356 ms, hybrid, hi, crop_advice. Answer used saved wheat, age 21 days, CRI stage |
| Own alerts | `GET /notifications` as Farmer A | 200, 721 ms, `alerts: []` — no fake-sample weather alert, no invented crop |
| Other farmer isolation | `GET /notifications` as Farmer B (no farm) | 200, 6 ms, `alerts: []` |
| No token | `GET /notifications` without Bearer token | 401 UNAUTHORIZED, 4 ms |
| Failsafe weather (unit) | Mocked sample rain 90%, humidity 95% | Zero weather/pest alerts |
| Missing owner (unit) | `generateAIFarmAlerts` without ownerId | `[]` |
| Daily dedupe (unit) | 3 alerts, 2 same type | 2 alerts, ids carry day key |

Earlier verified behaviour that still holds (from previous sessions): ambiguous timing question asks which crop; no-answer questions abstain; output and RAG-context institute-name stripping; Hindi irrigation retrieval ranking.

## 9. Performance observations (measured, local only)

- Failsafe/offline paths are fast: no-token 401 in 4 ms; empty alerts in 6 ms.
- Chat with context + hybrid model: 4,356 ms end to end on this machine.
- No vector search, embedding or queue overhead exists to measure. Token use is bounded by the prompt assembly (intent-gated farm dossier + last 4 turns + capped RAG context).
- These are local-machine numbers. Do not quote them as production latency.

## 10. Files changed in this audit

| File | Change |
|---|---|
| `services/api/src/ai/context/farmContext.ts` | Owner required; own newest farm fallback when no farmId |
| `services/api/src/ai/notifications/alertEngine.ts` | `ownerId` option; no invented crop names; generic fungal text; failsafe-weather gate; `withDailyUniqueIds` |
| `services/api/src/controllers/assistantController.ts` | 401 without auth on alerts; passes ownerId; applies daily ids |
| `services/api/src/ai/pipeline/assistantPipeline.ts` | Crop age + expected harvest in prompt; stage-estimate instruction |
| `services/api/src/ai/notifications/alertEngine.test.ts` | New: 4 tests (daily ids, failsafe gate, owner guard, no invented crops) |
| `docs/context-proactive-audit.md` | This report |

## 11. Remaining limitations and roadmap

1. P1 (product): scheduled alert generation + stored notifications + push transport. Needs channel and quiet-hours decisions.
2. P2: Activity model and endpoints (irrigation, fertilizer, spray, observation) with owner checks.
3. P2: Recommendation record + follow-up + feedback endpoint. Never infer outcome from ignoring an alert.
4. P2: Server-side notification store with delivery state; replace `localStorage` read/dismiss.
5. P2: RAG metadata (crop, stage band, region) in retrieval; reviewed agronomy table for fixed doses in alerts.
6. P3: Stage prediction per crop/variety, episodic summaries, predictive risk scores — only after 2–5 exist and ROI is measurable.

## 12. Acceptance answers

- Does KrishiSetu understand each farmer? Partly. It loads the farmer's own farm, crops, soil and language from the DB. It now falls back to the farmer's own newest farm and shows crop age. It does not know activities, history or preferences beyond language.
- Does crop lifecycle affect answers? Yes for wheat CRI timing in alerts and now age in chat. No general stage engine.
- Can it act without a user question? No. Alerts are computed on demand when the Alerts screen opens. There is no scheduler or push.
- Are alerts relevant, timely, deduped? Relevant rules only; timely only when opened; dedupe mitigated with daily ids, not solved server-side.
- Is RAG grounded and contextual? Grounded with floors and institute stripping. Contextual metadata is still thin (query/intent/language/state/crop).
- Does feedback improve personalization? No feedback loop exists.
- Is data isolation maintained? Yes after the P0 fix. Every farm read now requires the owner id from the token. No cross-farmer context path remains in chat or alerts.
- Did fixes pass tests? Yes: build 0, tsc 0, vitest 49/49, eval 8/8, plus the live table above.


## 13. Update — outstanding items applied (same day)

The P1/P2 items above were then implemented. Current status:

| Item | Status now |
|---|---|
| Stored alerts | Implemented. `NotificationRecord` rows saved once per day per farmer (unique dedupeKey). `GET /api/v1/notifications` reads today's rows |
| Daily scan | Implemented. In-process timer in `services/alertScan.ts`, enabled only when `ALERT_SCAN_ENABLED=true`. Runs once at start, then every 24h. No Kafka/Redis |
| Alert tiers | Implemented. Every alert carries a tier: `act_now` (high), `plan_today` (medium), `info` (info). `prioritizeAlerts` sorts act_now first and caps the list at 6 |
| Activity records | Implemented. `Activity` model + `/api/v1/activities` CRUD with owner checks. Activities reach the chat prompt only for spray/irrigation/fertilizer/crop intents |
| Recommendation records | Implemented. One open record per chat answer and per stored alert. `POST /api/v1/recommendations/:id/feedback` is the only status writer |
| Feedback loop | Implemented. `applied` / `not_applicable` / `resolved` / `open` + note. Reading or dismissing a notification never changes status (verified live) |
| Push delivery | Still missing. Stored rows show in the app only. No FCM/APNs transport exists yet |

Additional files changed for this update:

| File | Change |
|---|---|
| `services/api/src/models/index.ts` | `Activity`, `Recommendation`, `NotificationRecord` models |
| `services/api/src/services/store.ts` | `db.activities`, `db.recommendations`, `db.notifications`; cascade deletes |
| `services/api/src/services/dayKey.ts` | Shared YYYY-MM-DD helper |
| `services/api/src/services/alertScan.ts` | Daily scan loop |
| `services/api/src/controllers/activityController.ts` | Activity endpoints |
| `services/api/src/controllers/recommendationController.ts` | Recommendation + feedback endpoints |
| `services/api/src/controllers/notificationController.ts` | Stored notification list/read/dismiss |
| `services/api/src/routes/activities.ts`, `recommendations.ts`, `notifications.ts` | Routers, mounted under `/api/v1/` |
| `services/api/src/validation/schemas.ts` | Activity + feedback schemas |
| `services/api/src/ai/notifications/alertEngine.ts` | `tier`, `tierFor`, `prioritizeAlerts`, `persistDailyAlerts` |
| `services/api/src/ai/pipeline/assistantPipeline.ts` | Activities + open recommendations in prompt; chat answers recorded |
| `services/api/src/ai/types.ts`, `ai/context/farmContext.ts` | Activities/open recommendations loaded with context |
| `services/api/src/server.ts`, `app.ts` | Scan start; new routers mounted |

Live results for this update (local MongoDB + RAG 4112 + API 5420):

| Scenario | Actual result |
|---|---|
| Daily scan stored alerts | 2 farms scanned, `saved=4` (2 per farm). Rows carry tier `plan_today`, day key `2026-12-13` |
| Stored notifications list | 200, len=2. First: Mandi Price Wheat, tier `plan_today` |
| Notification read by row id | 200 with `readAt` set. (Bug found and fixed: `mark` matched dedupeKey only; now accepts row id first) |
| Read keeps recommendation status | Statuses unchanged after read: `['applied', 'open', 'open', 'applied']` |
| Activity create | 201. Hindi note saved |
| Hindi chat with activity | 200 in 3,515 ms, hybrid, hi, irrigation. Answer used 21-day wheat age and the saved "पहली सिंचाई" activity |
| Chat recommendation recorded | Open record created; feedback `applied` returned 200 |
| Cross-farmer isolation | Activities for Farmer B without token: 401. Feedback without token: 401 UNAUTHORIZED |
| Live alerts (on demand) | 200, len=2, stable across calls, first tier `plan_today` |

Unit tests after this update: `npx vitest run` = 54 passed (36 ai + 9 rag + 9 alertEngine). `npm run eval:ai` = 8/8. Build passes.

Remaining limits: push transport (FCM/APNs) is still absent, so stored alerts only appear when the farmer opens the app. The web client still keeps read/dismiss state in localStorage; switching it to the server endpoints is client work. Conversation history is still client-sent (last 4 turns), not stored server-side. No deploy has been made from this work.


## 14. Update — web client uses server notifications

The web client no longer keeps read or dismiss state in phone storage. The server is the source of truth.

| Part | Change |
|---|---|
| `api.ai.storedNotifications` | New call: `GET /api/v1/notifications?farmId=` |
| `api.ai.markNotificationRead` | New call: `POST /api/v1/notifications/:id/read` |
| `api.ai.dismissNotification` | New call: `POST /api/v1/notifications/:id/dismiss` |
| `FarmDataContext` | Loads stored rows first. Falls back to live alerts only when no stored row exists. Read/dismiss update local state at once and call the server. Clear-all calls dismiss for each alert |
| `AlertsPage` | Removed scoped phone-storage read/dismiss sets. Read and dismiss now come from server state only |
| `assistantController.alerts` | Live alerts are now also saved with `persistDailyAlerts`, so read/dismiss by alert id works |

Files changed: `apps/farmer-web/src/api.ts`, `apps/farmer-web/src/apiTypes.ts`, `apps/farmer-web/src/context/FarmDataContext.tsx`, `apps/farmer-web/src/alerts/AlertsPage.tsx`, `services/api/src/controllers/assistantController.ts`.

Live results (local MongoDB + RAG 4112 + API 5420, farmer 9801763101):

| Scenario | Actual result |
|---|---|
| Stored rows before live call | 200, len=2, tier `plan_today` |
| Live alerts call | 200, len=2 |
| Stored rows after live call | 200, len=2. No duplicate rows added |
| Read by alert id | 200 with `readAt` set |
| Read by row id | 200 with `readAt` set |
| Dismiss | 200 with `dismissedAt` set |
| Recommendation status after read/dismiss | Unchanged: `['applied']` for that farm |

Checks: API build passes. Web build passes. Unit tests: 60 passed. The built web app still contains the old storage key names only in logout clean-up code. The read/dismiss storage logic is removed from source.

Limit: I did not open the app in a browser to click the buttons. I verified the same server calls the buttons make, and the web build contains those calls. Push delivery still does not exist, so stored alerts appear only when the farmer opens the app.
