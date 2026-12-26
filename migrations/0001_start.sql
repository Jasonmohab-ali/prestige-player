CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  config TEXT NOT NULL,
  private INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS views (
  session_id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL,
  title TEXT,
  duration REAL NOT NULL,
  seconds_watched INTEGER NOT NULL,
  percent_reached INTEGER NOT NULL,
  buckets TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS views_video ON views (video_id, created_at);

CREATE TABLE IF NOT EXISTS emails (
  video_id TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (video_id, email)
);
