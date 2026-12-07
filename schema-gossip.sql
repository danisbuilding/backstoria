-- Gossip for Backstoria. Cloudflare D1 database "backstoria-gossip", bound as DB.
-- Only aggregates and short labels: never names, places, notes, slugs or IPs.

CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

-- One row per visitor per day per kind of page. vid = first 8 bytes of
-- SHA-256(salt | IP | user agent); the salt stays in meta.
CREATE TABLE IF NOT EXISTS visitor_days (
  day TEXT NOT NULL, vid TEXT NOT NULL,
  kind TEXT NOT NULL,            -- home | new | timeline | shared | compare | other
  country TEXT, region TEXT, city TEXT,
  PRIMARY KEY (day, vid, kind)
) WITHOUT ROWID;

-- Page views per day, kind and referring domain ('' = direct).
CREATE TABLE IF NOT EXISTS page_views (
  day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, ref)
) WITHOUT ROWID;

-- One row per thing someone did. detail is a type, view, palette or count.
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, kind TEXT NOT NULL, vid TEXT, detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_activity_at ON activity_log(at);
CREATE INDEX IF NOT EXISTS idx_activity_kind ON activity_log(kind, at);
