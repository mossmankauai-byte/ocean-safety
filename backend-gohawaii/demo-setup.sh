#!/bin/sh
# Sets up the GoHawaii demo backend (gohawaii-demo Worker, its own D1 database) and issues three
# made up staff keys, so HTA can watch advisories change from ChatGPT on the review site.
# Run from this folder on a machine signed in to the Cloudflare account (npx wrangler login).
# Safe to run again: it reuses the database and the admin key it made the first time.
# Keys and connector links are written to ../../gohawaii/chatgpt-demo-keys.local.md, never to git.
set -eu
cd "$(dirname "$0")"
OUT="${DEMO_KEYS_FILE:-$HOME/Desktop/OceanSafe/gohawaii/chatgpt-demo-keys.local.md}"
ADMIN_FILE=".dev.vars.demo-admin"
W="npx --yes wrangler@4"

$W whoami >/dev/null || { echo "Sign in first: npx wrangler login"; exit 1; }

if grep -q 'DEMO_DATABASE_ID' wrangler.toml; then
  ID=$($W d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s).find(x=>x.name==="gohawaii-demo");process.stdout.write(r?r.uuid:"")})')
  if [ -z "$ID" ]; then
    $W d1 create gohawaii-demo >/dev/null
    ID=$($W d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s).find(x=>x.name==="gohawaii-demo");process.stdout.write(r?r.uuid:"")})')
  fi
  [ -n "$ID" ] || { echo "Could not create the gohawaii-demo database"; exit 1; }
  sed -i.bak "s/DEMO_DATABASE_ID/$ID/" wrangler.toml && rm -f wrangler.toml.bak
  echo "Demo database: $ID (wrangler.toml updated; commit it)"
fi

$W d1 execute gohawaii-demo --env demo --remote --file=schema.sql >/dev/null
DEPLOY=$($W deploy --env demo 2>&1) || { echo "$DEPLOY"; exit 1; }
URL=$(printf '%s\n' "$DEPLOY" | grep -o 'https://gohawaii-demo[^ ]*workers\.dev' | head -1)
[ -n "$URL" ] || { echo "$DEPLOY"; echo "Deployed, but could not read the Worker address above."; exit 1; }

if [ ! -s "$ADMIN_FILE" ]; then
  openssl rand -hex 24 > "$ADMIN_FILE"
  $W secret put ADMIN_KEY --env demo < "$ADMIN_FILE" >/dev/null
  sleep 5
fi
ADMIN=$(cat "$ADMIN_FILE")

mk() {
  curl -s -X POST "$URL/gh/admin/staff" -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' \
    -d "{\"name\":\"$1\",\"role\":\"$2\",\"org\":\"$3\"}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);if(!j.key){console.error(s);process.exit(1)}process.stdout.write(j.key)})'
}
if [ ! -s "$OUT" ]; then
  K1=$(mk 'Demo Editor (State)' Editor state)
  K2=$(mk 'Demo Approver (State)' Approver state)
  K3=$(mk 'Demo Editor (Kauai County)' Editor kauai)
  mkdir -p "$(dirname "$OUT")"
  cat > "$OUT" <<MD
# GoHawaii ChatGPT demo: keys (made up staff, demo backend only)

Backend: $URL (Worker gohawaii-demo, database gohawaii-demo). Nothing here touches real advisories.
Dashboard in demo mode: https://htagohawaii.netlify.app/gohawaii-dashboard?backend=demo
App in demo mode: https://htagohawaii.netlify.app/?ref=gohawaii&backend=demo

| Person | Role | Dashboard sign in key | ChatGPT connector URL |
|---|---|---|---|
| Demo Editor (State) | Editor, all islands | $K1 | $URL/mcp/$K1 |
| Demo Approver (State) | Approver, all islands | $K2 | $URL/mcp/$K2 |
| Demo Editor (Kauai County) | Editor, Kauai only | $K3 | $URL/mcp/$K3 |

Add to ChatGPT: Settings, Apps and Connectors, Advanced, turn on Developer mode, then Create, paste a
connector URL, Authentication: No authentication. The URL is the key, so share it only with that person.
Turn a key off: curl -X POST $URL/gh/admin/staff -H "Authorization: Bearer \$(cat backend-gohawaii/$ADMIN_FILE)" -d '{"off":"<key>"}'
MD
fi
curl -s "$URL/mcp/$(sed -n 's/^| Demo Editor (State) | Editor, all islands | \([^ ]*\) .*/\1/p' "$OUT")" | head -c 300; echo
echo "Demo backend live at $URL"
echo "Keys and ChatGPT links: $OUT"
