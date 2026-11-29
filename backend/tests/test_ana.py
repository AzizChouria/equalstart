"""Ana: stage machine, intents, idempotency, restore, provider failure and timeout. The model is stubbed; workers are real."""
import json
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from contextlib import closing
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app import ana as ana_module
from app.ana import AnaText, Hypothesis, OpenReading, RawIntent
from app import db as app_db
from app.llm import InvalidOutput, LLMUnavailable, Router
from app.main import create_app
from app.diagnosis import Diagnosis
from app.differential import Reply, Sentences
from app.prescription import Plan
from app.schemas import MentorBridgeDraft, MentorPlan
from test_students import seed_course


class Model:
    """A scripted stand-in for the router. Workers' own model calls (the mentor plan) are answered too."""

    def __init__(self):
        self.intents, self.down, self.sleep, self.calls, self.texts = [], False, 0.0, [], []
        self.cannot_build = set()
        self.plan_names = []          # scripted prerequisite names per mentor plan call; the default list otherwise
        self.plans, self.prescriptions, self.database = [], [], None   # scripted behaviour per prescription call
        # Scripted P7 calls. Thoughts and readings: overrides (or "down") per call. Diagnoses: behaviours, default "down".
        self.formal = False
        self.thoughts, self.readings, self.diagnoses, self.thinking, self.diagnosing = [], [], [], [], []
        self.sentences, self.replies, self.wording, self.reflections = [], [], [], []  # differential.py: default "down"
        self.plan_gate = threading.Event()
        self.plan_gate.set()

    def install(self, monkeypatch):
        script = self

        def call(self, role, messages, mode, result_type, session_id, *, mock=None, schema=None, validate=None, image=None, once=False):
            script.calls.append((role, result_type.__name__))
            if role == "prescription":
                tier = mode["models"]["prescription"]
                behaviour = script.plans.pop(0) if script.plans else "valid"
                script.prescriptions.append((tier, behaviour, messages))
                script.plan_gate.wait(10)      # tests can hold the plan back
                if behaviour == "down":
                    raise LLMUnavailable("down")
                plan = script.plan_for(messages["facts"], behaviour)
                model = {"large": "anthropic/claude-sonnet-5.5", "mid": "eu.anthropic.claude-haiku-5-5"}[tier]
                app_db.log_call(script.database, dict(session_id=session_id, role=role, provider="x", model=model, in_tokens=1000,
                                                      out_tokens=500, eur={"large": 0.01, "mid": 0.001}[tier], ms=5, status="ok"))
                try:
                    validate(plan)
                except ValueError as error:
                    raise InvalidOutput(str(error)) from None
                return plan
            if role == "diagnosis_summary":
                tier = mode["models"]["diagnosis_summary"]
                behaviour = script.diagnoses.pop(0) if script.diagnoses else "down"
                script.diagnosing.append((tier, messages["facts"]))
                if behaviour == "down":
                    raise LLMUnavailable("down")
                model = {"large": "anthropic/claude-sonnet-5.5", "mid": "eu.anthropic.claude-haiku-5-5"}[tier]
                app_db.log_call(script.database, dict(session_id=session_id, role=role, provider="x", model=model, in_tokens=1,
                                                      out_tokens=1, eur=0.001, ms=5, status="ok"))
                result = script.diagnosis_for(messages["facts"], behaviour)
                try:
                    validate(result)
                except ValueError as error:
                    raise InvalidOutput(str(error)) from None
                return result
            if result_type is Hypothesis:
                assert role == "ana_chat"
                script.thinking.append(messages["facts"])
                override = script.thoughts.pop(0) if script.thoughts else {}
                if script.down or override == "down":
                    raise LLMUnavailable("down")
                remaining = messages["facts"]["remaining"]
                return Hypothesis(**{"hypothesis": "Je teste si le vocabulaire bloque.", "confidence": "low",
                                     "next_probe_id": remaining[0]["id"] if remaining else None,
                                     "why_this_probe": "Je veux voir autre chose." if remaining else None, **override})
            if result_type in (Sentences, Reply):
                assert role == "ana_chat"
                scripted, log = (script.sentences, script.wording) if result_type is Sentences else (script.replies, script.reflections)
                log.append(messages)
                value = scripted.pop(0) if scripted else "down"
                if script.down or value == "down":
                    raise LLMUnavailable("down")
                return Sentences(sentences=value) if result_type is Sentences else Reply(text=value)
            if result_type is OpenReading:
                assert role == "ana_chat"
                override = script.readings.pop(0) if script.readings else {}
                if script.down or override == "down":
                    raise LLMUnavailable("down")
                return OpenReading(**{"understands_concept": "yes", "misconception": None, "quote": messages["explanation"], **override})
            if role == "readiness_mentor" and result_type is not MentorPlan and messages["prerequisite"] in script.cannot_build:
                raise LLMUnavailable("no draft")
            if role == "readiness_mentor" and result_type is not MentorPlan:  # the mentor builds a check
                names = ["foundation", "transfer", "practice", "reassessment"]
                if result_type is MentorBridgeDraft:
                    names += ["notation", "terminology"]
                prompts = {"terminology": "Que signifie le mot allemand Zuweisung ?"}
                question = lambda n: {"prompt": prompts.get(n, f"Question about {n} in this check?"), "choices": ["A", "B", "C"], "answer": 1}
                draft = result_type(source_concept_id=next(iter(messages["concepts"]), "no_material"),
                                    topic=messages["prerequisite"], target_connection="This matters for the target course.",
                                    lesson="En français, Zuweisung se dit affectation : on range une valeur.",
                                    **{n: question(n) for n in names})
                validate(draft)
                return draft
            if role == "quiz_solver":  # the independent solver: every drafted answer is the second choice, as full text
                solutions = result_type(solutions=[{"id": q["id"], "choice": q["choices"][1], "explanation": "It follows the rule."}
                                                   for q in messages["questions"]])
                validate(solutions)
                return solutions
            if role == "readiness_mentor":
                names = (script.plan_names.pop(0) if script.plan_names else
                         ("Problem solving", "Programming fundamentals", "Discrete mathematics"))
                syllabus_ref = next(iter(messages.get("syllabus", {})), None)
                plan = MentorPlan(prerequisites=[{"subject": name, "reason": "A provider-supplied prerequisite reason.",
                                                  "search_terms": ["variables"], "syllabus_concept_id": syllabus_ref if i == 0 else None}
                                                 for i, name in enumerate(names)])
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
            value = AnaText(text_md="Avez-vous vos PDF ?" if script.formal else f"[{messages['facts']['stage']}] Ana here.")
            validate(value)
            return value

        monkeypatch.setattr(Router, "call", call)

    def diagnosis_for(self, facts, behaviour):
        """A diagnosis the way a model would write it: it agrees with the grading unless the test says otherwise."""
        answers = [a for p in facts["prerequisites"] for a in p["answers"]]
        right = [a["ref"] for a in answers if a["result"] == "right"]
        wrong = [a["ref"] for p in facts["prerequisites"] if p["findings"] for a in p["answers"] if a["result"] == "not right"]
        point = lambda ref: {"text": f"Point about {ref}.", "ref": ref}
        value = dict(gap_type=facts["graded_gap"], what_you_showed=[point(r) for r in right[:2]],
                     what_is_missing=[point(r) for r in wrong[:2]], diagnosis="Le mot allemand est l'obstacle.",
                     ruled_out=[{"hypothesis": h["id"], "text": f"Ruled out {i}.", "ref": h["because"][0]}
                                for i, h in enumerate(facts["differential"]) if h["status"] == "ruled_out"],
                     remaining=[h["id"] for h in facts["differential"] if h["status"] == "likely"],
                     main_evidence=facts["main_evidence"],
                     confidence="high", still_unsure=["Le reste n'a pas été vérifié."], evidence_refs=[*right[:2], *wrong[:2]])
        value.update({"wrong_gap": {"gap_type": "concept" if facts["graded_gap"] != "concept" else "terminology"},
                      "wrong_as_right": {"what_you_showed": [point(r) for r in wrong[:1]]},
                      "right_as_wrong": {"what_is_missing": [point(r) for r in right[:1]]},
                      "wrong_remaining": {"remaining": [h["id"] for h in facts["differential"]]},
                      "wrong_ruled_out": {"ruled_out": [{"hypothesis": h["id"], "text": "No.", "ref": h["because"][0]}
                                                        for h in facts["differential"] if h["because"]]},
                      "wrong_reason": {"ruled_out": [{"hypothesis": h["id"], "text": "No.", "ref": "p1.terminology"}
                                                     for h in facts["differential"] if h["status"] == "ruled_out"]},
                      "wrong_evidence": {"main_evidence": right[:2]},
                      "guesses_part": {"what_is_missing": [{"text": "Ton résultat pour b n'était pas juste.", "ref": r} for r in wrong[:1]]},
                      "mastery": {"diagnosis": "Tu maîtrises l'idée, il reste le mot.",
                                  "what_you_showed": [{"text": "Tu sais passer de l'idée au code.", "ref": r} for r in right[:1]],
                                  "ruled_out": [{**entry, "text": "L'idée semble acquise."} for entry in value["ruled_out"]]},
                      "forgets_one": {"ruled_out": []},
                      "nothing_missing": {"what_is_missing": []},
                      "unknown_ref": {"what_you_showed": [point("p0.invented")]},
                      "untidy": {"what_you_showed": [point(right[0]), {"text": "  ", "ref": right[1]}], "still_unsure": [""],
                                 "what_is_missing": [point(wrong[0])] if wrong else [], "evidence_refs": ["p2.unchecked"]}}.get(behaviour, {}))
        return Diagnosis(**value)

    def plan_for(self, facts, behaviour):
        """A plan the way a model would write it: gaps first, then the unchecked, then the demonstrated."""
        rank = lambda p: (0 if p["findings"] else 2 if p["state"] == "demonstrated" else 1, p["confidence"] or 3)
        ordered = sorted(facts["prerequisites"], key=rank)
        if behaviour == "missing_gap":
            ordered = [p for p in ordered if not p["findings"]]
        items = [{"order": n + 1, "concept_id": p["id"], "label": f"model label {n}", "builds_on": [],
                  "why_md": "Your answers showed a gap." if p["findings"] else "Not checked yet.",
                  "first_step_md": "Start with one worked example.", "verify_md": "Ana checks it with fresh graded questions.",
                  "term_bridge": [{"de": "Zuweisung", "explanation": "affectation"}] if p["findings"] else []}
                 for n, p in enumerate(ordered)]
        if behaviour == "bad_order" and len(items) > 1:
            items[0]["builds_on"] = [items[-1]["concept_id"]]      # builds on an item that comes later
        if behaviour == "unknown_id":
            items[0]["concept_id"] = "p9"
        if facts.get("study_languages"):
            items[0]["term_bridge"] = [{"de": "Problemlösung", "explanation": "résolution de problèmes",
                                        "gloss": ordered[0]["skill_checked"]}]
        return Plan(goal="model goal", items=items)


@pytest.fixture
def world(tmp_path, monkeypatch):
    database = str(tmp_path / "ana.db")
    for name in ("MID", "LARGE"):        # the budget check prices every call before it is made
        monkeypatch.setenv(f"PRICE_{name}_IN", "1")
        monkeypatch.setenv(f"OPENROUTER_PRICE_{name}_IN", "1")
        monkeypatch.setenv(f"PRICE_{name}_OUT", "5" if name == "LARGE" else "1")
        monkeypatch.setenv(f"OPENROUTER_PRICE_{name}_OUT", "5")
    model = Model()
    model.database = database
    model.install(monkeypatch)
    client = TestClient(create_app(database))
    seed_course(database)  # course "demo": Zuweisung / Selektion / Iteration, with a supported Java diagnostic
    yield client, model, database
    # Background plans must finish while the model is still stubbed: afterwards they could reach a real provider.
    wait(list(ana_module.PLAN_JOBS.values()), timeout=10)
    ana_module.PLAN_JOBS.clear()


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


def test_studio_review_starts_after_checks_and_targets_each_remaining_gap(world):
    client, model, _ = world
    run = client.post("/api/mentor", json={"subject": "Java"}).raise_for_status().json()
    url = "/api/mentor/" + run["id"]
    opening = {"studio_run_id": run["id"], "submission_id": str(uuid4())}
    assert client.post("/api/chat", json=opening).status_code == 409

    for index in range(3):
        check = client.post(url + "/check", json={"prerequisite_index": index}).raise_for_status().json()
        while question := check["question"]:
            choice = 1 if index == 1 else 0
            check = client.post(url + "/answer", json={"question_id": question["id"], "choice": choice,
                "assessment_id": check["assessment_id"], "assessment_source": check["assessment_source"]}).raise_for_status().json()
    assert all(p["complete"] for p in check["progress"].values())
    response = client.post("/api/chat", json=opening).raise_for_status().json()
    assert client.post("/api/chat", json=opening).json() == response
    sid = response["session_id"]
    assert actions(response, "ask_open_question")[0]["kind"] == "study_languages"
    assert actions(response, "update_graph")[0]["graph"]["nodes"][1]["state"] == "demonstrated"
    response = chip(client, sid, "study_languages", "French\nGerman")
    assert response["messages"][0]["text_md"] == "French → German"
    assert [p["prerequisite_id"] for p in actions(response, "ask_open_question")] == ["p0"]
    response = chip(client, sid, "open_answer", "I am unsure which value to use first.")
    assert [p["prerequisite_id"] for p in actions(response, "ask_open_question")] == ["p2"]
    assert client.get(f"/api/chat/{sid}").json()["ui_actions"] == response["ui_actions"]
    response = chip(client, sid, "skip_open")
    assert response["stage"] == "diagnosis"
    assert actions(response, "update_notes")[0]["open_readings"][0]["answer"] == "I am unsure which value to use first."
    response = chip(client, sid, "continue")
    roadmap = actions(response, "show_prescription")[0]["roadmap"]
    assert {item["concept_id"] for item in roadmap["items"]} == {"p0", "p2"}
    assert all(item["skill_checked"] and item["first_step_md"] and item["verify_md"] for item in roadmap["items"])
    assert roadmap["items"][0]["term_bridge"][0]["de"] == "Problemlösung"
    summary = response["messages"][-1]["text_md"]
    assert summary.count("•") == 2 and "Problemlösung" in summary and len(summary) < 450
    assert model.prescriptions[-1][2]["facts"]["study_languages"] == {"previous": "French", "course": "German"}
    assert client.get(url).json() == check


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
    payload = actions(response, "show_question")[0]
    question, target = payload["question"], payload["answer"]
    done = client.post(target["path"], json={"question_id": question["id"], "choice": choice,
                                             "assessment_source": target["assessment_source"],
                                             "assessment_id": target["assessment_id"]})
    assert done.status_code == 200, done.text
    return question["id"]


def play(client, sid, *checks, explain=None):
    """Answer the mentor's questions. Each entry in `checks` maps a question id to a choice (default 1 = right)
    for one check; None is "I don't know yet". Open questions are skipped unless `explain` gives the text to send.
    Returns the last response."""
    response, n = None, 0
    while True:
        response = response or say(client, sid)
        if response["stage"] not in ("check", "language_followup"):
            return response
        if actions(response, "ask_open_question"):
            response = chip(client, sid, "open_answer", explain) if explain else chip(client, sid, "skip_open")
            continue
        question = actions(response, "show_question")[0]["question"]
        if question["id"] == "foundation":
            n += 1
        choice = checks[min(n, len(checks)) - 1].get(question["id"], 1)
        qid = answer_mentor(client, response, choice)
        response = say(client, sid, event={"type": "answer_graded", "question_id": qid})


def bridge_session(client, model, *, pdf=True):
    """Java + Pascal + French: the Pascal bridge is added to the confirmed plan; p1 is Programming fundamentals."""
    sid, response = to_request_material(client, model)
    assert model.calls.count(("readiness_mentor", "MentorPlan")) == 1          # the plan was not rebuilt
    assert actions(response, "request_upload")[0]["prerequisite_id"] == "p0"
    chip(client, sid, "skip", prerequisite_id="p0")
    if pdf:
        response = say(client, sid, event={"type": "pdf_uploaded", "course_id": "demo", "prerequisite_id": "p1"})
    else:
        response = chip(client, sid, "skip", prerequisite_id="p1")
    return sid, chip(client, sid, "skip", prerequisite_id="p2")


def answer_diagnostic(client, response, answer):
    payload = actions(response, "show_question")[0]
    question = payload["question"]
    done = client.post(payload["answer"]["path"], json={"submission_id": str(uuid4()), "question_id": question["question_id"],
                                                        "answer": answer})
    assert done.status_code == 200
    return question["question_id"]


def walk_to_prerequisites(client, model):
    sid = say(client)["session_id"]
    model.intents.append({"intent": "set_goal", "subject": "Java"})
    response = say(client, sid, message="I want to learn Java")
    assert response["stage"] == "show_prerequisites"
    assert [p["id"] for p in actions(response, "show_prerequisites")[0]["prerequisites"]] == ["p0", "p1", "p2"]
    assert chip(client, sid, "continue")["stage"] == "intake_background"
    return sid


def test_stage_transitions_to_diagnosis_path_a_terminology(world):
    client, model, database = world
    sid = walk_to_prerequisites(client, model)
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français", "Deutsch"],
                          "explanation_language": "fr", "confidence": [{"prerequisite_index": 0, "rating": 3},
                                                                     {"prerequisite_index": 1, "rating": 2},
                                                                     {"prerequisite_index": 2, "rating": 4}]})
    response = say(client, sid, message="Pascal, French and German, explain in French, 3 2 4")
    assert response["stage"] == "request_material"
    assert model.texts[-1]["facts"]["bridge_added"] is True and "bridge" in model.texts[-1]["draft"]
    assert actions(response, "request_upload")[0]["prerequisite_id"] == "p0"
    chip(client, sid, "skip", prerequisite_id="p0")
    response = say(client, sid, event={"type": "pdf_uploaded", "course_id": "demo", "prerequisite_id": "p1"})
    assert actions(response, "request_upload")[0]["prerequisite_id"] == "p2"
    response = chip(client, sid, "skip", prerequisite_id="p2")

    # check 1 is the bridge on p1 (it has the PDF). Ana only shows the questions the mentor built and comments.
    assert response["stage"] == "check"
    first = actions(response, "show_question")[0]
    assert first["source"] == "mentor" and first["answer"]["assessment_id"]
    assert say(client, sid, event={"type": "answer_graded", "question_id": "foundation"}, expect=409)["error"] == "invalid_phase"
    qid = answer_mentor(client, response, 1)
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    assert response["stage"] == "language_followup"                       # the notation probe
    assert actions(response, "show_question")[0]["question"]["id"] == "notation"
    assert actions(response, "show_question")[0]["question"]["language"] == "fr"
    # notation right, the German-term question (terminology) wrong, the loop trace (transfer) right
    response = play(client, sid, {"terminology": 0})
    assert response["stage"] == "diagnosis"
    finding = actions(response, "show_finding")[0]["finding"]
    assert finding["gap_type"] == "terminology" and finding["detail"] == [] and len(finding["evidence"]) >= 2
    assert model.texts[-1]["facts"]["finding"] == "terminology"
    assert "terminology gap" in model.texts[-1]["draft"]
    nodes = {n["id"]: n["state"] for n in actions(response, "update_graph")[0]["graph"]["nodes"]}
    assert nodes["p1"] == "needs_practice" and nodes["p0"] == "demonstrated"     # p0 had its own (right) check

    assert chip(client, sid, "continue")["stage"] == "prescription"
    assert actions(say(client, sid), "show_chips") is not None


def test_path_a_notation_is_reported_as_notation_but_stored_as_terminology(world):
    client, model, _ = world
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"notation": 0})
    finding = actions(response, "show_finding")[0]["finding"]
    assert finding["gap_type"] == "terminology" and finding["detail"] == ["notation"]
    assert "notation gap" in model.texts[-1]["draft"]


def test_path_b_cannot_trace_the_loop_is_a_concept_gap(world):
    client, model, _ = world
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"foundation": 0, "transfer": 0, "practice": 0, "reassessment": 0})
    finding = actions(response, "show_finding")[0]["finding"]
    assert finding["gap_type"] == "concept" and "concept gap" in model.texts[-1]["draft"]


def test_concept_and_terminology_across_checks_is_mixed(world):
    client, model, _ = world
    sid, response = bridge_session(client, model)
    # check 1 (bridge): terminology wrong. check 2 (p0): cannot do the foundation or the transfer.
    response = play(client, sid, {"terminology": 0}, {"foundation": 0, "transfer": 0, "practice": 0, "reassessment": 0})
    assert actions(response, "show_finding")[0]["finding"]["gap_type"] == "mixed"


def test_i_dont_know_yet_is_never_evidence_of_a_gap(world):
    client, model, _ = world
    sid, response = bridge_session(client, model, pdf=False)   # no PDF: introductory checks, "no_material"
    response = play(client, sid, *[{q: None for q in ("foundation", "notation", "terminology", "transfer", "practice", "reassessment")}] * 2)
    assert response["stage"] == "diagnosis"
    assert not actions(response, "show_finding")
    facts = model.texts[-1]["facts"]
    assert facts["thin_evidence"] is True and facts["finding"] is None       # stored state, not model memory
    assert "I'm not sure yet" in model.texts[-1]["draft"]                    # and Ana is told to say so


def test_each_prerequisite_can_have_its_own_check(world):
    client, model, database = world
    sid, response = bridge_session(client, model, pdf=False)
    response = play(client, sid, {}, {})
    assert response["stage"] == "diagnosis" and not actions(response, "show_finding")
    assert model.texts[-1]["facts"]["thin_evidence"] is False                 # both checks passed: evidence is not thin
    with sqlite3.connect(database) as connection:
        run = connection.execute("SELECT payload FROM mentor_runs ORDER BY rowid DESC LIMIT 1").fetchone()[0]
    assert len(__import__("json").loads(run)["checks"]) == 2                  # p1 then p0: no "one check per plan" limit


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
    assert model.texts[-1]["draft"].startswith("I did not quite get that. Which languages do you speak?")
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
    assert not actions(opening, "show_chips")                                # the goal form takes free text
    response = chip(client, sid, "goal", "Java")                              # workers do not need ana_chat
    assert response["stage"] == "show_prerequisites" and actions(response, "show_prerequisites")
    assert ana_module.TROUBLE in response["messages"][-1]["text_md"]
    typed = say(client, sid, message="continue please")                      # free text cannot be parsed without the model
    assert typed["stage"] == "show_prerequisites" and ana_module.TROUBLE in typed["messages"][-1]["text_md"]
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


def test_cost_endpoint_accepts_the_ana_chat_role(world):
    client, model, database = world
    from app import db
    db.log_call(database, dict(session_id="x", role="ana_chat", provider="bedrock", model="m",
                               in_tokens=1, out_tokens=1, eur=0.0, ms=1, status="ok"))  # what the router logs for Ana
    response = client.get("/api/cost")
    assert response.status_code == 200
    assert "ana_chat" in str(response.json())


def test_chips_and_answers_become_user_messages_and_survive_a_reload(world):
    client, model, database = world
    opening = say(client)
    assert not actions(opening, "show_chips")
    sid = opening["session_id"]
    response = chip(client, sid, "goal", "Java", course_id="demo")
    assert [m["role"] for m in response["messages"]] == ["user", "ana"] and response["messages"][0]["text_md"] == "Java"
    response = chip(client, sid, "continue")
    assert {item["chip"] for item in actions(response, "show_chips")[0]["chips"]} == {"spoken_languages"}
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français"]})
    say(client, sid, message="I studied Pascal and I speak French.")
    history = client.get(f"/api/chat/{sid}").json()["messages"]
    assert [m["text_md"] for m in history if m["role"] == "user"] == ["Java", "Looks right", "I studied Pascal and I speak French."]
    with closing(app_db.connect(database)) as connection:
        stored = connection.execute("SELECT payload FROM ana_sessions WHERE id=?", (sid,)).fetchone()
        mentor_id = json.loads(stored[0])["mentor_id"]
    run = client.get(f"/api/mentor/{mentor_id}").raise_for_status().json()
    assert run["syllabus_course_id"] == "demo"


def test_confidence_and_pdfs_are_one_card_and_one_turn_each(world):
    client, model, _ = world
    sid = walk_to_prerequisites(client, model)
    for slot, value in (("spoken_languages", "English"), ("explanation_language", "en")):
        response = chip(client, sid, slot, value)
    card = actions(response, "show_chips")[0]
    assert [g["id"] for g in card["groups"]] == ["p0", "p1", "p2"] and card["submit"]["chip"] == "confidence_all"
    refused = say(client, sid, event={"type": "chip_selected", "chip": "confidence_all", "value": "p0:3,p1:2"}, expect=400)
    assert refused["error"] == "bad_request"                                            # every prerequisite must be rated
    response = say(client, sid, event={"type": "chip_selected", "chip": "confidence_all", "value": "p0:3,p1:2,p2:4"})
    assert response["stage"] == "request_material" and response["messages"][0]["text_md"].startswith("Confidence:")
    upload = actions(response, "request_upload")[0]
    assert [slot["prerequisite_id"] for slot in upload["slots"]] == ["p0", "p1", "p2"]
    response = say(client, sid, event={"type": "chip_selected", "chip": "materials", "value": "p1:demo"})   # one turn
    assert response["stage"] == "check" and "PDF added for" in response["messages"][0]["text_md"]


def test_no_check_for_a_prerequisite_is_said_and_the_other_one_is_named(world):
    client, model, _ = world
    model.cannot_build = {"Programming fundamentals"}     # the bridge prerequisite, which has the lowest confidence
    sid, response = bridge_session(client, model, pdf=False)
    assert response["stage"] == "check"
    assert response["messages"][-1]["text_md"] == (          # in her language; Problem solving is the next least confident
        "Je n'ai pas pu préparer de questions sur Programming fundamentals, je vérifie donc Problem solving à la place. "
        "Voici la question 1 sur **Problem solving**. Prends ton temps.")


def test_no_correct_or_wrong_during_a_check_and_the_finding_names_the_prerequisite(world):
    client, model, _ = world
    sid, response = bridge_session(client, model)
    qid = answer_mentor(client, response, 1)
    response = say(client, sid, event={"type": "answer_graded", "question_id": qid})
    text = response["messages"][-1]["text_md"]
    assert text.startswith("Réponse enregistrée. ") and not ana_module.VERDICT.search(text)
    response = play(client, sid, {"terminology": 0})
    finding = actions(response, "show_finding")[0]["finding"]
    assert finding["label"] == "Programming fundamentals" and finding["topic"]      # the prerequisite, not the goal


def test_default_plan_puts_gaps_first_with_one_short_why_line(world):
    client, model, _ = world
    model.plans = ["down", "down"]                       # no model: the code-sorted plan
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"terminology": 0})
    items = actions(chip(client, sid, "continue"), "show_prescription")[0]["roadmap"]["items"]
    assert items[0]["label"] == "Programming fundamentals" and items[0]["why_md"] == "Your check showed a terminology gap here."
    assert all(len(i["why_md"]) < 80 and i["builds_on"] == [] for i in items)
    assert model.texts[-1]["facts"]["finding_stated"] is True
    assert items and model.prescriptions                  # and the model was asked first


def test_reload_restores_the_board_from_the_server(world):
    client, model, database = world
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"terminology": 0})
    chip(client, sid, "continue")
    board = TestClient(create_app(database)).get(f"/api/chat/{sid}").json()["board"]
    assert board["goal"] == "Java" and [p["id"] for p in board["prerequisites"]] == ["p0", "p1", "p2"]
    assert board["finding"]["gap_type"] == "terminology" and board["roadmap"]["items"] and board["graph"]["target"] == "Java"
    assert board["question"] is None
    opening = say(client)["session_id"]
    assert client.get(f"/api/chat/{opening}").json()["board"]["prerequisites"] == []


# ------------------------------------------------------------------------------------ the prescription (P5)
def to_prescription(client, model, *, answers=({"terminology": 0},)):
    sid, response = bridge_session(client, model)
    play(client, sid, *answers)
    return sid, chip(client, sid, "continue")


def roadmap_of(response):
    return actions(response, "show_prescription")[0]["roadmap"]


def test_prescription_valid_plan_from_the_large_tier(world):
    client, model, _ = world
    sid, response = to_prescription(client, model)
    plan = roadmap_of(response)
    assert plan["source"] == "large" and plan["source_label"] == "Plan by Sonnet"
    assert [i["concept_id"] for i in plan["items"]][0] == "p1"                  # the gap first
    assert plan["items"][0]["label"] == "Programming fundamentals" and plan["goal"] == "Java"   # from stored state, not the model
    assert all(i["first_step_md"] and i["verify_md"] for i in plan["items"])
    assert [(tier, behaviour) for tier, behaviour, _ in model.prescriptions] == [("large", "valid")]
    facts = model.prescriptions[0][2]["facts"]                                    # the input is stored state only
    gap = next(p for p in facts["prerequisites"] if p["id"] == "p1")
    assert gap["findings"] == ["terminology"] and gap["state"] == "needs_practice" and gap["evidence"]
    assert facts["goal"] == "Java" and facts["explanation_language"] == "fr" and facts["spoken_languages"] == ["Français", "Deutsch"]
    assert all("correct" not in e for e in gap["evidence"][0:1])
    assert plan["items"][0]["term_bridge"] == [{"de": "Zuweisung", "explanation": "affectation", "gloss": None}]
    assert actions(say(client, sid), "show_prescription")[0]["roadmap"] == plan    # shown again, not written again
    assert len(model.prescriptions) == 1


def test_prescription_invalid_order_is_retried_with_the_error_then_falls_back_to_mid(world):
    client, model, _ = world
    model.plans = ["bad_order", "bad_order", "valid"]                             # large twice, then mid
    sid, response = to_prescription(client, model)
    plan = roadmap_of(response)
    assert [(t, b) for t, b, _ in model.prescriptions] == [("large", "bad_order"), ("large", "bad_order"), ("mid", "valid")]
    assert "previous_error" not in model.prescriptions[0][2] and "builds on" in model.prescriptions[1][2]["previous_error"]
    assert plan["source"] == "mid" and plan["source_label"] == "Plan by Haiku (fallback)"


def test_prescription_retry_can_succeed_on_the_large_tier(world):
    client, model, _ = world
    model.plans = ["unknown_id", "valid"]
    plan = roadmap_of(to_prescription(client, model)[1])
    assert plan["source"] == "large" and [t for t, _, _ in model.prescriptions] == ["large", "large"]


def test_prescription_missing_gap_item_is_invalid_and_everything_invalid_means_default_order(world):
    client, model, _ = world
    model.plans = ["missing_gap"] * 3
    plan = roadmap_of(to_prescription(client, model)[1])
    assert "must be in the plan" in model.prescriptions[1][2]["previous_error"]
    assert plan["source"] == "default" and plan["source_label"] == "Default order"
    assert plan["items"][0]["concept_id"] == "p1" and plan["items"][0]["why_md"] == "Your check showed a terminology gap here."


def test_prescription_provider_failure_gives_the_default_order_with_its_label(world):
    client, model, _ = world
    model.plans = ["down", "down"]
    sid, response = to_prescription(client, model)
    plan = roadmap_of(response)
    assert plan["source_label"] == "Default order" and plan["items"][0]["label"] == "Programming fundamentals"
    assert [t for t, _, _ in model.prescriptions] == ["large", "mid"]            # a down provider is not retried on the same tier
    assert response["stage"] == "prescription"                                    # and the conversation goes on


def test_prescription_over_budget_makes_no_call_and_uses_the_default_order(world, monkeypatch):
    client, model, database = world
    monkeypatch.setitem(__import__("app.model_config", fromlist=["x"]).BUDGET_EUR, "prescription", 0.0001)
    plan = roadmap_of(to_prescription(client, model)[1])
    assert model.prescriptions == [] and plan["source_label"] == "Default order"


def test_prescription_budget_stops_the_large_tier_and_uses_mid(world, monkeypatch):
    client, model, database = world
    mc = __import__("app.model_config", fromlist=["x"])
    monkeypatch.setitem(mc.BUDGET_EUR, "prescription", 0.02)            # one large call (0.01 logged) leaves room only for mid
    model.plans = ["bad_order", "valid"]
    plan = roadmap_of(to_prescription(client, model)[1])
    assert [t for t, _, _ in model.prescriptions] == ["large", "mid"]   # no second large attempt
    assert plan["source_label"] == "Plan by Haiku (fallback)"
    with sqlite3.connect(database) as connection:
        assert connection.execute("SELECT count(*) FROM llm_calls WHERE role='prescription'").fetchone()[0] == 2


def test_prescription_terms_are_bridged_only_when_they_appeared_in_the_check_questions():
    from app.prescription import appears, to_roadmap
    facts = {"goal": "Java", "explanation_language": "fr", "prerequisites": [{
        "id": "p0", "subject": "Programming fundamentals", "findings": ["terminology"],
        "evidence": [{"prompt": "Que signifie le mot allemand 'Zuweisung' ?", "correct_choice": "Affectation (assignation)"}]}]}
    pair = lambda de, fr: {"de": de, "explanation": fr}
    plan = Plan(goal="x", items=[{"order": 1, "concept_id": "p0", "label": "x", "builds_on": [], "why_md": "w", "first_step_md": "f",
                                  "verify_md": "v", "term_bridge": [pair("Zuweisung", "affectation"), pair("Zuweisung", "assignment"),
                                                                    pair("Schleife", "boucle")]}])
    assert to_roadmap(plan, facts)["items"][0]["term_bridge"] == [{**pair("Zuweisung", "affectation"), "gloss": None}]
    facts["explanation_language"] = "de"
    assert to_roadmap(plan, facts)["items"][0]["term_bridge"] == []          # nothing to bridge into German
    assert appears("zuweisung", "Das Wort Zuweisung.") and not appears("zu", "Zuweisung")


def test_router_once_makes_a_single_attempt_and_reports_why_the_output_was_rejected(tmp_path, monkeypatch):
    from pydantic import BaseModel
    from app.model_config import mode_for
    for name in ("PRICE_LARGE_IN", "PRICE_LARGE_OUT", "OPENROUTER_PRICE_LARGE_IN", "OPENROUTER_PRICE_LARGE_OUT"):
        monkeypatch.setenv(name, "1")
    monkeypatch.setenv("OPENROUTER_MODEL_LARGE", "m")
    monkeypatch.setenv("BEDROCK_MODEL_MID", "m")
    class Out(BaseModel):
        value: int
    router, calls = Router(str(tmp_path / "r.db")), []
    monkeypatch.setattr(router, "_request", lambda *a: (calls.append(a) or {"value": 1}, 10, 5))
    def refuse(value):
        raise ValueError("not in this order")
    with pytest.raises(InvalidOutput, match="not in this order"):
        router.call("prescription", {}, mode_for("prescription", 50), Out, "s", validate=refuse, once=True)
    assert len(calls) == 1                                                     # one attempt, one tier: no hidden retries


# ------------------------------------------------------------------------------------------ Retry while the first request still runs
def test_a_retry_of_a_request_that_is_still_running_gets_its_answer_and_changes_nothing_twice(world):
    """The page offers Retry after 45 s, with the same submission_id, while the server may still be working on the first."""
    client, model, database = world
    sid = say(client)["session_id"]
    model.intents.append({"intent": "set_goal", "subject": "Java"})
    body = {"submission_id": str(uuid4()), "session_id": sid, "message": "I want to learn Java"}
    model.sleep = 0.6
    with TestClient(create_app(database)) as shared, ThreadPoolExecutor(2) as pool:   # one event loop, as in production
        first = pool.submit(shared.post, "/api/chat", json=body)
        time.sleep(0.2)
        second = pool.submit(shared.post, "/api/chat", json=body)
        a, b = first.result(30), second.result(30)
    assert a.status_code == b.status_code == 200, (a.text, b.text)
    assert a.json() == b.json()                                                # the same answer, not a second turn
    assert model.intents == []                                                 # the message was read once
    history = client.get(f"/api/chat/{sid}").json()["messages"]
    assert [m["text_md"] for m in history if m["role"] == "user"].count("I want to learn Java") == 1


# ------------------------------------------------------------------------------------------ the Pascal bridge keeps the plan
def stored(database, sid):
    """The saved Ana state and the saved mentor run it points to."""
    with sqlite3.connect(database) as connection:
        state = json.loads(connection.execute("SELECT payload FROM ana_sessions WHERE id=?", (sid,)).fetchone()[0])
        run = json.loads(connection.execute("SELECT payload FROM mentor_runs WHERE id=?", (state["mentor_id"],)).fetchone()[0])
    return state, run


def test_the_bridge_keeps_the_prerequisites_the_student_confirmed(world):
    client, model, database = world
    sid = walk_to_prerequisites(client, model)
    before, run_before = stored(database, sid)
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français"],
                          "explanation_language": "fr", "confidence": [{"prerequisite_index": i, "rating": r} for i, r in enumerate((3, 2, 4))]})
    response = say(client, sid, message="Pascal, French, explain in French, 3 2 4")
    after, run_after = stored(database, sid)
    assert after["prerequisites"] == before["prerequisites"]                         # the same names, reasons and order (ids)
    assert after["mentor_id"] == before["mentor_id"] and run_after["prerequisites"] == run_before["prerequisites"]
    assert after["background"]["confidence"] == {"p0": 3, "p1": 2, "p2": 4}         # the ratings are still there
    assert run_before["background"] is None and run_after["background"] == "fr_pascal"   # only the bridge was added
    assert model.calls.count(("readiness_mentor", "MentorPlan")) == 1
    facts = model.texts[-1]["facts"]
    assert facts["bridge_added"] is True and "bridge_changed" not in facts           # Ana does not announce a change
    assert not actions(response, "show_prerequisites")                               # and the board keeps what the student confirmed
    assert response["stage"] == "request_material"


def test_a_bridge_that_has_to_change_the_prerequisites_says_so_in_one_sentence(world):
    client, model, database = world
    model.plan_names = [("Problem solving", "Discrete mathematics", "Computer architecture basics")]   # no Programming fundamentals
    sid = walk_to_prerequisites(client, model)
    before, _ = stored(database, sid)
    model.intents.append({"intent": "give_background", "prior_languages": ["Pascal"], "spoken_languages": ["Français"],
                          "explanation_language": "fr", "confidence": [{"prerequisite_index": i, "rating": r} for i, r in enumerate((3, 2, 4))]})
    response = say(client, sid, message="Pascal, French, explain in French, 3 2 4")
    after, run_after = stored(database, sid)
    assert [p["subject"] for p in before["prerequisites"]] != [p["subject"] for p in after["prerequisites"]]
    assert run_after["background"] == "fr_pascal" and model.calls.count(("readiness_mentor", "MentorPlan")) == 2
    assert model.texts[-1]["facts"]["bridge_changed"] is True
    assert "changed your prerequisites" in model.texts[-1]["draft"]
    assert [p["subject"] for p in actions(response, "show_prerequisites")[0]["prerequisites"]] == \
        [p["subject"] for p in after["prerequisites"]]                               # the board shows the new list
    assert after["background"]["confidence"] == {"p0": 3}                            # only the unchanged row keeps its rating


# ------------------------------------------------------------------------------------------ the readiness graph (P4)
def test_graph_nodes_carry_gap_counts_evidence_and_what_the_student_brings(world):
    client, model, _ = world
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"terminology": 0})
    graph = actions(response, "update_graph")[0]["graph"]
    assert graph["bring"] == {"prior_languages": ["Pascal"], "spoken_languages": ["Français", "Deutsch"]}
    node = next(n for n in graph["nodes"] if n["id"] == "p1")
    assert node["gap"] == "terminology" and node["state"] == "needs_practice"
    assert (node["answers_right"], node["answers_total"]) == (3, 4)               # the check only: practice comes later
    assert [e["question_id"] for e in node["evidence"]] == ["foundation", "notation", "terminology", "transfer"]
    wrong = next(e for e in node["evidence"] if e["question_id"] == "terminology")
    assert wrong["result"] == "not right" and wrong["prompt"] and wrong["student_answer"] == "A"
    assert all("correct_choice" not in e for e in node["evidence"])               # the answer key stays out of the board
    cited = [(r["course_id"], r["pdf_page"], r["excerpt"]) for r in node["pdf_refs"]]
    assert cited and {course for course, _, _ in cited} == {"demo"}               # "Highlight on slide" needs the course
    assert len(set(cited)) == len(cited)                                          # the check's source is not listed twice
    assert next(n for n in graph["nodes"] if n["id"] == "p2")["gap"] is None      # unchecked: no gap, no counts
    assert client.get(f"/api/chat/{sid}").json()["board"]["graph"]["nodes"] == graph["nodes"]


def test_self_rating_differs_only_when_it_contradicts_the_check():
    from app.ana import Machine, new_state
    state = new_state()
    state["prerequisites"] = [{"subject": s, "reason": "r"} for s in ("A", "B", "C", "D")]
    state["background"]["confidence"] = {"p0": 5, "p1": 1, "p2": 3, "p3": 5}
    state["results"] = [{"index": 0, "gaps": ["concept"], "detail": [], "topic": "t", "subject": "A"},        # sure, but a gap
                        {"index": 1, "gaps": [], "detail": [], "topic": "t", "subject": "B"},                 # unsure, but shown
                        {"index": 2, "gaps": ["terminology"], "detail": [], "topic": "t", "subject": "C"},    # middling: no marker
                        {"index": 3, "gaps": ["not_sure"], "detail": [], "topic": "t", "subject": "D"}]       # thin evidence: no claim
    nodes = Machine(None, ":memory:", None).graph(state)["nodes"]
    assert [n["rating_differs"] for n in nodes] == [True, True, False, False]
    assert [n["gap"] for n in nodes] == ["concept", None, "terminology", "not_sure"]


# ----------------------------------------------------------------------------------------- the first dose (P6)
def graded(client, sid, response, choice):
    return say(client, sid, event={"type": "answer_graded", "question_id": answer_mentor(client, response, choice)})


def start_dose(client, model, answers=({"terminology": 0},)):
    sid, response = to_prescription(client, model, answers=answers)
    assert actions(response, "show_chips")[0]["chips"] == [{"chip": "continue", "value": "yes", "label": "Commencer l'étape 1"}]
    return sid, chip(client, sid, "continue")


def test_first_dose_uses_the_mentor_lesson_with_the_term_bridge_and_a_pass_demonstrates_the_node(world):
    client, model, database = world
    sid, response = start_dose(client, model)
    assert response["stage"] == "first_dose"
    practice = actions(response, "show_question")[0]
    assert practice["phase"] == "practice" and practice["question"]["id"] == "practice"
    assert "affectation" in practice["lesson"]["text_md"]
    assert practice["lesson"]["term_bridge"] == [{"de": "Zuweisung", "explanation": "affectation", "gloss": None}]
    # reload in the middle of the lesson
    view = TestClient(create_app(database)).get(f"/api/chat/{sid}").json()
    assert view["stage"] == "first_dose" and view["board"]["question"] == practice

    response = graded(client, sid, response, 0)                                  # practice wrong: said honestly, then go on
    assert response["messages"][-1]["text_md"] == ("Ta réponse d'entraînement n'est pas encore juste. Avant une nouvelle question\u00a0: "
        "qu'est-ce qui t'a surpris dans **Zuweisung** par rapport à ce que tu connaissais de Pascal\u00a0? (non noté)")
    response = say(client, sid, message="Que = suffit en Java.")                  # the reflection, then the fresh question
    fresh = actions(response, "show_question")[0]
    assert fresh["phase"] == "reassessment" and "lesson" not in fresh            # the fresh question is answered unaided
    assert response["messages"][-1]["text_md"] == ("Merci, j'ai enregistré ta réflexion. "
                                                   "Voici maintenant une nouvelle question sur Programming fundamentals, sans la leçon.")
    assert not actions(response, "update_graph")

    response = graded(client, sid, response, 1)                                  # the fresh question right
    assert response["stage"] == "done"
    node = next(n for n in actions(response, "update_graph")[0]["graph"]["nodes"] if n["id"] == "p1")
    assert node["state"] == "demonstrated" and node["gap"] is None and node["history"] == {"was": "terminology", "detail": []}
    assert (node["answers_right"], node["answers_total"]) == (3, 4)
    assert response["messages"][-1]["text_md"].startswith(
        "Ta réponse à la nouvelle question, « B », est juste : Programming fundamentals passe de « lacune de terminologie » à « acquis ».")
    board = client.get(f"/api/chat/{sid}").json()["board"]                       # and it survives a reload
    assert next(n for n in board["graph"]["nodes"] if n["id"] == "p1")["history"]["was"] == "terminology"


@pytest.mark.parametrize("choice, said", [(0, "« A », n'est pas juste"), (None, "Tu as dit que tu ne sais pas encore")])
def test_first_dose_fail_is_said_honestly_and_changes_nothing_on_the_graph(world, choice, said):
    client, model, _ = world
    sid, response = start_dose(client, model)
    graded(client, sid, response, 1)                                             # practice right does not count as a pass
    response = say(client, sid, message="Rien de spécial.")
    response = graded(client, sid, response, choice)
    assert response["stage"] == "done"
    node = next(n for n in actions(response, "update_graph")[0]["graph"]["nodes"] if n["id"] == "p1")
    assert node["state"] == "needs_practice" and node["gap"] == "terminology" and node["history"] is None
    text = response["messages"][-1]["text_md"]
    assert said in text and "demande encore de la pratique" in text and "Prochaine étape : Start with one worked example." in text
    assert "acquis" not in text and "Bravo" not in text


def test_first_dose_resumes_the_check_of_plan_item_1_not_the_last_one(world):
    client, model, database = world
    sid, response = start_dose(client, model, answers=({"terminology": 0}, {}))   # p0 was checked last
    with sqlite3.connect(database) as connection:
        run = __import__("json").loads(connection.execute("SELECT payload FROM mentor_runs ORDER BY rowid DESC LIMIT 1").fetchone()[0])
    assert run["active_index"] == 1
    assert actions(response, "show_question")[0]["answer"]["assessment_id"] == run["checks"]["1"]["id"]


def test_no_start_button_without_a_lesson(world):
    client, model, _ = world
    sid, response = to_prescription(client, model, answers=({}, {}))              # no gap: item 1 was never checked
    assert not actions(response, "show_chips")
    assert model.texts[-1]["facts"]["no_lesson_because"] == "not_checked" and "has not been checked" in model.texts[-1]["draft"]


def test_plan_is_prefetched_at_the_diagnosis_and_written_only_once(world):
    client, model, database = world
    model.plan_gate.clear()                                                       # the plan takes a while
    sid, response = bridge_session(client, model)
    response = play(client, sid, {"terminology": 0})
    assert response["stage"] == "diagnosis"                                       # the diagnosis does not wait for it
    say(client, sid)
    say(client, sid, message="ok")                                                # nor do further turns start another one
    assert client.get(f"/api/chat/{sid}").json()["board"]["plan_ready"] is False
    threading.Timer(0.3, model.plan_gate.set).start()
    response = chip(client, sid, "continue")                                      # waits for the running call
    plan = roadmap_of(response)
    assert plan["source"] == "large"
    say(client, sid)
    assert len(model.prescriptions) == 1
    assert client.get(f"/api/chat/{sid}").json()["board"]["plan_ready"] is True


def test_a_finished_prefetch_survives_a_restart(world):
    client, model, database = world
    sid, response = bridge_session(client, model)
    play(client, sid, {"terminology": 0})
    wait(list(ana_module.PLAN_JOBS.values()), timeout=10)
    ana_module.PLAN_JOBS.clear()                                                  # what a restart loses
    restarted = TestClient(create_app(database))
    assert roadmap_of(chip(restarted, sid, "continue"))["source"] == "large"
    assert len(model.prescriptions) == 1


def test_term_bridge_terms_are_short_or_replaced_by_the_headword_or_dropped():
    from app.prescription import PlanItem, bridge_for, short_term
    long = "opération qui range une valeur dans une variable"
    assert short_term("affectation", None) == "affectation"
    assert short_term("affectation de variable", None) == "affectation de variable"      # three words are fine
    assert short_term(long, "affectation : " + long) == "affectation"
    assert short_term(long, "affectation (" + long + ")") == "affectation"
    assert short_term(long, long) is None and short_term(long, None) is None             # no headword: drop the pair
    prerequisite = {"findings": ["terminology"], "lesson": "Zuweisung veut dire affectation. Schleife veut dire boucle.",
                    "evidence": [{"prompt": "Que signifie Zuweisung ?", "correct_choice": long}]}
    item = lambda *pairs: PlanItem(order=1, concept_id="p0", label="x", why_md="w", builds_on=[], first_step_md="f", verify_md="v",
                                   term_bridge=[dict(zip(("de", "explanation", "gloss"), p)) for p in pairs])
    gloss = "affectation : on range une valeur"
    assert bridge_for(item(("Zuweisung", long, gloss)), prerequisite, "fr") == [{"de": "Zuweisung", "explanation": "affectation", "gloss": gloss}]
    assert bridge_for(item(("Zuweisung", long, None), ("Schleife", "boucle", None), ("Zuweisung", "assignation", None)),
                      prerequisite, "fr") == []      # too long / German term not in the questions / term not in the check


def test_a_slow_plan_call_is_abandoned_in_time(tmp_path, monkeypatch):
    from app import prescription
    for name in ("PRICE_MID", "OPENROUTER_PRICE_LARGE"):
        monkeypatch.setenv(f"{name}_IN", "1")
        monkeypatch.setenv(f"{name}_OUT", "1")
    monkeypatch.setattr(prescription, "TIMEOUT_S", 0.2)
    release = threading.Event()
    class Slow:
        def call(self, *args, **kwargs):
            release.wait(5)
            raise LLMUnavailable("late")
    facts = {"goal": "Java", "explanation_language": "en", "prerequisites": []}
    async def timed():
        start = time.perf_counter()
        roadmap = await prescription.prescribe(Slow(), str(tmp_path / "t.db"), "s", facts, [])
        return roadmap, time.perf_counter() - start
    try:
        roadmap, seconds = __import__("asyncio").run(timed())
    finally:
        release.set()
    assert roadmap["source"] == "default" and seconds < 3
