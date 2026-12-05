# GoHawaii backend

The GoHawaii Dashboard and the GoHawaii link of the app run in two modes:

- **Review** (`gh/config.js` has `api: ''`): posts, place changes and sign-in stay in each browser. Nothing is counted.
- **Live** (`api` set to this Worker): staff sign in with their own key, every browser shares posts and place
  changes, and the app sends visit totals that the Dashboard's Visitors view shows in its first card.

This Worker and its database are separate from the partner telemetry worker (`concierge-guide-api`), so
deploying or changing one never touches the other.

## What it keeps

| Table | Holds | Never holds |
|---|---|---|
| `counts` | totals per Hawaiʻi calendar day, island and kind (visits, beaches opened, tabs, languages, device type, taps out) | an id, an IP address, a location, anything about one visitor |
| `docs` | the posts document and one place-changes document per island, each with a version | |
| `staff` | a SHA-256 of each staff key, with name, role (Editor or Approver) and org (State or a county) | the key itself |
| `audit` | who saved which document, and when | |

Rules the server enforces, whatever the page sends:

- "Who" on every post and log line comes from the key.
- A red advisory goes live only when an Approver who did not write it approves it.
- County staff post and change places only on their own island.
- A save made on an old copy gets `409` and the current version, so two people never overwrite each other.
- Visitors read only live posts, with no staff names and no log.

## Turn it on (about ten minutes)

Run these from this folder, signed in to the Cloudflare account that should own it (`wrangler login`).

1. Create the database, then paste the id it prints into `database_id` in `wrangler.toml`.

   ```bash
   npx wrangler d1 create gohawaii
   ```

2. Create the tables.

   ```bash
   npx wrangler d1 execute gohawaii --remote --file=schema.sql
   ```

3. Set the admin key (a long random string you keep; it only issues staff keys).

   ```bash
   npx wrangler secret put ADMIN_KEY
   ```

4. Put the Dashboard's site in `STAFF_ORIGINS` in `wrangler.toml`, then deploy.

   ```bash
   npx wrangler deploy
   ```

5. Issue one key per person. The key is shown once; send it to that person privately.

   ```bash
   curl -s -X POST https://gohawaii-api.<account>.workers.dev/gh/admin/staff -H "Authorization: Bearer $ADMIN_KEY" -d '{"name":"Full Name","role":"Editor","org":"state"}'
   ```

   `role` is `Editor` or `Approver`. `org` is `state`, `kauai`, `oahu`, `maui` or `hawaii`.
   To turn a key off: `-d '{"off":"<the key>"}'`.

6. **Update `../privacy.html` in the same deploy.** It says the GoHawaii version runs "no visit counter",
   which stops being true here. Replace that sentence (line ~109) with: "The GoHawaii version runs none of
   the three. It sends visit totals to a GoHawaii counter instead: which island, which beaches and places
   were opened, which tabs, the language and the kind of device, added up per day. It sends no id, no
   location and nothing that tells one visitor from another." Add a version line under "Changes".

7. Set `api` in `../gh/config.js` to the Worker's address, bump `GH_ADV_BUILD` in `index.html` and the
   `?b=` on the Dashboard's two `/gh/` script tags (so returning visitors load the new config), and deploy
   the site.

## Assistant connector (ChatGPT, Claude)

`mcp.js` lets a staff member list, draft, post, approve, edit and end advisories from ChatGPT or Claude.
They add it by URL, `https://<worker>/mcp/<their staff key>`, with no other sign-in. Every change goes
through the same rules as the Dashboard (`vetNotices`): who is filled from the key, a red needs a second
person who is an Approver, county staff stay on their own island. The Dashboard log and the audit mark
each change "via assistant". New advisories always start as drafts, so the person sees one before it posts.
The URL is the key: turning the key off cuts the connector too. Places and visitor totals are not in it.

Tests: `node test-mcp.mjs` against `wrangler dev --local`.

### ChatGPT demo for HTA

`sh demo-setup.sh` sets up a second Worker, `gohawaii-demo`, with its own database and three made up
staff (State Editor, State Approver, Kauaʻi County Editor). It writes their keys and ChatGPT links to
`~/Desktop/OceanSafe/gohawaii/chatgpt-demo-keys.local.md`. The review site uses it only in a tab opened
with `?backend=demo` (Dashboard: `/gohawaii-dashboard?backend=demo`, app: `/?ref=gohawaii&backend=demo`);
`?backend=review` goes back. The real backend and the review build are untouched.

## Cost

Free-tier Cloudflare covers a pilot: D1 allows 100,000 row writes a day and the app sends one small batch
per visit (about five rows). Past roughly 20,000 visits a day, move the account to the paid Workers plan.

## Test locally

```bash
npx wrangler d1 execute gohawaii --local --file=schema.sql
```

```bash
npx wrangler dev --local --port 8787
```

```bash
node test-api.mjs
```

`.dev.vars` holds `ADMIN_KEY=local-admin-key-for-testing-only` for local runs; it is not committed.

## Ask (chat)

`POST /gh/chat` is the Dashboard's Ask assistant. The Worker holds the Anthropic key, the model
(`ASK_MODEL` at the top of the Ask block in `worker.js`, `claude-sonnet-5`), the system prompt and the
four tools. The page sends only the conversation and a small context block, and runs each tool itself
after its own confirm. It answers only sites on `STAFF_ORIGINS`, works without sign-in (the review build
has none), and the `GH_CHAT_RL` binding holds one address to 10 questions a minute. The Worker keeps no
text and no address: only one count of questions per Hawaiʻi day (counts, island `all`, metric `ask`),
which stops Ask at 150 model calls a day and 2,000 a month (`ASK_DAY_CAP` and `ASK_MONTH_CAP` in
`worker.js`, or vars of those names). One question uses one to four calls. A request body is capped at
48 KB, one typed message at 1,000 characters, and an answer at 700 tokens. The system prompt keeps Ask to
this Dashboard: anything else gets one fixed sentence and no tool call.
The origin check stops other websites, not a script that fakes the header, so the rate limit and the
daily cap are the cost ceiling. Set a monthly spend limit on the key's Anthropic workspace before
putting the key in: that is the hard one.

Two steps turn it on, from this folder:

```bash
npx wrangler secret put ANTHROPIC_API_KEY
```

```bash
npx wrangler deploy
```

With no key set, the route answers 503 `no_key` and the panel says "Ask is not switched on for this
build." The page finds the route through `ask` in `gh/config.js`.

Local test of the route: run `node test-api.mjs` against `wrangler dev` as above (no key: 403, 503,
429). Then stop it and start it again with a stand-in for the Anthropic API, which the test serves itself
on port 18799, so no paid call is made:

```bash
rm -rf /tmp/gh-ask-stub && npx wrangler d1 execute gohawaii --local --persist-to /tmp/gh-ask-stub --file=schema.sql
```

```bash
npx wrangler dev --local --port 18792 --persist-to /tmp/gh-ask-stub --var ANTHROPIC_API_KEY:test-key --var ASK_UPSTREAM:http://127.0.0.1:18799 --var ASK_DAY_CAP:3 --var ASK_MONTH_CAP:2
```

```bash
ASK=stub node test-api.mjs http://127.0.0.1:18792
```

Wait a minute between the two runs: the local rate limits share their state.
