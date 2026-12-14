#!/usr/bin/env bash
# Long memory test: 5 minutes of steady real traffic under the production
# rate limit (120 requests a minute), plus the largest allowed uploads.
# Reads the container's own cgroup counters, which count each page once.
set -uo pipefail

CAP="${1:-512m}"
PORT="${2:-18092}"
SECONDS_RUN="${3:-300}"
NAME="harvesta-mem3-$CAP"
TMPD="infra/docker/tmp_mem"
mkdir -p "$TMPD"

docker rm -f "$NAME" >/dev/null 2>&1
docker run -d --name "$NAME" --memory="$CAP" --memory-swap="$CAP" -p "$PORT:8080" harvesta-fly:test >/dev/null
sleep 40
BASE="http://localhost:$PORT"
echo "== cap $CAP, run ${SECONDS_RUN}s"

TOKEN=$(curl -s -m 15 -X POST "$BASE/api/v1/auth/register" -H 'Content-Type: application/json' \
  -d "{\"phone\":\"9777$(date +%H%M%S | cut -c1-6)\",\"pin\":\"1234\",\"name\":\"Long Test\"}" \
  | python -c "import sys,json;print(json.load(sys.stdin).get('token',''))" 2>/dev/null)
echo "token length: ${#TOKEN}"

python -c "
import base64, json
json.dump({'audioBase64': base64.b64encode(b'\x00' * 4500000).decode(), 'mimeType': 'audio/wav', 'language': 'en'}, open('$TMPD/big_stt.json','w'))
json.dump({'imageBase64': base64.b64encode(b'\xff' * 5800000).decode(), 'fieldId': 'x'}, open('$TMPD/big_soil.json','w'))
"
echo "upload files: stt $(du -h "$TMPD/big_stt.json" | cut -f1), soil $(du -h "$TMPD/big_soil.json" | cut -f1)"

END=$(( $(date +%s) + SECONDS_RUN ))
N=0; BAD=0; UP_DONE=0
while [ "$(date +%s)" -lt "$END" ]; do
  case $(( N % 4 )) in
    0|1)
      CODE=$(curl -s -m 120 -o /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/assistant/chat" \
        -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
        -d '{"message":"When should I give the first water and urea to wheat?","preferredModel":"local","language":"en"}')
      ;;
    2)
      CODE=$(curl -s -m 120 -o /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/assistant/chat/stream" \
        -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
        -d '{"message":"How do I stop yellow rust in wheat?","preferredModel":"cloud","language":"en"}')
      ;;
    3)
      CODE=$(curl -s -m 120 -o /dev/null -w "%{http_code}" -X POST "$BASE/voice/tts" \
        -H 'Content-Type: application/json' \
        -d '{"text":"Your wheat crop needs water and a little urea today. Spray in the evening.","language":"en"}')
      ;;
  esac
  N=$((N+1))
  case "$CODE" in 200|201) ;; *) BAD=$((BAD+1));; esac

  # One round of big uploads after the first minute.
  if [ "$UP_DONE" -eq 0 ] && [ "$N" -ge 20 ]; then
    UP_DONE=1
    echo "big stt  -> $(curl -s -m 120 -o /dev/null -w '%{http_code}' -X POST "$BASE/voice/stt" -H 'Content-Type: application/json' --data-binary @"$TMPD/big_stt.json")"
    echo "big soil -> $(curl -s -m 120 -o /dev/null -w '%{http_code}' -X POST "$BASE/api/v1/soil/analyze" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' --data-binary @"$TMPD/big_soil.json")"
    echo "peak after uploads: $(docker exec "$NAME" sh -c 'echo $(( $(cat /sys/fs/cgroup/memory.peak) / 1024 / 1024 ))') MB"
  fi

  case $(( N % 20 )) in
    0) echo "  ... $N requests, $BAD not 200, peak so far $(docker exec "$NAME" sh -c 'echo $(( $(cat /sys/fs/cgroup/memory.peak) / 1024 / 1024 ))') MB";;
  esac
  sleep 0.7
done

echo "== total requests: $N, not 200: $BAD"
docker exec "$NAME" sh -c '
  echo "limit   : $(( $(cat /sys/fs/cgroup/memory.max) / 1024 / 1024 )) MB"
  echo "current : $(( $(cat /sys/fs/cgroup/memory.current) / 1024 / 1024 )) MB"
  echo "peak    : $(( $(cat /sys/fs/cgroup/memory.peak) / 1024 / 1024 )) MB"
  echo "anon    : $(( $(grep -E "^anon " /sys/fs/cgroup/memory.stat | awk "{print \$2}") / 1024 / 1024 )) MB"
  echo "file    : $(( $(grep -E "^file " /sys/fs/cgroup/memory.stat | awk "{print \$2}") / 1024 / 1024 )) MB"
  echo "oom_kill: $(grep -E "^oom_kill " /sys/fs/cgroup/memory.events | awk "{print \$2}")"
  echo "high    : $(grep -E "^high " /sys/fs/cgroup/memory.events | awk "{print \$2}")"
'
docker ps -a --filter "name=$NAME" --format '{{.Status}}'
echo "crashes: $(docker logs "$NAME" 2>&1 | grep -ciE 'killed|out of memory|Cannot start')"
rm -rf "$TMPD"
