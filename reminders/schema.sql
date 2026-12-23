-- Stedel reminders. Safe to run again: it only creates what's missing.
-- subs: one row per phone with reminders on. Only the push address, the time zone and the next due time.
CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, tz TEXT NOT NULL, next_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS subs_next ON subs (next_at);
-- tokens: the server's own signed passes for each push service (no personal data).
CREATE TABLE IF NOT EXISTS tokens (aud TEXT PRIMARY KEY, jwt TEXT NOT NULL, exp INTEGER NOT NULL);
-- stats: daily totals only (reminders sent, addresses dropped, failures).
CREATE TABLE IF NOT EXISTS stats (day TEXT PRIMARY KEY, sent INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0);
