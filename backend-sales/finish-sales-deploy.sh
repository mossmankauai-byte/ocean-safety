#!/bin/bash
# Sales outreach backend: create the D1 database and table, publish the os-sales Worker,
# set its sign-in token, and read every step back. Run from Nick's own terminal, after the
# Deploy Desk says GO. Safe to re-run: every step checks before it acts.
#   bash backend-sales/finish-sales-deploy.sh
#
# It asks for the Company Map password once, hashes it here, and hands only the hash to
# Cloudflare. The password is never written to disk or to the log.
# Sending stays off: wrangler.toml ships SEND = "off" and no RESEND_API_KEY is set here.
set -uo pipefail
W=$(command -v wrangler || ls ~/.npm/_npx/*/node_modules/.bin/wrangler 2>/dev/null | head -1)
DIR=$(cd "$(dirname "$0")" && pwd)
URL=https://os-sales.oceansafe-hi.workers.dev
LOG=$DIR/finish-sales-$(date +%Y-%m-%d-%H%M).log
die(){ echo "STOPPED: $*" | tee -a "$LOG"; exit 1; }
say(){ echo "$*" | tee -a "$LOG"; }
cd "$DIR" || die "no $DIR"
[ -x "$W" ] || die "no wrangler found"
dbid(){ $W d1 list --json 2>>"$LOG" | python3 -c 'import sys,json;print(next((d["uuid"] for d in json.load(sys.stdin) if d["name"]=="os-sales"),""))'; }

say "== 1. signed in?"
$W whoami 2>&1 | grep -q "nick@oceansafety.app" || die "run: $W login"

say "== 2. database"
if grep -q 'database_id = "REPLACE_ME"' wrangler.toml; then
  ID=$(dbid)
  if [ -z "$ID" ]; then $W d1 create os-sales >>"$LOG" 2>&1 || die "d1 create failed (see $LOG)"; ID=$(dbid); fi
  [ -n "$ID" ] || die "no database id came back"
  sed -i '' "s/database_id = \"REPLACE_ME\"/database_id = \"$ID\"/" wrangler.toml
fi
say "database: $(grep -o 'database_id = "[^"]*"' wrangler.toml)"
$W d1 execute os-sales --remote --file=schema.sql >>"$LOG" 2>&1 || die "schema failed (see $LOG)"
T=$($W d1 execute os-sales --remote --json --command "SELECT name FROM sqlite_master WHERE type='table' AND name='doc'" 2>>"$LOG" | grep -o '"name": *"doc"')
say "read back: $T"
[ -n "$T" ] || die "doc table not there"

say "== 3. publish the Worker (SEND is $(grep -o 'SEND = "[^"]*"' wrangler.toml))"
grep -q 'SEND = "off"' wrangler.toml || die "SEND is not off in wrangler.toml. Turning sending on is a separate, deliberate step."
$W deploy >>"$LOG" 2>&1 || die "deploy failed (see $LOG)"

say "== 4. sign-in token from the Company Map password"
read -r -s -p "Company Map password (not shown, not saved): " PW; echo
[ -n "$PW" ] || die "no password typed"
TOKEN=$(printf 'os-sales:%s' "$PW" | shasum -a 256 | cut -d' ' -f1)
unset PW
printf '%s' "$TOKEN" | $W secret put SALES_TOKEN >>"$LOG" 2>&1 || die "secret put failed"

say "== 5. read back the live Worker"
for i in $(seq 1 24); do
  R=$(curl -s -m 10 -H "Authorization: Bearer $TOKEN" "$URL/state")
  echo "$R" | grep -q '"ok":true' && break; sleep 5
done
unset TOKEN
say "GET /state with token: $(echo "$R" | head -c 80)"
echo "$R" | grep -q '"ok":true' || die "token not accepted after 2 minutes"
echo "$R" | grep -q '"siteSend":false' || die "siteSend is not false. Stop and check wrangler.toml."
NOKEY=$(curl -s -o /dev/null -w '%{http_code}' -m 10 "$URL/state")
say "GET /state with no token: $NOKEY (want 401)"
[ "$NOKEY" = "401" ] || die "state is not locked"
say "DONE. Sales backend is live at $URL with sending off."
