"""SQLite persistence for jobs, their assets and their event log."""

import json
import sqlite3
import time
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from src.models import Asset, AssetKind, Job, JobConfig, JobStatus, ScenePlan, Story, Timeline

SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs (
    job_id TEXT PRIMARY KEY,
    status TEXT NOT NULL,
    progress REAL NOT NULL DEFAULT 0,
    config TEXT NOT NULL,
    story TEXT, plan TEXT, timeline TEXT,
    approved INTEGER NOT NULL DEFAULT 0,
    failed_stage TEXT, error TEXT,
    message TEXT NOT NULL DEFAULT '',
    warnings TEXT NOT NULL DEFAULT '[]',
    worker_id TEXT, heartbeat REAL,
    cancel_requested INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assets (
    job_id TEXT NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    kind TEXT NOT NULL, scene_id TEXT NOT NULL DEFAULT '',
    path TEXT NOT NULL, fingerprint TEXT NOT NULL, size INTEGER NOT NULL,
    provider TEXT NOT NULL, is_placeholder INTEGER NOT NULL, meta TEXT NOT NULL,
    PRIMARY KEY (job_id, kind, scene_id)
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id TEXT NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    created_at TEXT NOT NULL, level TEXT NOT NULL, stage TEXT NOT NULL, message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_by_job ON events(job_id, id);
"""

_JSON_COLUMNS = {"config": JobConfig, "story": Story, "plan": ScenePlan, "timeline": Timeline}
_UPDATABLE = {"status", "progress", "config", "story", "plan", "timeline", "approved",
              "failed_stage", "error", "message", "warnings"}


def _now() -> str:
    return datetime.now(UTC).isoformat()


class Database:
    """Opens one connection per operation, so it is safe to share between threads and processes."""

    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.executescript(SCHEMA)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    # --- jobs -----------------------------------------------------------------

    def create_job(self, job: Job) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO jobs (job_id, status, config, created_at, updated_at) VALUES (?,?,?,?,?)",
                (job.job_id, job.status, job.config.model_dump_json(), job.created_at.isoformat(), _now()),
            )

    def get_job(self, job_id: str) -> Job | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        return self._to_job(row) if row else None

    def list_jobs(self, limit: int = 100) -> list[Job]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM jobs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        return [self._to_job(row) for row in rows]

    def update_job(self, job_id: str, **fields) -> None:
        unknown = set(fields) - _UPDATABLE
        if unknown:
            raise ValueError(f"Unknown job fields: {unknown}")
        values = []
        for name, value in fields.items():
            if name in _JSON_COLUMNS and value is not None:
                value = value.model_dump_json()
            elif name == "warnings":
                value = json.dumps(value, ensure_ascii=False)
            values.append(value)
        assignments = ", ".join(f"{name}=?" for name in fields)
        with self._connect() as conn:
            conn.execute(f"UPDATE jobs SET {assignments}, updated_at=? WHERE job_id=?", (*values, _now(), job_id))

    def delete_job(self, job_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM jobs WHERE job_id=?", (job_id,))

    @staticmethod
    def _to_job(row: sqlite3.Row) -> Job:
        parsed = {name: model.model_validate_json(row[name]) if row[name] else None
                  for name, model in _JSON_COLUMNS.items()}
        return Job(
            job_id=row["job_id"], status=JobStatus(row["status"]), progress=row["progress"],
            approved=bool(row["approved"]), failed_stage=row["failed_stage"], error=row["error"],
            message=row["message"], warnings=json.loads(row["warnings"]), heartbeat=row["heartbeat"],
            created_at=row["created_at"], updated_at=row["updated_at"], **parsed,
        )

    # --- worker lock ------------------------------------------------------------
    # A heartbeat rather than a process id: checking a pid is unsafe on Windows and
    # meaningless after a container restart.

    def claim_job(self, job_id: str, worker_id: str, stale_after: float) -> bool:
        now = time.time()
        with self._connect() as conn:
            cursor = conn.execute(
                "UPDATE jobs SET worker_id=?, heartbeat=?, cancel_requested=0 "
                "WHERE job_id=? AND (worker_id IS NULL OR heartbeat < ?)",
                (worker_id, now, job_id, now - stale_after),
            )
            return cursor.rowcount == 1

    def beat(self, job_id: str, worker_id: str) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE jobs SET heartbeat=? WHERE job_id=? AND worker_id=?",
                         (time.time(), job_id, worker_id))

    def release_job(self, job_id: str, worker_id: str) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE jobs SET worker_id=NULL, heartbeat=NULL WHERE job_id=? AND worker_id=?",
                         (job_id, worker_id))

    def request_cancel(self, job_id: str) -> None:
        with self._connect() as conn:
            conn.execute("UPDATE jobs SET cancel_requested=1 WHERE job_id=?", (job_id,))

    def cancel_requested(self, job_id: str) -> bool:
        with self._connect() as conn:
            row = conn.execute("SELECT cancel_requested FROM jobs WHERE job_id=?", (job_id,)).fetchone()
        return bool(row and row[0])

    # --- assets -------------------------------------------------------------------

    def put_asset(self, job_id: str, asset: Asset) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO assets VALUES (?,?,?,?,?,?,?,?,?)",
                (job_id, asset.kind, asset.scene_id, asset.path, asset.fingerprint, asset.size,
                 asset.provider, int(asset.is_placeholder), json.dumps(asset.meta, ensure_ascii=False)),
            )

    def get_asset(self, job_id: str, kind: AssetKind, scene_id: str = "") -> Asset | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM assets WHERE job_id=? AND kind=? AND scene_id=?",
                               (job_id, kind, scene_id)).fetchone()
        return self._to_asset(row) if row else None

    def list_assets(self, job_id: str, kind: AssetKind | None = None) -> list[Asset]:
        query, args = "SELECT * FROM assets WHERE job_id=?", [job_id]
        if kind:
            query, args = query + " AND kind=?", [job_id, kind]
        with self._connect() as conn:
            return [self._to_asset(row) for row in conn.execute(query + " ORDER BY kind, scene_id", args)]

    def delete_asset(self, job_id: str, kind: AssetKind, scene_id: str = "") -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM assets WHERE job_id=? AND kind=? AND scene_id=?", (job_id, kind, scene_id))

    @staticmethod
    def _to_asset(row: sqlite3.Row) -> Asset:
        return Asset(kind=row["kind"], scene_id=row["scene_id"], path=row["path"], size=row["size"],
                     fingerprint=row["fingerprint"], provider=row["provider"],
                     is_placeholder=bool(row["is_placeholder"]), meta=json.loads(row["meta"]))

    # --- events ---------------------------------------------------------------------

    def add_event(self, job_id: str, stage: str, message: str, level: str = "INFO") -> None:
        with self._connect() as conn:
            conn.execute("INSERT INTO events (job_id, created_at, level, stage, message) VALUES (?,?,?,?,?)",
                         (job_id, _now(), level, stage, message))

    def list_events(self, job_id: str, limit: int = 200) -> list[dict]:
        with self._connect() as conn:
            rows = conn.execute("SELECT created_at, level, stage, message FROM events WHERE job_id=? "
                                "ORDER BY id DESC LIMIT ?", (job_id, limit)).fetchall()
        return [dict(row) for row in rows]
