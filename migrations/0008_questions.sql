CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL,
  question TEXT NOT NULL,
  name TEXT,
  email TEXT,
  at INTEGER,
  page TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS questions_video ON questions (video_id, created_at);
CREATE INDEX IF NOT EXISTS questions_email ON questions (email);
