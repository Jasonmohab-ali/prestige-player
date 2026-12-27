ALTER TABLE emails ADD COLUMN time_zone TEXT;
ALTER TABLE emails ADD COLUMN page TEXT;
ALTER TABLE emails ADD COLUMN server TEXT;
ALTER TABLE emails ADD COLUMN seat TEXT;
ALTER TABLE emails ADD COLUMN mail_off INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS emails_seat ON emails (seat);

CREATE TABLE IF NOT EXISTS mails (
  video_id TEXT NOT NULL,
  email TEXT NOT NULL,
  kind TEXT NOT NULL,
  session TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  retry_at TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (video_id, email, kind, session)
);
CREATE INDEX IF NOT EXISTS mails_email ON mails (email, at);
CREATE INDEX IF NOT EXISTS mails_retry ON mails (status, retry_at);
