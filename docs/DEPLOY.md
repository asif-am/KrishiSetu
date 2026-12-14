# Harvesta cloud deploy — one server, all services

One server runs everything: web app, API, RAG knowledge service, voice
service, and the MongoDB database. The phone app talks to this one server
over HTTPS.

## What runs where

| Part | Inside the server | Public address |
| --- | --- | --- |
| Web app (nginx) | port 80 | `https://harvesta.fly.dev/` |
| API | port 4000 | `https://harvesta.fly.dev/api/v1/...` |
| Voice | port 4109 | `https://harvesta.fly.dev/voice/...` |
| RAG | port 4102 | internal only (API calls it) |
| MongoDB | port 27017 | internal only |

The front door is Caddy. It listens on port 8080 inside the container and
sends web, API, and voice traffic to the right program, with no redirects.
On Fly.io, Fly adds the HTTPS lock at its edge and forwards plain HTTP to
port 8080. On a VM, put your own TLS proxy in front of port 8080.

## Files

- `fly.toml` — Fly.io settings (one machine, one disk for data).
- `infra/docker/Dockerfile.fly` — builds one image with all programs.
- `infra/docker/supervisord.conf` — starts all programs in the one image.
- `infra/docker/Caddyfile` — HTTP front door on port 8080 (no redirects).
- `infra/docker/nginx.single.conf` — nginx for the single image (local ports).
- `infra/docker/start-api.sh`, `start-voice.sh`, `start-rag.sh` — start scripts
  with safe defaults for every optional setting.
- `infra/docker/docker-compose.prod.yml` — same stack as separate containers
  (used for the local Docker test; also works on any Docker host).
- `infra/docker/.env.example` — every secret name you must set.

## Machine size and cost

I measured the whole stack inside the image on this PC, with a hard memory
cap and the container's own memory counter (cgroup). That counter counts each
page once, so it is the honest number. A sum of per-process memory is not:
the same shared pages are counted again in every process.

Test: 4 to 5 minutes of steady traffic under the production rate limit
(chat, streaming chat, speech out), plus a 5.8 MB upload to speech-in and a
7.4 MB upload to the soil route.

| Limit | Peak used | Requests that failed | Memory kills | Verdict |
| --- | --- | --- | --- | --- |
| 256 MB | 256 MB (hit the cap) | 83 of 130 | 2 | Fails, do not use |
| 512 MB | 276 MB (54%) | 0 of 199 | 0 | Safe, 236 MB free |

So the smallest safe size is `shared-cpu-1x` with 512 MB. Use 1 GB only if you
expect many users at the same time; 1 GB costs $6.70 a month, which is over the
free $5.

You can repeat the test with `bash scripts/mem_test3.sh 512m 18092 300`.

| Item | Cost per month |
| --- | --- |
| `shared-cpu-1x`, 512 MB, always on | $3.69 |
| 1 GB disk | $0.15 |
| **Total** | **$3.84** |

Fly's Free plan includes $5 of usage every month, so this deploy fits inside
it. You pay $0 while the monthly bill stays under $5. A card is still needed
to get the $5. If a month goes over $5, the whole month is charged.

## Deploy to Fly.io (free tier)

Fly.io gives a small free allowance for a tiny machine. You need a Fly.io
account and a payment card on file (Fly.io asks for one even on free plans).

1. Install the Fly CLI: https://fly.io/docs/flyctl/install/
2. `fly auth login`
3. `fly apps create harvesta`
4. `fly volumes create harvesta_data --region bom --size 1`
5. Set the secrets (same names as in `.env.example`):

   ```
   fly secrets set \
     AUTH_SECRET=... \
     ADMIN_SECRET=... \
     MARKET_WEBHOOK_SECRET=... \
     GEMINI_API_KEY=... \
     GROQ_API_KEY=... \
     OPENWEATHER_API_KEY=...
   ```

   `MONGODB_URI` is set for you inside the server
   (`mongodb://127.0.0.1:27017/harvesta`). A random long value works for
   each secret — generate one with any password tool.

   `GROQ_API_KEY` and `OPENWEATHER_API_KEY` are optional. If they are missing,
   the container still starts. It uses Gemini for answers and shows no weather
   data. If `AUTH_SECRET`, `ADMIN_SECRET` or `MARKET_WEBHOOK_SECRET` is missing,
   the container makes a random value and logs a warning. Set them for real use.
6. `fly deploy`
7. Your app is live at `https://harvesta.fly.dev`.

Deployed on 12 December 2026: app `harvesta`, region `sin` (Singapore, the
closest region this account offers), machine `e825d00b4ded08`, 512 MB.
Live checks: `/` 200, `/api/v1/...` 200, `/voice/health` 200.

Note: a rolling deploy replaces the container. For about a minute, the old
container can still answer with its older files. Wait for `fly status` to show
the new version before you test.

## After deploy — point the phone app at the server

Build the Android app with the real addresses:

```
VITE_API_URL=https://harvesta.fly.dev/api/v1
VITE_AI_SERVICE_URL=https://harvesta.fly.dev/api/v1/assistant
VITE_SPEECH_URL=https://harvesta.fly.dev/voice
npm run cap:sync
```

Then open the Android project and build the APK in Android Studio
(or run your existing APK build workflow).

## Alternative: a free VM with Docker (Oracle Cloud Free Tier)

Oracle Cloud Always Free gives a small ARM VM forever (no card expiry
problem after signup, but signup needs a card too).

The machine needs 512 MB of memory at the smallest. 256 MB is too tight.

1. Create an Always Free instance (VM.Standard.A1.Flex, 1 OCPU, 6 GB).
2. Install Docker on it.
3. Clone this repo, copy `infra/docker/.env.example` to `.env`, fill secrets.
4. `docker compose --env-file infra/docker/.env -f infra/docker/docker-compose.prod.yml up -d --build`
5. Put Caddy in front (same `infra/docker/Caddyfile`, with your domain) or
   use the single-image `Dockerfile.fly` with Docker directly.

## Notes

- RAG data: the knowledge file is copied into the image. On Fly.io the
  running copy lives on the disk at `/data/rag/` so new documents survive
  restarts.
- Offline AI (Ollama on port 11434) does **not** run on the server. The
  Offline mode in the app uses the built-in offline ICAR text. This is by
  design for the cloud — see the audit notes.
- Speech-to-text (STT) needs live testing with a real voice. The model
  timeout on the voice service is 15 seconds.
