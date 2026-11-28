import sqlite3

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import create_app
from app.content import load_content
from app.packs import validate_pack
from app.state import require_phase
from app.llm import converse, model_for_tier


def test_static_and_resume(tmp_path, monkeypatch):
    monkeypatch.setenv("MOCK_LLM", "1")
    path = str(tmp_path / "test.db")
    client = TestClient(create_app(path))
    assert client.get("/api/health").json() == {"ok": True, "llm_provider": "mock"}
    modes = client.get("/api/modes").json()
    assert {m["mode"] for m in modes} == {"tum", "charity"}
    for mode in modes:
        pack = client.get(f'/api/packs/{mode["pack_id"]}').json()
        assert set(pack) == {"id", "title", "target_node", "nodes", "edges"}
        assert all(set(node) == {"id", "label", "terms"} for node in pack["nodes"])
        for entry in ("upload", "readiness"):
            response = client.post("/api/sessions", json={"mode": mode["mode"], "entry": entry})
            assert response.status_code == 200
            snapshot = response.json()
            assert snapshot["phase"] == entry
            assert "answer" not in snapshot["original_problem"]
            assert (snapshot["first_readiness_item"] is not None) == (entry == "readiness")
            # New application and new SQLite connection must recover the same snapshot.
            restarted = TestClient(create_app(path))
            assert restarted.get(f'/api/sessions/{snapshot["session_id"]}').json() == snapshot
    with sqlite3.connect(path) as database:
        assert database.execute("SELECT count(*) FROM events").fetchone()[0] == 4
    for url in ("/api/packs/missing", "/api/sessions/missing"):
        response = client.get(url)
        assert response.status_code == 404
        assert response.json()["error"] == "not_found"
    assert client.post("/api/sessions", json={"mode": "tum", "problem_id": "missing"}).status_code == 404


def test_invalid_pack_and_phase():
    packs, _ = load_content()
    pack = packs["linalg_tum"].model_copy(deep=True)
    pack.edges[0].source = "missing"
    with pytest.raises(ValueError):
        validate_pack(pack)
    require_phase("upload", "upload")
    with pytest.raises(HTTPException) as caught:
        require_phase("upload", "confirm")
    assert caught.value.status_code == 409
    assert caught.value.detail["error"] == "invalid_phase"


def test_bedrock_transport(monkeypatch):
    monkeypatch.delenv("BEDROCK_MODEL_SMALL", raising=False)
    monkeypatch.setenv("BEDROCK_MODEL_ID", "default")
    assert model_for_tier("small") == "default"
    monkeypatch.setenv("BEDROCK_MODEL_SMALL", "override")
    assert model_for_tier("small") == "override"

    class Client:
        def converse(self, **kwargs):
            assert kwargs["inferenceConfig"]["maxTokens"] == 32
            assert kwargs["modelId"] == "override"
            return {"ok": True}

    assert converse(Client(), "override", []) == {"ok": True}
    with pytest.raises(ValueError):
        converse(Client(), "override", [], max_tokens=0)
