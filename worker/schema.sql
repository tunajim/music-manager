CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  genre TEXT NOT NULL,
  tuning TEXT,
  notes TEXT,
  tags_json TEXT,
  rights_status TEXT,
  external_chart_links_json TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS songs_artist_title_idx
  ON songs (artist, title);

CREATE TABLE IF NOT EXISTS pending_additions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  genre TEXT NOT NULL,
  tuning TEXT,
  notes TEXT,
  tags_json TEXT,
  rights_status TEXT,
  external_chart_links_json TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS pending_additions_status_idx
  ON pending_additions (status, created_at);
