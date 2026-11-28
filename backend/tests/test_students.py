from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import db
from app.llm import Router
from app.main import create_app
from app.schemas import CourseResponse


def seed_course(database, source="mock"):
    concepts = [
        {"id": key, "label": {"de": german, "en": english}, "description": english,
         "role": "taught", "origin": "explicit",
         "evidence": [{"pdf_page": page, "source_slide": slide, "excerpt": german}]}
        for key, german, english, page, slide in (
            ("updates", "Zuweisung", "Assignment", 3, 23),
            ("branching", "Selektion", "Selection", 4, 28),
            ("iteration", "Iteration", "Loops", 5, 32),
        )
    ]
    course = CourseResponse(course_id="demo", document_sha256="test-fixture", page_count=6,
                            analysis_source=source, analyzed_at="2026-11-28T00:00:00Z",
                            session_cost_eur=0, title="Informatik 1", concepts=concepts, terms=[],
                            edges=[{"source": "updates", "target": "iteration"},
                                   {"source": "branching", "target": "iteration"}])
    with closing(db.connect(database)) as connection, connection:
        connection.execute("INSERT INTO courses VALUES (?, ?, ?)",
                           (course.course_id, course.document_sha256, course.model_dump_json()))


@pytest.mark.parametrize(("answers", "gap", "followups"), [
    (["B", 12, "C", 7, 4], "terminology", 1),
    (["A", 6, 3, 7, 8], "concept", 1),
    (["B", 6, "C", 3, 7, 4], "mixed", 2),
    (["B", 6, "C", 5, 7, 4], "uncertain", 2),
])
def test_diagnostic_paths_resume_and_retry(tmp_path, answers, gap, followups):
    database = str(tmp_path / "students.db")
    client = TestClient(create_app(database))
    seed_course(database)
    profile = {"course_id": "demo", "explanation_lang": "fr", "programming_languages": ["Pascal"]}
    student = client.post("/api/students", json=profile).json()
    other = client.post("/api/students", json=profile).json()
    student_url = f'/api/students/{student["student_id"]}'
    next_url, answer_url = student_url + "/diagnostic/next", student_url + "/diagnostic/answer"
    wrong_question = {"submission_id": "foreign", "question_id": other["current_question"]["question_id"], "answer": "A"}
    rejected = client.post(answer_url, json=wrong_question)
    assert rejected.status_code == 409
    assert rejected.json()["error"] == "invalid_question"

    seen = {}
    findings = []
    for index, answer in enumerate(answers):
        question = client.post(next_url).json()["question"]
        assert "answer" not in question and "expected" not in question
        if index == 0:
            client = TestClient(create_app(database))
            assert client.get(student_url).json()["current_question"] == question
            assert client.post(next_url).json()["question"] == question

        submission = {"submission_id": str(index), "question_id": question["question_id"], "answer": answer}
        response = client.post(answer_url, json=submission)
        assert response.status_code == 200, response.text
        result = response.json()
        assert client.post(answer_url, json=submission).json() == result
        conflicting = client.post(answer_url, json={**submission, "answer": "different"})
        assert conflicting.status_code == 409
        assert conflicting.json()["error"] == "submission_conflict"
        seen[result["response_id"]] = question
        if result["finding"]:
            findings.append(result["finding"])

    assert sum(q["kind"] == "followup" and q["lang"] == "fr" for q in seen.values()) == followups
    assert findings[0]["gap_type"] == gap
    assert len(findings[0]["evidence"]) == 2 + followups
    for entry in findings[0]["evidence"]:
        assert seen[entry["response_id"]]["question_id"] == entry["question_id"]
    assert client.post(next_url).json() == {"question": None}
    assert client.get(student_url).json()["phase"] == "learning"
    priorities = client.get(student_url + "/priorities").json()
    assert priorities["priorities"][0]["concept_id"] == "updates"
    if gap == "concept":
        assert [p["concept_id"] for p in priorities["priorities"]] == ["updates", "iteration"]
        assert priorities["priorities"][1]["builds_on"] == ["branching"]


@pytest.mark.parametrize(("diagnostic_answers", "practice_answer", "reassess_answer", "state"), [
    (["B", 12, "C", 7, 4], 4, "C", "demonstrated"),
    (["A", 6, 3, 7, 4], 5, 6, "demonstrated"),
    (["A", 6, 3, 7, 4], None, 5, "needs_practice"),
])
def test_complete_learning_loop(tmp_path, monkeypatch, diagnostic_answers, practice_answer, reassess_answer, state):
    database = str(tmp_path / "learning.db")
    client = TestClient(create_app(database))
    calls = []
    def choose_cue(self, role, messages, mode, result_type, session_id, **kwargs):
        calls.append(messages["student_reflection"])
        return result_type.model_validate({"cue": "accurate"})
    monkeypatch.setattr(Router, "call", choose_cue)
    live = reassess_answer == "C"
    seed_course(database, "live" if live else "mock")
    student = client.post("/api/students", json={"course_id": "demo", "explanation_lang": "fr"}).json()
    student_url = f'/api/students/{student["student_id"]}'
    create = {"submission_id": "module", "concept_id": "updates"}
    assert client.post(student_url + "/module", json=create).status_code == 409
    assert client.get(student_url + "/progress").raise_for_status().json()["initial_findings"] == []
    findings = []
    for index, answer in enumerate(diagnostic_answers):
        question = client.post(student_url + "/diagnostic/next").json()["question"]
        response = client.post(student_url + "/diagnostic/answer", json={
            "submission_id": f"diagnostic-{index}", "question_id": question["question_id"], "answer": answer})
        assert response.status_code == 200
        if finding := response.json()["finding"]:
            findings = [finding]
    assert client.post(student_url + "/module", json={**create, "concept_id": "iteration"}).status_code == 422
    module = client.post(student_url + "/module", json=create).raise_for_status().json()
    assert client.post(student_url + "/module", json=create).json() == module
    assert ("affectation" in module["explanation_md"]) == (reassess_answer == "C")
    url = f'/api/modules/{module["module_id"]}'
    question_id = module["challenge"]["question_id"]
    assert "expected" not in module["challenge"]
    assert client.post(url + "/reflection", json={"submission_id": "early", "text": "too soon"}).status_code == 409
    previous_hint = None
    wrong_attempts = 3 if practice_answer is None else 2
    for index in range(wrong_attempts):
        attempt = {"submission_id": f"try-{index}", "question_id": question_id, "answer": 0}
        feedback = client.post(url + "/attempt", json=attempt).raise_for_status().json()
        assert feedback["hints_used"] == index + 1
        assert feedback["hint_md"] and feedback["hint_md"] != previous_hint
        assert client.post(url + "/attempt", json=attempt).json() == feedback
        previous_hint = feedback["hint_md"]
    if practice_answer is not None:
        feedback = client.post(url + "/attempt", json={
            "submission_id": "solved", "question_id": question_id, "answer": practice_answer,
            "reasoning": "Use the old value on the right."}).raise_for_status().json()
        assert feedback["correct"] is True
    assert feedback["next"] == "reflect"
    assert client.post(url + "/reflection", json={"submission_id": "blank", "text": "  "}).status_code == 422
    reflection = {"submission_id": "reflect", "text": "I used the prior value before storing the result."}
    reflection_result = client.post(url + "/reflection", json=reflection).raise_for_status().json()
    revealed = reflection_result["reassessment"]
    assert ("identifies the rule" in reflection_result["ack_md"]) == live
    assert revealed["question_id"] != question_id
    assert revealed["prompt_md"] != module["challenge"]["prompt_md"]
    client = TestClient(create_app(database))
    assert client.get(url).json()["reassessment"] == revealed
    assert client.post(url + "/reflection", json=reflection).json()["reassessment"] == revealed
    assert client.post(url + "/reflection", json={**reflection, "submission_id": "reflect-again"}).json()["reassessment"] == revealed
    assert calls == ([reflection["text"]] if live else [])
    assert client.post(url + "/reassess", json={
        "submission_id": "stale", "question_id": question_id, "answer": reassess_answer}).status_code == 409
    submission = {"submission_id": "final", "question_id": revealed["question_id"], "answer": reassess_answer}
    result = client.post(url + "/reassess", json=submission).raise_for_status().json()
    assert result["concept_state"]["state"] == state
    assert client.post(url + "/reassess", json=submission).json() == result
    assert client.post(url + "/reassess", json={**submission, "answer": 0}).status_code == 409
    assert client.get(student_url).json()["phase"] == "done"
    progress = client.get(student_url + "/progress").raise_for_status().json()
    assert len(progress["initial_evidence"]) == len(diagnostic_answers)
    assert findings and progress["initial_findings"] == findings
    assert len(progress["practised"]) == wrong_attempts + int(practice_answer is not None)
    assert progress["reflections"][0]["text"] == reflection["text"]
    assert len(progress["reassessment"]) == 1
    assert bool(progress["priorities"]) == (state == "needs_practice")
