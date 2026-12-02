-- Sales outreach (Cloudflare D1). Apply with:
--   wrangler d1 execute os-sales --remote --file=schema.sql
-- One JSON document holds the portal state (lists, templates, campaigns, rules, day counts).
-- ver is the compare and set counter: a write only lands if nobody wrote since it was read.
-- Do not contact and unsubscribes are kept as SHA-256 hashes inside the document, never raw addresses.
CREATE TABLE IF NOT EXISTS doc (
  k    TEXT PRIMARY KEY,
  v    TEXT NOT NULL,
  ver  INTEGER NOT NULL
);
