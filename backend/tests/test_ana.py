"""Ana: stage machine, intents, idempotency, restore, provider failure and timeout. The model is stubbed; workers are real."""
import sqlite3
import time
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import ana as ana_module
from app.ana import AnaText, RawIntent
from app.llm import LLMUnavailable, Router
from app.main import create_app
from app.schemas import MentorPlan
from test_students import seed_course


class Model:
    """A scripted stand-in for the router. Workers' own model calls (the mentor plan) are answered too."""

    def __init__(self):
        self.intents, self.down, self.sleep, self.calls, self.texts = [], False, 0.0, [], []

    def install(self, monkeypatch):
        script = self

        def call(self, role, messages, mode, result_type, session_id, *, mock=None, schema=None, validate=None, image=None):
            script.calls.append((role, result_type.__name__))
            if role == "readiness_mentor":
                assert result_type is MentorPlan
                plan = MentorPlan(prerequisites=[{"subject": name, "reason": "A provider-supplied prerequisite reason.",
                                                  "search_terms": ["variables"]}
                                                 for name in ("Problem solving", "Programming fundamentals", "Discrete mathematics")])
                validate(plan)
                return plan
            assert role == "ana_chat"
            assert mode["models"]["ana_chat"] == "mid"  # tier comes from model_config
            time.sleep(script.sleep)
            if script.down:
                raise LLMUnavailable("down")
            if result_type is RawIntent:
                return RawIntent.model_validate(script.intents.pop(0))
            script.texts.append(messages)
            value = AnaText(text_md=f"[{messages['facts']['stage']}] Ana here.")
            validate(value)
            return value

        monkeypatch.setattr(Router, "call", call)


@pytest.fixture
def world(tmp_path, monkeypatch):
    database = str(tmp_path / "ana.db")
    model = Model()
    model.install(monkeypatch)
    client = TestClient(create_app(database))
    seed_course(database)  # course "demo": Zuweisung / Selektion / Iteration, with a supported Java diagnostic
    return client, model, database


def say(client, session_id=None, *, message=None, event=None, submission_id=None, expect=200):
    body = {"submission_id": submission_id or str(uuid4())}
    if session_id:
        body["session_id"] = session_id
    if message is not None:
        body["message"] = message
    if event is not None:
        body["event"] = event
    response = client.post("/api/chat", json=body)
    assert response.status_code == expect, response.text
    return response.json()


def chip(client, sid, name, value="yes", **extra):
    return say(client, sid, event={"type": "chip_selected", "chip": name, "value": value, **extra})


def actions(response, kind):
    return [a["payload"] for a in response["ui_actions"] if a["type"] == kind]


def to_request_material(client, model):
    sid = say(client)["session_id"]
    model.intents.append({"intent": "set_goal", "subject": "Java"})
    say(client, sid, message="I want to learn Java")
    chip(client, sid, "continue")
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français", "Deutsch"],
                          "explanation_language": "fr", "confidence": [{"prerequisite_index": 0, "rating": 3},
                                                                     {"prerequisite_index": 1, "rating": 2},
                                                                     {"prerequisite_index": 2, "rating": 4}]})
    return sid, say(client, sid, message="I know Pascal, I speak French and German, explain in French. 3, 2 and 4.")


def answer_mentor(client, response, choice):
    question, target = actions(response, "show_question")[0]["question"], actions(response, "show_question")[0]["answer"]
    done = client.post(target["path"], json={"question_id": question["id"], "choice": choice,
                                             "assessment_source": target["assessment_source"]})
    assert done.status_code == 200
    return question["id"]


def answer_diagnostic(client, response, answer):
    payload = actions(response, "show_question")[0]
    question = payload["question"]
    done = client.post(payload["answer"]["path"], json={"submission_id": str(uuid4()), "question_id": question["question_id"],
                                                        "answer": answer})
    assert done.status_code == 200
    return question["question_id"]


def test_happy_path_to_diagnosis(world):
    client, model, database = world
    first = say(client)
    sid = first["session_id"]
    assert first["stage"] == "intake_goal" and actions(first, "show_chips")

    model.intents.append({"intent": "set_goal", "subject": "Java"})
    response = say(client, sid, message="I want to learn Java")
    assert response["stage"] == "show_prerequisites"
    shown = actions(response, "show_prerequisites")[0]["prerequisites"]
    assert [p["id"] for p in shown] == ["p0", "p1", "p2"]

    assert chip(client, sid, "continue")["stage"] == "intake_background"
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français", "Deutsch"],
                          "explanation_language": "fr", "confidence": [{"prerequisite_index": 0, "rating": 3},
                                                                     {"prerequisite_index": 1, "rating": 2},
                                                                     {"prerequisite_index": 2, "rating": 4}]})
    response = say(client, sid, message="Pascal, French and German, explain in French, 3 2 4")
    assert response["stage"] == "request_material"
    assert actions(response, "request_upload")[0]["prerequisite_id"] == "p0"

    assert actions(chip(client, sid, "skip", prerequisite_id="p0"), "request_upload")[0]["prerequisite_id"] == "p1"
    response = say(client, sid, event={"type": "pdf_uploaded", "course_id": "demo", "prerequisite_id": "p1"})
    assert actions(response, "request_upload")[0]["prerequisite_id"] == "p2"
    response = chip(client, sid, "skip", prerequisite_id="p2")

    # check: the mentor's own (reviewed) questions; Ana only shows them and comments
    assert response["stage"] == "check"
    assert actions(response, "show_question")[0]["source"] == "mentor"
    assert say(client, sid, event={"type": "answer_graded", "question_id": "foundation"}, expect=409)["error"] == "invalid_phase"
    qid = answer_mentor(client, response, 1)           # foundation, right
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    assert actions(response, "show_question")[0]["question"]["id"] == "transfer"
    assert actions(response, "show_question")[0]["question"]["language"] == "de"
    qid = answer_mentor(client, response, 0)           # the German-term question, wrong
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    while response["stage"] == "check":                # practice and fresh check follow
        qid = answer_mentor(client, response, 0)
        response = say(client, sid, event={"type": "answer_graded", "question_id": qid})

    # a German question failed -> language follow-up through the diagnostic (graded by code, finding by code)
    assert response["stage"] == "language_followup"
    for answer in ("B", 12, "C", 7, 4):
        assert response["stage"] == "language_followup"
        qid = answer_diagnostic(client, response, answer)
        response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    assert response["stage"] == "diagnosis"
    finding = actions(response, "show_finding")[0]["finding"]
    assert finding["gap_type"] == "terminology" and len(finding["evidence"]) >= 2
    assert actions(response, "update_graph")[0]["graph"]["target"] == "Java"

    assert chip(client, sid, "continue")["stage"] == "prescription"
    assert actions(say(client, sid), "show_chips") is not None


def test_no_pdf_means_no_finding_and_ana_says_she_is_not_sure(world):
    client, model, _ = world
    sid, response = to_request_material(client, model)
    for p in ("p0", "p1", "p2"):
        response = chip(client, sid, "skip", prerequisite_id=p)
    assert response["stage"] == "check"                 # the reviewed Java check needs no PDF
    qid = answer_mentor(client, response, 1)
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    qid = answer_mentor(client, response, 2)             # both right: the check ends
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    assert response["stage"] == "diagnosis"
    assert not actions(response, "show_finding")          # thin evidence: no finding, Ana is "not sure yet"
    facts = model.texts[-1]["facts"]
    assert facts["thin_evidence"] is True and facts["finding"] is None       # stored state, not model memory
    assert "I'm not sure yet" in model.texts[-1]["draft"]                    # and Ana is told to say so


def test_invalid_intent_json_asks_to_clarify_and_changes_nothing(world):
    client, model, _ = world
    sid = say(client)["session_id"]
    model.intents.append({"intent": "set_goal", "subject": "Java"})
    say(client, sid, message="Java")
    chip(client, sid, "continue")
    model.intents.append({"intent": "give_background", "explanation_language": "klingon"})  # not in the schema
    response = say(client, sid, message="explain in klingon")
    assert response["stage"] == "intake_background"                              # nothing was guessed or stored
    assert model.texts[-1]["facts"]["clarify"] is True
    assert model.texts[-1]["draft"].startswith("I did not quite get that. Which programming languages")  # and the question is re-asked
    model.intents.append({"intent": "unclear"})
    say(client, sid, message="hmm")
    assert model.texts[-1]["facts"]["clarify"] is True and model.texts[-1]["facts"]["stage"] == "intake_background"
    assert say(client, sid)["stage"] == "intake_background"


def test_idempotency_same_payload_replays_and_different_payload_conflicts(world):
    client, model, database = world
    sid = say(client)["session_id"]
    submission = str(uuid4())
    first = say(client, sid, event={"type": "chip_selected", "chip": "goal", "value": "Java"}, submission_id=submission)
    calls = len(model.calls)
    again = say(client, sid, event={"type": "chip_selected", "chip": "goal", "value": "Java"}, submission_id=submission)
    assert again == first and len(model.calls) == calls                      # nothing ran twice
    with sqlite3.connect(database) as connection:
        assert connection.execute("SELECT count(*) FROM mentor_runs").fetchone()[0] == 1
    conflict = say(client, sid, event={"type": "chip_selected", "chip": "goal", "value": "Machine learning"},
                   submission_id=submission, expect=409)
    assert conflict["error"] == "submission_conflict"
    # the very first request (no session yet) is idempotent too
    opening = str(uuid4())
    one = say(client, submission_id=opening)
    assert say(client, submission_id=opening) == one
    assert say(client, message="different", submission_id=opening, expect=409)["error"] == "submission_conflict"


def test_reload_restores_stage_history_and_pending_actions(world):
    client, model, database = world
    sid = say(client)["session_id"]
    model.intents.append({"intent": "set_goal", "subject": "Java"})
    last = say(client, sid, message="I want to learn Java")
    restored = TestClient(create_app(database)).get(f"/api/chat/{sid}")
    assert restored.status_code == 200
    body = restored.json()
    assert body["stage"] == last["stage"] == "show_prerequisites"
    assert body["ui_actions"] == last["ui_actions"]
    assert [m["role"] for m in body["messages"]] == ["ana", "user", "ana"]
    assert body["messages"][1]["text_md"] == "I want to learn Java"
    assert client.get("/api/chat/ana_missing").json()["error"] == "not_found"


def test_provider_failure_ana_says_so_and_offers_steps_that_need_no_model(world):
    client, model, _ = world
    model.down = True
    opening = say(client)
    sid = opening["session_id"]
    assert ana_module.TROUBLE in opening["messages"][0]["text_md"]
    assert actions(opening, "show_chips")                                    # buttons still work
    response = chip(client, sid, "goal", "Java")                              # workers do not need ana_chat
    assert response["stage"] == "show_prerequisites" and actions(response, "show_prerequisites")
    assert ana_module.TROUBLE in response["messages"][0]["text_md"]
    typed = say(client, sid, message="continue please")                      # free text cannot be parsed without the model
    assert typed["stage"] == "show_prerequisites" and ana_module.TROUBLE in typed["messages"][0]["text_md"]
    assert chip(client, sid, "continue")["stage"] == "intake_background"      # the chip still moves on


def test_provider_timeout_returns_504_and_a_retry_does_not_repeat_worker_calls(world, monkeypatch):
    client, model, database = world
    monkeypatch.setattr(ana_module, "LLM_TIMEOUT_S", 0.2)
    sid = say(client)["session_id"]
    model.sleep = 1.0
    submission = str(uuid4())
    event = {"type": "chip_selected", "chip": "goal", "value": "Java"}
    failed = say(client, sid, event=event, submission_id=submission, expect=504)
    assert failed == {"error": "provider_timeout", "message": failed["message"]}
    model.sleep = 0.0
    time.sleep(1.0)                                                           # let the abandoned thread finish
    done = say(client, sid, event=event, submission_id=submission)
    assert done["stage"] == "show_prerequisites"
    with sqlite3.connect(database) as connection:
        assert connection.execute("SELECT count(*) FROM mentor_runs").fetchone()[0] == 1


def test_errors_use_the_error_and_message_shape(world):
    client, model, _ = world
    assert client.post("/api/chat", json={"message": "no submission id"}).json()["error"] == "bad_request"
    bad = client.post("/api/chat", json={"submission_id": "not-a-uuid"})
    assert bad.status_code == 400 and set(bad.json()) == {"error", "message"}
    both = client.post("/api/chat", json={"submission_id": str(uuid4()), "message": "x",
                                          "event": {"type": "chip_selected", "chip": "continue"}})
    assert both.status_code == 400
    sid = say(client)["session_id"]
    assert say(client, "ana_nope", message="hi", expect=404)["error"] == "not_found"
    wrong = client.post("/api/chat", json={"submission_id": str(uuid4()), "session_id": sid,
                                           "event": {"type": "chip_selected", "chip": "continue", "value": "yes"}})
    assert wrong.status_code == 409 and wrong.json()["error"] == "invalid_phase"
    assert client.post("/api/chat", json={"submission_id": str(uuid4()), "session_id": sid,
                                          "event": {"type": "chip_selected", "chip": "nonsense", "value": "x"}}).status_code == 400


def test_ana_is_logged_under_the_ana_chat_role_and_tier(world):
    client, model, _ = world
    say(client)
    assert ("ana_chat", "AnaText") in model.calls


@pytest.mark.xfail(strict=True, reason="Needs 'ana_chat' in schemas.AgentRole (owned by Hamza): GET /api/cost validates roles against it")
def test_cost_endpoint_accepts_the_ana_chat_role(world):
    client, model, database = world
    from app import db
    db.log_call(database, dict(session_id="x", role="ana_chat", provider="bedrock", model="m",
                               in_tokens=1, out_tokens=1, eur=0.0, ms=1, status="ok"))  # what the router logs for Ana
    assert client.get("/api/cost").status_code == 200
