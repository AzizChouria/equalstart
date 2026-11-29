"""Build and verify the Path A check (French Pascal -> German Java) once, so later sessions start with it at once.

Run it from backend/, with the same environment as the server (it writes to the server's DB_PATH):
    uv run python scripts/prewarm.py              # does nothing if a verified check is already stored
    uv run python scripts/prewarm.py --refresh    # a new one; the stored check stays if this fails

It goes through the normal route: the mentor writes the check, and the blind solver must agree with every answer key
before anything is stored. The check is verified once and then reused: later sessions do not verify it again.
It prints the questions WITH their answers. Read them before a demo, and keep the output away from students.
"""
import argparse
import json
import os
import sys
from contextlib import closing
from pathlib import Path
from time import perf_counter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import db  # noqa: E402
from app.content import ROOT  # noqa: E402
from app.main import create_app  # noqa: E402
from app.mentor import verified_check_key  # noqa: E402

PREREQUISITE, BACKGROUND, TARGET = "Programming fundamentals", "fr_pascal", "Java"


def prewarm(database, language="fr", refresh=False):
    """Returns (the stored row, whether it was built now). Raises RuntimeError if no check could be verified."""
    client = TestClient(create_app(database))
    key = verified_check_key(PREREQUISITE, BACKGROUND, TARGET, language)

    def stored():
        with closing(db.connect(database)) as connection:
            return connection.execute("SELECT key, payload, verified_at FROM verified_checks WHERE key=?", (key,)).fetchone()

    def post(path, body):
        response = client.post("/api/mentor" + path, json=body)
        if response.status_code != 200:
            raise RuntimeError(response.json().get("message", response.text))
        return response.json()

    previous = stored()
    build = refresh or previous is None
    if build:
        run = post("", {"subject": TARGET, "background": BACKGROUND})
        index = next(i for i, p in enumerate(run["prerequisites"])
                     if " ".join(p["subject"].casefold().split()) == PREREQUISITE.casefold())
        try:
            if previous:  # a stored check would be reused instead of building a new one
                with closing(db.connect(database)) as connection, connection:
                    connection.execute("DELETE FROM verified_checks WHERE key=?", (key,))
            post(f"/{run['id']}/check?language={language}", {"prerequisite_index": index})
        finally:
            if previous:  # only if the build failed: the new check is already stored otherwise
                with closing(db.connect(database)) as connection, connection:
                    connection.execute("INSERT OR IGNORE INTO verified_checks VALUES (?, ?, ?)", previous)
    return stored(), build


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--language", choices=("fr", "en", "de", "ar"), default="fr", help="the explanation language (default: fr)")
    parser.add_argument("--refresh", action="store_true", help="replace the stored check")
    args = parser.parse_args()
    load_dotenv(ROOT / ".env", override=False)
    database = os.getenv("DB_PATH", str(ROOT / "equalstart.db"))  # the same default as create_app()
    print(f"Database: {Path(database).resolve()}")
    start = perf_counter()
    try:
        (_, payload, verified_at), built = prewarm(database, args.language, args.refresh)
    except RuntimeError as exc:
        print(f"Not ready: {exc}", file=sys.stderr)
        return 1
    print(f"Built and verified in {perf_counter() - start:.1f} s" if built else "Already stored", f"(verified at {verified_at} UTC)")
    check = json.loads(payload)
    print(f"\n{check['topic']}\n{check['lesson']}")
    for question, key in check["items"]:
        print(f"\n[{question['id']}, {question['language']}] {question['prompt']}")
        for number, choice in enumerate(question["choices"]):
            print(f"  {'*' if number == key else ' '} {choice}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
