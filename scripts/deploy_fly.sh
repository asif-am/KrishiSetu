#!/usr/bin/env bash
# Deploy Harvesta to Fly.io in one run.
# Run this from the repo root, after `fly auth login`.
#
# Usage:  bash scripts/deploy_fly.sh
set -euo pipefail

FLY="${FLY:-$HOME/.fly/bin/flyctl.exe}"
[ -x "$FLY" ] || FLY="flyctl"

APP="harvesta"
REGION="sin"
SECRETS_FILE="infra/docker/.fly-secrets"

echo "== 1. Check login"
if ! "$FLY" auth whoami >/dev/null 2>&1; then
  echo "Not logged in. Run:  $FLY auth signup   (new account)"
  echo "or:                   $FLY auth login    (existing account)"
  exit 1
fi
"$FLY" auth whoami

echo "== 2. Create the app (skip if it exists)"
if ! "$FLY" apps list --json 2>/dev/null | grep -q "\"Name\":\"$APP\""; then
  "$FLY" apps create "$APP" --org personal || true
fi

echo "== 3. Create the data disk (skip if it exists)"
if ! "$FLY" volumes list -a "$APP" --json 2>/dev/null | grep -q "harvesta_data"; then
  "$FLY" volumes create harvesta_data -a "$APP" --region "$REGION" --size 1 --yes
fi

echo "== 4. Load secrets"
if [ ! -f "$SECRETS_FILE" ]; then
  echo "Missing $SECRETS_FILE. Copy infra/docker/.fly-secrets.example and fill it."
  exit 1
fi
"$FLY" secrets import -a "$APP" < "$SECRETS_FILE"

echo "== 5. Deploy"
"$FLY" deploy -a "$APP"

echo "== 6. Check"
"$FLY" status -a "$APP" || true
echo
echo "Live address: https://$APP.fly.dev"
echo "Check health: curl -f https://$APP.fly.dev/ && curl -f https://$APP.fly.dev/api/v1/auth/google/status"
