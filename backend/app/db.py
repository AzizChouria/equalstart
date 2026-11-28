"""SQLite snapshots and append-only events, committed together."""
import json
import sqlite3
from pathlib import Path


def connect(path: str):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.execute("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, snapshot TEXT NOT NULL)")
    db.execute("""CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY, session_id TEXT NOT NULL,
        kind TEXT NOT NULL, payload TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
    db.execute("""CREATE TABLE IF NOT EXISTS llm_calls (
        id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL,
        provider TEXT NOT NULL, model TEXT NOT NULL, in_tokens INTEGER NOT NULL,
        out_tokens INTEGER NOT NULL, eur REAL NOT NULL, ms INTEGER NOT NULL,
        status TEXT NOT NULL)""")
    return db


def create_session(path: str, snapshot: dict):
    db = connect(path)
    try:
        with db:
            db.execute("INSERT INTO sessions VALUES (?, ?)",
                       (snapshot["session_id"], json.dumps(snapshot)))
            db.execute("INSERT INTO events(session_id, kind, payload) VALUES (?, ?, ?)",
                       (snapshot["session_id"], "session_created", json.dumps(snapshot)))
    finally:
        db.close()


def get_session(path: str, session_id: str):
    db = connect(path)
    try:
        row = db.execute("SELECT snapshot FROM sessions WHERE id = ?", (session_id,)).fetchone()
        return json.loads(row[0]) if row else None
    finally:
        db.close()


def log_call(path: str, record: dict):
    db = connect(path)
    try:
        with db:
            keys = ("session_id", "role", "provider", "model", "in_tokens", "out_tokens", "eur", "ms", "status")
            db.execute(f"INSERT INTO llm_calls ({','.join(keys)}) VALUES ({','.join('?' for _ in keys)})",
                       [record[key] for key in keys])
    finally:
        db.close()


def session_cost(path: str, session_id: str) -> float:
    db = connect(path)
    try:
        return db.execute("SELECT coalesce(sum(eur), 0) FROM llm_calls WHERE session_id=?",
                          (session_id,)).fetchone()[0]
    finally:
        db.close()


def cost_report(path: str, session_id: str | None):
    db = connect(path)
    try:
        total = db.execute("SELECT coalesce(sum(eur), 0) FROM llm_calls").fetchone()[0]
        where, args = (" WHERE session_id=?", (session_id,)) if session_id else ("", ())
        rows = db.execute("SELECT role, count(*), sum(in_tokens), sum(out_tokens), sum(eur) FROM llm_calls" +
                          where + " GROUP BY role", args).fetchall()
        return {"session_id": session_id, "session_eur": sum(row[4] for row in rows) if session_id else 0,
                "total_eur": total, "by_role": [dict(zip(
                    ("role", "calls", "input_tokens", "output_tokens", "eur"), row)) for row in rows]}
    finally:
        db.close()


def save_attempt(path: str, snapshot: dict, response: dict):
    db = connect(path)
    try:
        with db:
            current = db.execute("SELECT snapshot FROM sessions WHERE id=?", (snapshot["session_id"],)).fetchone()
            if not current or json.loads(current[0])["phase"] != "upload":
                raise ValueError("Session has already advanced")
            changed = db.execute("UPDATE sessions SET snapshot=? WHERE id=? AND json_extract(snapshot, '$.phase')='upload'",
                                 (json.dumps(snapshot), snapshot["session_id"]))
            if changed.rowcount != 1:
                raise ValueError("Session has already advanced")
            db.execute("INSERT INTO events(session_id, kind, payload) VALUES (?, 'attempt', ?)",
                       (snapshot["session_id"], json.dumps(response)))
    finally:
        db.close()
