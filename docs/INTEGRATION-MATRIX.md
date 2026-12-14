# V4 Integration Matrix

| Boundary | Contract | Failure behavior |
|---|---|---|
| Web → API | `/api/v1/*` bearer-authenticated | structured HTTP error |
| API → AI pipeline | server-derived identity/context | request rejected on invalid ownership |
| API → RAG | HTTP retrieval | empty/degraded retrieval |
| API → Vision | HTTP analysis | unavailable result / fallback |
| Web → Voice | voice service HTTP | bounded error, no fabricated audio |
| Offline client → API | idempotent sync operations | transaction rollback on conflict/error |
| API → MongoDB | Mongoose models | request failure; no false success |
| API → Redis/infra | internal network | service degradation, not public exposure |
