"""One SQLite file: competitor research, our productions, their results, and spending."""
from __future__ import annotations

import sqlite3
from pathlib import Path

from . import paths

SCHEMA = """
CREATE TABLE IF NOT EXISTS videos (
  platform TEXT NOT NULL,            -- youtube | instagram
  id TEXT NOT NULL,
  url TEXT NOT NULL,
  title TEXT, description TEXT, transcript TEXT,
  creator TEXT, creator_url TEXT, followers INTEGER, country TEXT,
  creator_videos INTEGER, creator_views INTEGER, creator_joined TEXT,
  views INTEGER, likes INTEGER, comments INTEGER,
  duration_s REAL, published_at TEXT, audio_title TEXT,
  query TEXT,
  sample TEXT NOT NULL,              -- relevance | top_views | creator : how we found it, so statistics can avoid survivor bias
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (platform, id)
);
CREATE VIRTUAL TABLE IF NOT EXISTS video_search USING fts5(
  platform UNINDEXED, id UNINDEXED, title, description, transcript, creator,
  tokenize = "unicode61 remove_diacritics 0 categories 'L* N* Co Mn Mc'"
);
CREATE TABLE IF NOT EXISTS tags (
  platform TEXT, id TEXT, feature TEXT, value TEXT,
  PRIMARY KEY (platform, id, feature)
);
CREATE TABLE IF NOT EXISTS productions (
  slug TEXT PRIMARY KEY, title TEXT, levers TEXT NOT NULL,       -- JSON of creative choices being tested
  status TEXT NOT NULL,              -- draft | approved | uploading | uploaded
  fingerprint TEXT, approved_words TEXT, approved_at TEXT,        -- approval covers one exact file + title + description + time
  platform_id TEXT, publish_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS results (
  slug TEXT, day TEXT, views INTEGER, engaged_views INTEGER, avg_view_pct REAL,
  hook_hold REAL, likes INTEGER, shares INTEGER, comments INTEGER, subs_gained INTEGER,
  retention TEXT, PRIMARY KEY (slug, day)
);
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY, slug TEXT, shot TEXT, kind TEXT, tool TEXT, model TEXT,
  request TEXT NOT NULL, status TEXT NOT NULL,                    -- planned | submitted | done | failed
  generation_id TEXT, output TEXT, credits REAL, created_at TEXT NOT NULL,
  UNIQUE (slug, shot, kind)
);
"""


def connect(path: Path | None = None) -> sqlite3.Connection:
    path = path or paths.DB
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.executescript(SCHEMA)
    return con
