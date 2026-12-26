ALTER TABLE media ADD COLUMN protected INTEGER NOT NULL DEFAULT 0;
UPDATE media SET protected = 1 WHERE private = 1;

CREATE TABLE IF NOT EXISTS plays (
  code TEXT PRIMARY KEY,
  media_id TEXT NOT NULL,
  viewer TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
