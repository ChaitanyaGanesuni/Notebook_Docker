"""The spending ledger. A paid job can only leave the queue inside a budget the owner agreed to."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone

now = lambda: datetime.now(timezone.utc).isoformat(timespec="seconds")


def _budget_table(con):
    con.execute("CREATE TABLE IF NOT EXISTS budgets (id INTEGER PRIMARY KEY, slug TEXT, credits REAL, words TEXT, created_at TEXT)")


def add(con: sqlite3.Connection, slug: str, jobs: list[dict]) -> int:
    """Queue planned jobs. A job already sent is never replaced, so re-planning cannot charge twice."""
    n = 0
    for j in jobs:
        old = con.execute("SELECT status FROM jobs WHERE slug=? AND shot=? AND kind=?", (slug, j["shot"], j["kind"])).fetchone()
        if old and old["status"] != "planned":
            continue
        con.execute("DELETE FROM jobs WHERE slug=? AND shot=? AND kind=?", (slug, j["shot"], j["kind"]))
        con.execute("INSERT INTO jobs (slug,shot,kind,tool,model,request,status,credits,created_at) VALUES (?,?,?,?,?,?,'planned',?,?)",
                    (slug, j["shot"], j["kind"], j["request"]["tool"], j["request"].get("model"), json.dumps(j["request"], ensure_ascii=False), j["credits"], now()))
        n += 1
    con.commit()
    return n


def allow(con, slug: str, credits: float, words: str) -> None:
    if credits <= 0 or not words.strip():
        raise ValueError("A budget needs a positive number of credits and the owner's own words agreeing to it")
    _budget_table(con)
    con.execute("INSERT INTO budgets (slug,credits,words,created_at) VALUES (?,?,?,?)", (slug, credits, words, now()))
    con.commit()


def balance(con, slug: str) -> dict:
    _budget_table(con)
    allowed = con.execute("SELECT COALESCE(SUM(credits),0) FROM budgets WHERE slug=?", (slug,)).fetchone()[0]
    spent = con.execute("SELECT COALESCE(SUM(credits),0) FROM jobs WHERE slug=? AND status!='planned'", (slug,)).fetchone()[0]
    return dict(allowed=allowed, spent=spent, left=allowed - spent)


def send(con, job_id: int) -> dict:
    """Mark a job as sent and return the request. Call this just before the paid call, never after a doubt."""
    j = con.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
    if not j:
        raise LookupError(f"No job {job_id}")
    if j["status"] != "planned":
        raise RuntimeError(f"Job {job_id} is already {j['status']}. Sending it again would charge twice")
    b = balance(con, j["slug"])
    if j["credits"] > b["left"]:
        raise PermissionError(f"Job {job_id} needs about {j['credits']:g} credits; {b['left']:g} of the agreed {b['allowed']:g} are left. Ask the owner")
    con.execute("UPDATE jobs SET status='submitted' WHERE id=?", (job_id,))
    con.commit()
    return json.loads(j["request"])


def finish(con, job_id: int, output: str | None = None, generation_id: str | None = None, credits: float | None = None, failed: bool = False) -> None:
    n = con.execute("UPDATE jobs SET status=?, output=COALESCE(?,output), generation_id=COALESCE(?,generation_id), credits=COALESCE(?,credits) WHERE id=? AND status!='planned'",
                    ("failed" if failed else "done" if output else "submitted", output, generation_id, credits, job_id)).rowcount
    if not n:
        raise LookupError(f"Job {job_id} has not been sent")
    con.commit()


def listing(con, slug: str) -> list[dict]:
    return [dict(r) for r in con.execute("SELECT id, shot, kind, tool, status, credits, generation_id, output FROM jobs WHERE slug=? ORDER BY id", (slug,))]
