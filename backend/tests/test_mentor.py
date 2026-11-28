import json
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import db
from app.llm import LLMUnavailable, Router
from app.main import create_app
from app.schemas import MentorCheckDraft, MentorPlan
from test_students import seed_course


@pytest.mark.parametrize(("target", "foundation", "subject", "probes", "finding"), [
    ("Machine learning", 0, "Linear algebra", [], "application"),
    ("Java", 1, "Programming fundamentals", [("notation", 2), ("terminology", 1)], "terminology"),
    ("Java", 1, "Programming fundamentals", [("notation", 0), ("terminology", 0)], "notation"),
    ("Java", 0, "Programming fundamentals", [("notation", 0), ("terminology", 1)], "concept"),
])
def test_retention_transfer_and_fresh_check(tmp_path, monkeypatch, target, foundation, subject, probes, finding):
    database = str(tmp_path / "mentor.db")
    client = TestClient(create_app(database))
    names = ["Problem solving", subject, "Discrete mathematics"]

    def provide(self, role, messages, mode, result_type, session_id, *, validate):
        assert role == "readiness_mentor" and messages["target"] == target
        assert result_type is MentorPlan
        result = result_type(prerequisites=[{"subject": name, "reason": "A provider-supplied prerequisite reason.",
                                           "search_terms": ["variables", "Skalarprodukt"]}
                                           for name in names])
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", provide)
    goal = {"subject": target, "background": "fr_pascal"} if probes else {"subject": target}
    plan = client.post("/api/mentor", json=goal).raise_for_status().json()
    url = "/api/mentor/" + plan["id"]
    assert plan["source"] == "ai" and [p["subject"] for p in plan["prerequisites"]] == names
    assert plan["prerequisites"][1]["search_terms"] == ["variables", "Skalarprodukt"]
    assert plan["assessment_source"] == "reviewed" and plan["assessment_index"] == 1
    assert plan["question"]["id"] == "foundation"
    assert ("linear model" if target == "Machine learning" else "Java") in plan["question"]["prompt"]
    assert plan["target_connection"] is None
    assert set(plan["question"]) == {"id", "prompt", "choices", "language"}

    def answer(stage, choice):
        return client.post(url + "/answer", json={"question_id": stage, "choice": choice,
                                                  "assessment_source": "reviewed"})

    assert answer("transfer", 0).status_code == 409
    response = answer("foundation", foundation).raise_for_status().json()
    assert response["evidence"] == []
    assert response["target_connection"] is None
    assert answer("foundation", foundation).json() == response
    assert answer("foundation", 2).status_code == 409
    for stage, choice in probes:
        assert response["question"]["id"] == stage and response["evidence"] == []
        response = answer(stage, choice).raise_for_status().json()
    assert response["question"]["id"] == "transfer"
    response = answer("transfer", 0).raise_for_status().json()
    assert response["question"]["id"] == "practice" and response["lesson"]
    assert response["target_connection"]
    assert response["findings"] == [finding]
    assert [record["question_id"] for record in response["evidence"]] == ["foundation", *(stage for stage, _ in probes), "transfer"]
    response = answer("practice", 0).raise_for_status().json()
    assert response["question"]["id"] == "reassessment"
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

    def provide(self, role, messages, mode, result_type, session_id, *, validate):
        assert role == "readiness_mentor"
        calls.append(result_type)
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
        result = result_type.model_validate(draft)
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", provide)
    plan = client.post("/api/mentor", json={"subject": "Software engineering", "syllabus_course_id": "demo"}).raise_for_status().json()
    assert plan["source"] == "ai" and plan["question"] is None
    assert plan["syllabus_title"] == "Informatik 1"
    assert plan["syllabus_evidence"]["0"]["source_slide"] == 23
    url = "/api/mentor/" + plan["id"]
    assert client.post(url + "/check", json={"prerequisite_index": 0}).status_code == 422
    assert client.post(url + "/material", json={"prerequisite_index": 0, "course_id": "demo"}).is_success
    ready = client.post(url + "/check", json={"prerequisite_index": 0}).raise_for_status().json()
    assert ready["assessment_source"] == "ai" and ready["assessment_evidence"] is None
    assert client.post(url + "/check", json={"prerequisite_index": 0}).json() == ready
    assert len(calls) == 2
    for stage in ("foundation", "transfer"):
        result = client.post(url + "/answer", json={"question_id": stage, "choice": 1,
                                                   "assessment_source": "ai"}).raise_for_status().json()
    assert result["assessment_evidence"]["source_slide"] == 23
    assert result["assessment_evidence"]["excerpt"] == "Zuweisung"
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
