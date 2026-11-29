import json
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import db
from app.llm import LLMUnavailable, Router
from app.main import create_app
from app.schemas import MentorBridgeDraft, MentorCheckDraft, MentorPlan, QuizSolutions
from test_students import seed_course


@pytest.mark.parametrize(("target", "foundation", "subject", "probes", "finding"), [
    ("Machine learning", 0, "Linear algebra", [], "application"),
    ("Machine learning", None, "Linear algebra", [], "concept"),
    ("Java", 1, "Programming fundamentals", [("notation", 2), ("terminology", 1)], "terminology"),
    ("Java", 1, "Programming fundamentals", [("notation", 0), ("terminology", 0)], "notation"),
    ("Java", 0, "Programming fundamentals", [("notation", 0), ("terminology", 1)], "concept"),
])
def test_retention_transfer_and_fresh_check(tmp_path, monkeypatch, target, foundation, subject, probes, finding):
    database = str(tmp_path / "mentor.db")
    client = TestClient(create_app(database))
    names = ["Problem solving", subject, "Discrete mathematics"]
    keys = {"foundation": 1 if probes else 0, "transfer": 2, "practice": 0, "reassessment": 1}
    if probes:
        keys.update(notation=2, terminology=0)
    positions = iter(keys.values())
    monkeypatch.setattr("app.schemas.randbelow", lambda _: next(positions))

    def provide(self, role, messages, mode, result_type, session_id, *, validate=None, schema=None):
        if result_type is QuizSolutions:
            assert role == "quiz_solver"
            assert {question["id"] for question in messages["questions"]} == keys.keys()
            assert all(set(question) == {"id", "prompt", "choices"} for question in messages["questions"])
            assert all(question["choices"] == ["One", "Two", "Three"] for question in messages["questions"])
            result = result_type(solutions=[{"id": stage, "choice": ["One", "Two", "Three"][key],
                                             "explanation": "The result follows the rule used in this question."}
                                            for stage, key in keys.items()])
            validate(result)
            return result
        assert role == "readiness_mentor" and messages["target"] == target
        if result_type is MentorPlan:
            result = result_type(prerequisites=[{"subject": name, "reason": "A provider-supplied prerequisite reason.",
                                               "search_terms": ["variables", "Skalarprodukt"]}
                                               for name in names])
        else:
            assert result_type is (MentorBridgeDraft if probes else MentorCheckDraft)
            assert set(schema["properties"]["questions"]["items"]["required"]) == {
                "id", "prompt", "correct_answer", "distractor_1", "distractor_2"
            }
            assert "$defs" not in schema
            assert messages["concepts"] == {} and messages["prerequisite"] == subject
            assert "assume no course attendance" in messages["task"]
            questions = []
            for stage, key in keys.items():
                options = ["One", "Two", "Three"]
                correct = options.pop(key)
                questions.append({"id": stage, "prompt": f"A new question generated for {target}: {stage}?",
                                  "correct_answer": correct, "distractor_1": options[0], "distractor_2": options[1]})
            result = result_type(source_concept_id="no_material", topic=subject,
                                 target_connection="For model scores.",
                                 lesson="Start with a simple example and work through it in small steps.",
                                 questions=questions)
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", provide)
    goal = {"subject": target, "background": "fr_pascal"} if probes else {"subject": target}
    plan = client.post("/api/mentor", json=goal).raise_for_status().json()
    url = "/api/mentor/" + plan["id"]
    assert plan["source"] == "ai" and [p["subject"] for p in plan["prerequisites"]] == names
    assert plan["prerequisites"][1]["search_terms"] == ["variables", "Skalarprodukt"]
    assert plan["question"] is None and plan["assessment_index"] is None
    assert client.post(url + "/check", json={"prerequisite_index": 3}).status_code == 422
    plan = client.post(url + "/check", json={"prerequisite_index": 1}).raise_for_status().json()
    assert plan["assessment_source"] == "ai" and plan["assessment_index"] == 1
    assert plan["assessment_evidence"] is None
    assert plan["question"]["id"] == "foundation"
    assert plan["question"]["prompt"] == f"A new question generated for {target}: foundation?"
    assert plan["question"]["language"] == ("fr" if probes else "en")
    assert plan["target_connection"] is None
    assert set(plan["question"]) == {"id", "prompt", "choices", "language"}
    feedback_url = url + "/feedback?assessment_id=" + plan["assessment_id"]
    assert client.get(feedback_url).raise_for_status().json()["answers"] == []
    reflection = {"assessment_id": plan["assessment_id"], "text": "I will apply the rule to the new example before choosing."}
    assert client.post(url + "/reflection", json=reflection).status_code == 409

    def answer(stage, choice):
        return client.post(url + "/answer", json={"question_id": stage, "choice": choice,
                                                  "assessment_source": "ai", "assessment_id": plan["assessment_id"]})

    assert answer("transfer", 0).status_code == 409
    response = answer("foundation", foundation).raise_for_status().json()
    assert response["evidence"] == []
    assert response["target_connection"] is None
    feedback = client.get(feedback_url).raise_for_status().json()
    assert feedback["source"] is None
    assert [entry["question_id"] for entry in feedback["answers"]] == ["foundation"]
    graded = feedback["answers"][0]
    assert graded["correct"] is (None if foundation is None else foundation == keys["foundation"])
    assert graded["correct_answer"] == ["One", "Two", "Three"][keys["foundation"]]
    assert graded["explanation"] == "The result follows the rule used in this question."
    assert answer("foundation", foundation).json() == response
    assert answer("foundation", 2).status_code == 409
    for stage, choice in probes:
        assert response["question"]["id"] == stage and response["evidence"] == []
        response = answer(stage, choice).raise_for_status().json()
    assert response["question"]["id"] == "transfer"
    assert response["question"]["language"] == ("de" if probes else "en")
    response = answer("transfer", 0).raise_for_status().json()
    assert response["question"]["id"] == "practice" and response["lesson"]
    assert response["target_connection"]
    assert response["findings"] == [finding]
    assert [record["question_id"] for record in response["evidence"]] == ["foundation", *(stage for stage, _ in probes), "transfer"]
    response = answer("practice", 0).raise_for_status().json()
    assert response["question"]["id"] == "reassessment"
    assert client.post(url + "/reflection", json=reflection).raise_for_status().json() == reflection
    assert client.post(url + "/reflection", json=reflection).raise_for_status().json() == reflection
    assert TestClient(create_app(database)).get(feedback_url).json()["reflection"] == reflection["text"]
    done = answer("reassessment", 1).raise_for_status().json()
    assert done["question"] is None and done["evidence"][-1]["correct"] is True
    assert done["progress"]["1"]["complete"] is True
    assert done["progress"]["1"]["state"] == ("needs_practice" if finding == "concept" else "demonstrated")
    assert TestClient(create_app(database)).get(url).json() == done
    names[1] = "Algorithms"
    second = client.post("/api/mentor", json={"subject": target}).raise_for_status().json()
    assert [p["subject"] for p in second["prerequisites"]] == names
    assert second["question"] is None and second["assessment_index"] is None
    assert client.get(url).json() == done


def test_known_goal_reports_provider_failure(tmp_path, monkeypatch):
    def unavailable(*args, **kwargs):
        raise LLMUnavailable()

    monkeypatch.setattr(Router, "call", unavailable)
    client = TestClient(create_app(str(tmp_path / "mentor.db")))
    response = client.post("/api/mentor", json={"subject": "Machine learning"})
    assert response.status_code == 503
    assert response.json()["error"] == "mentor_unavailable"


def test_generated_plan_checks_material_and_preserves_verified_excerpt(tmp_path, monkeypatch):
    database = str(tmp_path / "mentor.db")
    client = TestClient(create_app(database))
    seed_course(database)
    calls = []
    solver_choice = "Two"

    def provide(self, role, messages, mode, result_type, session_id, *, validate=None, schema=None):
        calls.append(result_type)
        if result_type is QuizSolutions:
            stages = [q["id"] for q in messages["questions"]]
            assert schema["required"] == stages
            assert all(node["required"] == ["explanation", "choice"] for node in schema["properties"].values())
            result = result_type.model_validate({
                stage: {"choice": solver_choice, "explanation": "Apply the assignment rule."} for stage in stages
            })
            try:
                validate(result)
            except ValueError as exc:
                raise LLMUnavailable() from exc
            return result
        assert role == "readiness_mentor"
        if result_type is MentorCheckDraft:
            assert messages["concepts"]["updates"]["excerpt"] == "Zuweisung"
            assert "same skill" in messages["task"]
            if messages["prerequisite"] == "Programming":
                assert messages["target_syllabus_excerpt"]["source_slide"] == 23
            draft = {"source_concept_id": "updates", "topic": "Variable assignment",
                     "target_connection": "Tracking assignments helps you debug changes in program state.",
                     "lesson": "Use the previous value to evaluate the right side before storing."}
            for stage in ("foundation", "transfer", "practice", "reassessment"):
                draft[stage] = {"prompt": f"Which statement applies in this {stage} question?",
                                "choices": ["One", "Two", "Three"], "answer": 1}
        else:
            assert messages["syllabus"]["updates"]["evidence"]["excerpt"] == "Zuweisung"
            draft = {"prerequisites": [{"subject": name, "reason": "This connects directly to the target course.",
                                        "search_terms": ["variables", "tracing"],
                                        "syllabus_concept_id": "updates" if name == "Programming" else None}
                                       for name in ("Programming", "Functions", "Control flow")]}
        if result_type is MentorCheckDraft:
            draft = {"source_concept_id": "updates", "foundation": {**draft, "lesson_placeholder": ""}}
        result = result_type.model_validate(draft)
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", provide)
    plan = client.post("/api/mentor", json={"subject": "Software engineering", "syllabus_course_id": "demo"}).raise_for_status().json()
    assert plan["source"] == "ai" and plan["question"] is None
    assert plan["syllabus_title"] == "Informatik 1"
    assert plan["syllabus_evidence"]["0"]["source_slide"] == 23
    url = "/api/mentor/" + plan["id"]
    assert client.post(url + "/material", json={"prerequisite_index": 0, "course_id": "demo"}).is_success
    ready = client.post(url + "/check", json={"prerequisite_index": 0}).raise_for_status().json()
    assert ready["assessment_source"] == "ai" and ready["assessment_evidence"] is None
    assert client.post(url + "/check", json={"prerequisite_index": 0}).json() == ready
    assert calls == [MentorPlan, MentorCheckDraft, QuizSolutions, QuizSolutions]  # Haiku, then the Sonnet confirmation
    for stage in ("foundation", "transfer"):
        result = client.post(url + "/answer", json={"question_id": stage, "choice": 1,
                                                   "assessment_source": "ai"}).raise_for_status().json()
    assert result["assessment_evidence"]["source_slide"] == 23
    assert result["assessment_evidence"]["excerpt"] == "Zuweisung"
    assert client.get(url + "/feedback", params={"assessment_id": ready["assessment_id"]}).json()["source"] == result["assessment_evidence"]
    assert result["target_connection"] == "Tracking assignments helps you debug changes in program state."
    assert result["question"] is None and result["lesson"] is None
    assert result["progress"]["0"]["state"] == "demonstrated"
    client.post(url + "/material", json={"prerequisite_index": 1, "course_id": "demo"}).raise_for_status()
    second = client.post(url + "/check", json={"prerequisite_index": 1}).raise_for_status().json()
    assert second["assessment_id"] != ready["assessment_id"]
    assert second["progress"]["0"] == result["progress"]["0"]
    answer = {"question_id": "foundation", "choice": 0, "assessment_source": "ai"}
    assert client.post(url + "/answer", json={**answer, "assessment_id": ready["assessment_id"]}).status_code == 409
    client.post(url + "/answer", json={**answer, "assessment_id": second["assessment_id"]}).raise_for_status()
    reopened = client.post(url + "/select", json={"prerequisite_index": 0}).raise_for_status().json()
    assert reopened["evidence"] == result["evidence"]
    resumed = TestClient(create_app(database)).post(url + "/select", json={"prerequisite_index": 1}).raise_for_status().json()
    assert resumed["question"]["id"] == "transfer"

    before = client.post(url + "/material", json={"prerequisite_index": 2, "course_id": "demo"}).raise_for_status().json()
    solver_choice = "__ambiguous__"
    rejected = client.post(url + "/check", json={"prerequisite_index": 2})
    assert rejected.status_code == 503 and rejected.json()["error"] == "mentor_unavailable"
    assert calls[-6:] == [MentorCheckDraft, QuizSolutions] * 3
    assert client.get(url).json() == before

    def unavailable(*args, **kwargs):
        raise LLMUnavailable()

    monkeypatch.setattr(Router, "call", unavailable)
    response = client.post(url + "/check", json={"prerequisite_index": 2})
    assert response.status_code == 503 and response.json()["error"] == "mentor_unavailable"
    assert not client.get(url).json()["progress"]["2"]["has_check"]


def test_legacy_reviewed_check_does_not_gain_stages_mid_run(tmp_path):
    database = str(tmp_path / "mentor.db")
    client = TestClient(create_app(database))
    run = {"id": "mentor_old", "subject": "Java", "example": "java", "reviewed_index": 0, "materials": {},
           "prerequisites": [{"subject": s, "reason": "An older generated prerequisite."}
                             for s in ("Programming fundamentals", "Logic", "Debugging")],
           "evidence": [{"question_id": "foundation", "choice": 1, "correct": True}]}
    with closing(db.connect(database)) as connection, connection:
        connection.execute("INSERT INTO mentor_runs VALUES (?, ?)", (run["id"], json.dumps(run)))
    url = "/api/mentor/mentor_old"
    assert client.get(url).json()["question"]["id"] == "transfer"
    response = client.post(url + "/answer", json={"question_id": "transfer", "choice": 2,
                                                  "assessment_source": "reviewed"}).raise_for_status().json()
    assert response["question"] is None and response["progress"]["0"]["state"] == "demonstrated"
