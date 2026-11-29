"""Verified once, then reused: the check cache in mentor.py, scripts/prewarm.py, and the bridge's redraft rule."""
import importlib.util
import json
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import db
from app.llm import LLMUnavailable, Router
from app.main import create_app
from app.mentor import read_run
from app.schemas import MentorPlan, QuizSolutions
from test_students import seed_course

spec = importlib.util.spec_from_file_location("prewarm", Path(__file__).parents[1] / "scripts" / "prewarm.py")
prewarm_script = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prewarm_script)
prewarm = prewarm_script.prewarm


@pytest.fixture
def mentor(tmp_path, monkeypatch):
    """`calls` lists the mentor's work; set `reject` to the number of drafts the solver should turn down."""
    class World:
        database = str(tmp_path / "mentor.db")
        solved, reject = 0, 0

    world = World()
    world.drafts = []

    def call(self, role, messages, mode, result_type, session_id, *, validate=None, schema=None, **kwargs):
        if result_type is MentorPlan:
            result = result_type(prerequisites=[{"subject": name, "reason": "A useful foundation.", "search_terms": ["term"] * 6}
                                                for name in ("Programming fundamentals", "Logic", "Discrete mathematics")])
        elif result_type is QuizSolutions:
            world.solved += 1
            wrong = world.reject > 0
            world.reject -= wrong
            result = result_type(solutions=[{"id": q["id"], "explanation": "It follows.", "choice": "__ambiguous__" if wrong else "right"}
                                            for q in messages["questions"]])
            try:
                validate(result)
            except ValueError as exc:
                raise LLMUnavailable() from exc  # what the real router does once no solver agrees
            return result
        else:
            world.drafts.append(dict(messages))
            stages = schema["properties"]["questions"]["items"]["properties"]["id"]["enum"]
            concept = next(iter(messages["concepts"]), "no_material")
            result = result_type.model_validate({
                "source_concept_id": concept, "topic": "Assignment", "target_connection": "Used in Java.", "lesson": "A lesson.",
                "questions": [{"id": stage, "prompt": f"Question {stage} of draft {len(world.drafts)}?", "correct_answer": "right",
                               "distractor_1": "wrong 1", "distractor_2": "wrong 2"} for stage in stages]})
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", call)
    client = TestClient(create_app(world.database))

    def plan(subject="Java", background="fr_pascal", **extra):
        return client.post("/api/mentor", json={"subject": subject, "background": background, **extra}).raise_for_status().json()

    def check(run, language="fr", index=0):
        return client.post(f"/api/mentor/{run['id']}/check?language={language}", json={"prerequisite_index": index})

    def stored(run, index=0):
        with closing(db.connect(world.database)) as connection:
            return read_run(connection, run["id"])["checks"][str(index)]

    world.client, world.plan, world.check, world.stored = client, plan, check, stored
    return world


def saved_rows(world):
    with closing(db.connect(world.database)) as connection:
        return connection.execute("SELECT key, payload, verified_at FROM verified_checks").fetchall()


def test_a_fresh_session_reuses_the_verified_check_without_any_model_call(mentor):
    first, second = mentor.plan(), mentor.plan()
    one = mentor.check(first).raise_for_status().json()
    answer = {"question_id": "foundation", "choice": 0, "assessment_source": "ai", "assessment_id": one["assessment_id"]}
    mentor.client.post(f"/api/mentor/{first['id']}/answer", json=answer).raise_for_status()
    two = mentor.check(second).raise_for_status().json()
    assert (len(mentor.drafts), mentor.solved) == (1, 2)      # Haiku, then Sonnet's confirmation, once
    assert two["question"] == one["question"] and set(two["question"]) == {"id", "prompt", "choices", "language"}
    # The run's own copy: the same questions and keys, but another id and none of the first student's answers.
    a, b = mentor.stored(first), mentor.stored(second)
    assert [a[k] for k in ("items", "lesson", "topic", "explanations")] == [b[k] for k in ("items", "lesson", "topic", "explanations")]
    assert a["id"] != b["id"] and len(a["answers"]) == 1 and b["answers"] == []
    assert "reused_from" not in a and b["reused_from"] == saved_rows(mentor)[0][2]       # the copy says when it was verified


def test_the_stored_check_survives_a_restart_and_the_order_chosen_in_one_session_stays_there(mentor):
    first, second = mentor.plan(), mentor.plan()
    mentor.check(first).raise_for_status()
    mentor.client.post(f"/api/mentor/{first['id']}/next?question_id=transfer").raise_for_status()
    restarted = TestClient(create_app(mentor.database))
    run = restarted.post(f"/api/mentor/{second['id']}/check?language=fr", json={"prerequisite_index": 0}).raise_for_status().json()
    assert run["question"]["id"] == "foundation" and len(mentor.drafts) == 1


@pytest.mark.parametrize("other", [
    lambda m: m.check(m.plan(), "de"),                                   # another language
    lambda m: m.check(m.plan(), "fr", 1),                                # another prerequisite
    lambda m: m.check(m.plan(background=None)),                          # another background
    lambda m: m.check(m.plan(subject="Python", background=None)),        # another target
])
def test_a_check_is_only_reused_for_the_same_key(mentor, other):
    mentor.check(mentor.plan()).raise_for_status()
    other(mentor).raise_for_status()
    assert len(mentor.drafts) == 2 and mentor.solved == 4 and len(saved_rows(mentor)) == 2


def test_a_check_from_a_pdf_is_neither_stored_nor_replaced_by_a_stored_one(mentor):
    seed_course(mentor.database)
    mentor.check(mentor.plan()).raise_for_status()
    before = saved_rows(mentor)
    run = mentor.plan()
    mentor.client.post(f"/api/mentor/{run['id']}/material", json={"prerequisite_index": 0, "course_id": "demo"}).raise_for_status()
    mentor.check(run).raise_for_status()
    assert len(mentor.drafts) == 2 and mentor.stored(run)["source_evidence"] and saved_rows(mentor) == before


def test_a_check_the_solver_rejects_is_never_stored(mentor):
    mentor.reject = 3
    assert mentor.check(mentor.plan()).status_code == 503
    assert len(mentor.drafts) == mentor.solved == 3 and saved_rows(mentor) == []


@pytest.mark.parametrize("background", ["fr_pascal", None])
def test_a_redraft_keeps_the_tracing_questions_of_the_pascal_bridge_only(mentor, background):
    mentor.reject = 1
    mentor.check(mentor.plan(background=background)).raise_for_status()
    redraft = mentor.drafts[1]["task"]
    assert "The previous draft was rejected" in redraft and "Use different prompts" in redraft
    assert ("Do not ask the student to calculate a result" in redraft) is (background is None)
    assert ("Keep the questions that trace assignments" in redraft) is (background == "fr_pascal")


def test_prewarm_builds_once_and_a_fresh_session_gets_exactly_that_check(mentor):
    (key, payload, verified_at), built = prewarm(mentor.database)
    assert built and json.loads(key) == ["programming fundamentals", "fr_pascal", "java", "fr"]
    assert prewarm(mentor.database) == ((key, payload, verified_at), False)
    run = mentor.plan()
    mentor.check(run).raise_for_status()
    assert mentor.stored(run)["items"] == json.loads(payload)["items"]
    assert (len(mentor.drafts), mentor.solved) == (1, 2)


def test_prewarm_refresh_replaces_the_check_and_keeps_the_old_one_if_the_new_one_fails(mentor):
    old, _ = prewarm(mentor.database)
    mentor.reject = 3
    with pytest.raises(RuntimeError, match="did not pass answer verification"):
        prewarm(mentor.database, refresh=True)
    assert saved_rows(mentor) == [old]
    new, built = prewarm(mentor.database, refresh=True)
    assert built and new[1] != old[1] and saved_rows(mentor) == [new]
