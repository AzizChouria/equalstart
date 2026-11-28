import pymupdf
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.course_schemas import CourseAnalysis
from app.courses import AnalysisDraft, extract_pdf, resolve_evidence, validate_analysis
from app.llm import Router, LLMUnavailable
from app.main import create_app


def pdf_bytes(text="Assignment changes the value of a variable. A condition controls a loop.", slide=23):
    with pymupdf.open() as document:
        page = document.new_page()
        page.insert_text((40, 50), text)
        page.insert_text((280, page.rect.height - 25), str(slide))
        return document.tobytes()


def analysis():
    return CourseAnalysis(title="Synthetic test course", concepts=[{
        "id": "assignment", "label": {"de": "Zuweisung", "en": "Assignment"},
        "description": "Updating a variable", "role": "taught", "origin": "explicit",
        "evidence": [{"pdf_page": 1, "source_slide": 23,
                      "excerpt": "Assignment changes the value of a variable."}]}], edges=[],
        terms=[{"de": "Zuweisung", "en": "assignment", "fr": "affectation"}])


def test_extract_and_validate():
    pages = extract_pdf(pdf_bytes())
    assert pages[0]["source_slide"] == 23
    validate_analysis(analysis(), pages)
    invalid = analysis()
    invalid.concepts[0].evidence[0].excerpt = "invented source"
    with pytest.raises(ValueError):
        validate_analysis(invalid, pages)
    invalid = analysis()
    invalid.concepts[0].evidence[0].source_slide = 99
    with pytest.raises(ValueError):
        validate_analysis(invalid, pages)
    invalid_data = analysis().model_dump()
    invalid_data["edges"] = [{"source": "assignment", "target": "assignment"}]
    invalid = CourseAnalysis.model_validate(invalid_data)
    with pytest.raises(ValueError):
        validate_analysis(invalid, pages)


def test_invalid_documents():
    with pytest.raises(HTTPException) as caught:
        extract_pdf(b"invalid")
    assert caught.value.detail["error"] == "pdf_invalid"
    with pytest.raises(HTTPException) as caught:
        extract_pdf(pdf_bytes(text=""))
    assert caught.value.detail["error"] == "pdf_no_text"
    with pymupdf.open() as document:
        for _ in range(21):
            document.new_page()
        with pytest.raises(HTTPException) as caught:
            extract_pdf(document.tobytes())
        assert caught.value.detail["error"] == "pdf_too_large"
    with pymupdf.open() as document:
        document.new_page()
        encrypted = document.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256,
                                     owner_pw="owner", user_pw="user")
        with pytest.raises(HTTPException) as caught:
            extract_pdf(encrypted)
        assert caught.value.detail["error"] == "pdf_encrypted"


def test_upload_persist_cache_and_failure(tmp_path, monkeypatch):
    calls = []
    def call(self, role, messages, mode, result_type, session_id, **kwargs):
        calls.append(role)
        assert result_type is AnalysisDraft
        payload = analysis().model_dump()
        payload["concepts"][0]["evidence"] = [1]
        value = result_type.model_validate(payload)
        kwargs["validate"](value)
        return value
    monkeypatch.setattr(Router, "call", call)
    database = str(tmp_path / "course.db")
    client = TestClient(create_app(database))
    file = pdf_bytes()
    response = client.post("/api/courses", files={"pdf": ("course.pdf", file, "application/pdf")})
    assert response.status_code == 200, response.text
    course = response.json()
    assert course["page_count"] == 1
    assert course["concepts"][0]["role"] == "taught"
    assert course["concepts"][0]["label"]["fr"] is None
    assert course["terms"][0]["fr"] == "affectation"
    assert course["concepts"][0]["evidence"][0]["excerpt"].startswith("Assignment changes")
    restarted = TestClient(create_app(database))
    assert restarted.get(f'/api/courses/{course["course_id"]}').json() == course
    response = restarted.post("/api/courses?use_cached=true", files={"pdf": ("course.pdf", file)})
    assert response.json()["analysis_source"] == "cached"
    assert response.json()["terms"][0]["fr"] == "affectation"
    assert len(calls) == 1
    assert restarted.post("/api/courses?use_cached=true", files={"pdf": ("other.pdf", pdf_bytes(slide=24))}).status_code == 404
    assert client.get("/api/courses/missing").status_code == 404
    assert client.post("/api/courses", files={"wrong": ("file.pdf", file)}).status_code == 422
    def unavailable(*args, **kwargs):
        raise LLMUnavailable("unavailable")
    monkeypatch.setattr(Router, "call", unavailable)
    failed = client.post("/api/courses", files={"pdf": ("course.pdf", file)})
    assert failed.status_code == 503
    assert failed.json()["error"] == "llm_unavailable"
    # Provider failure must never silently return a previous result.
    assert client.post("/api/courses?use_cached=true", files={"pdf": ("course.pdf", file)}).status_code == 200


def test_model_cannot_supply_unknown_evidence_id():
    payload = analysis().model_dump()
    payload["concepts"][0]["evidence"] = [99]
    with pytest.raises(ValueError, match="source passage"):
        resolve_evidence(AnalysisDraft.model_validate(payload), {})


def test_missing_generated_title_uses_neutral_display_title():
    payload = analysis().model_dump(exclude={"title"})
    payload["concepts"][0]["evidence"] = [1]
    evidence = {1: analysis().concepts[0].evidence[0].model_dump()}
    draft = AnalysisDraft.model_validate(payload)
    assert resolve_evidence(draft, evidence).title == "Uploaded course material"
