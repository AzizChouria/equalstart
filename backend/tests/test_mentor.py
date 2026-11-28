import pytest
from fastapi.testclient import TestClient

from app.llm import LLMUnavailable, Router
from app.main import create_app
from app.schemas import MentorCheckDraft, MentorPlan
from test_students import seed_course


@pytest.mark.parametrize(("target", "foundation", "subject"), [
    ("Machine learning", 0, "Linear algebra"), ("Java", 1, "Programming fundamentals"),
])
def test_retention_transfer_and_fresh_check(tmp_path, monkeypatch, target, foundation, subject):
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
    plan = client.post("/api/mentor", json={"subject": target}).raise_for_status().json()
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
    assert response["question"]["id"] == "transfer"
    assert response["evidence"] == []
    assert response["target_connection"] is None
    assert answer("foundation", foundation).json() == response
    assert answer("foundation", 2).status_code == 409
    response = answer("transfer", 0).raise_for_status().json()
    assert response["question"]["id"] == "practice" and response["lesson"]
    assert response["target_connection"]
    assert [result["correct"] for result in response["evidence"]] == [True, False]
    response = answer("practice", 0).raise_for_status().json()
    assert response["question"]["id"] == "reassessment"
    done = answer("reassessment", 1).raise_for_status().json()
    assert done["question"] is None and done["evidence"][-1]["correct"] is True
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
            draft = {"source_concept_id": "updates", "topic": "Variable assignment",
                     "target_connection": "Tracking assignments helps you debug changes in program state.",
                     "lesson": "Use the previous value to evaluate the right side before storing."}
            for stage in ("foundation", "transfer", "practice", "reassessment"):
                draft[stage] = {"prompt": f"Which statement applies in this {stage} question?",
                                "choices": ["One", "Two", "Three"], "answer": 1}
        else:
            draft = {"prerequisites": [{"subject": name, "reason": "This connects directly to the target course.",
                                        "search_terms": ["variables", "tracing"]}
                                       for name in ("Programming", "Functions", "Control flow")]}
        result = result_type.model_validate(draft)
        validate(result)
        return result

    monkeypatch.setattr(Router, "call", provide)
    plan = client.post("/api/mentor", json={"subject": "Software engineering"}).raise_for_status().json()
    assert plan["source"] == "ai" and plan["question"] is None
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
