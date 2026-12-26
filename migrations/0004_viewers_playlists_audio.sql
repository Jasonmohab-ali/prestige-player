ALTER TABLE views ADD COLUMN viewer TEXT;
CREATE INDEX IF NOT EXISTS views_viewer ON views (viewer);

CREATE TABLE IF NOT EXISTS playlists (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  config TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audio (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  seconds REAL NOT NULL,
  segments TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
