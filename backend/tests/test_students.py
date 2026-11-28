from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import create_app
from app.schemas import CourseResponse


def seed_course(database):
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
                            analysis_source="mock", analyzed_at="2026-11-28T00:00:00Z",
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
