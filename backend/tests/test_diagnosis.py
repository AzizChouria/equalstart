import json
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app import db
from app.main import create_app
from app.llm import Router, LLMUnavailable
from app.content import load_content
from app.agents.diagnostician import backtrack


def test_all_demo_attempts_and_upload_boundaries(tmp_path, monkeypatch):
    monkeypatch.setenv("MOCK_LLM", "1")
    database = str(tmp_path / "demo.db")
    client = TestClient(create_app(database))
    packs, modes = load_content()
    for mode, config in modes.items():
        pack = packs[config["pack_id"]]
        for demo in pack.demo_attempts:
            session = client.post("/api/sessions", json={"mode": mode}).json()
            url = f'/api/sessions/{session["session_id"]}/attempt'
            response = client.post(url, data={"demo_attempt_id": demo.id})
            assert response.status_code == 200, response.text
            result = response.json()
            assert result["diagnosis"]["root_node_id"] == demo.expected_root_node
            assert result["diagnosis"]["misconception_id"] == demo.expected_misconception
            assert result["graph"]["backtrack_path"] == backtrack(pack, pack.target_node, demo.expected_root_node)
            assert result["phase"] == "confirm"
            assert result["session_cost_eur"] == 0
            assert client.get("/api/cost", params={"session_id": session["session_id"]}).json()["session_eur"] == 0
            assert "Demo fixture" in result["diagnosis"]["explanation_md"]
            assert client.post(url, data={"demo_attempt_id": demo.id}).status_code == 409
            resumed = TestClient(create_app(database)).get(f'/api/sessions/{session["session_id"]}').json()
            assert resumed["phase"] == "confirm"
            assert resumed["graph"] == result["graph"]
    session = client.post("/api/sessions", json={"mode": "tum"}).json()
    url = f'/api/sessions/{session["session_id"]}/attempt'
    assert client.post(url, data={"text": "random work"}).status_code == 503  # No invented mock diagnosis.
    assert client.post(url, data={"text": ""}).status_code == 422
    assert client.post(url, data={"text": "a", "demo_attempt_id": "b"}).status_code == 422
    assert client.post(url, files={"image": ("bad.png", b"not an image", "image/png")}).status_code == 422
    assert client.post(url, content=b"x" * (4 * 1024 * 1024 + 1)).status_code == 413
    demo = packs["linalg_tum"].demo_attempts[0]
    assert client.post(url, data={"text": "\n".join(demo.steps)}).status_code == 200


class Result(BaseModel):
    value: int


def test_router_retry_fallback_and_cost(tmp_path, monkeypatch):
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("BEDROCK_MODEL_ID", "test-model")
    monkeypatch.setenv("OPENROUTER_MODEL", "test-fallback")
    for prefix in ("PRICE", "OPENROUTER_PRICE"):
        for tier in ("LARGE", "MID"):
            monkeypatch.setenv(f"{prefix}_{tier}_IN", "1")
            monkeypatch.setenv(f"{prefix}_{tier}_OUT", "2")
    database = str(tmp_path / "calls.db")
    router = Router(database)
    _, modes = load_content()
    calls = []

    def request(provider, model, messages, schema, max_tokens, image):
        calls.append(provider)
        if len(calls) == 1:
            return "invalid JSON", 10, 5
        return {"value": 2}, 20, 10

    monkeypatch.setattr(router, "_request", request)
    assert router.call("diagnostician", {}, modes["tum"], Result, "test").value == 2
    assert calls == ["openrouter", "openrouter"]  # large tier is served by OpenRouter (model_config.TIER_PROVIDER)
    assert db.session_cost(database, "test") == pytest.approx(0.00006)
    with sqlite3.connect(database) as connection:
        assert connection.execute("SELECT status FROM llm_calls ORDER BY id").fetchall() == [("invalid_output",), ("ok",)]

    def fallback(provider, *args):
        if provider == "openrouter":  # large tier down -> falls back to the mid tier on Bedrock
            raise httpx.ConnectError("offline")
        return json.dumps({"value": 3}), 5, 5

    monkeypatch.setattr(router, "_request", fallback)
    assert router.call("diagnostician", {}, modes["tum"], Result, "fallback").value == 3
    monkeypatch.setattr(router, "_request", lambda *args: ("bad", 1, 1))
    with pytest.raises(LLMUnavailable):
        router.call("diagnostician", {}, modes["tum"], Result, "invalid")


def test_missing_prices_prevent_paid_calls(tmp_path, monkeypatch):
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.delenv("PRICE_LARGE_IN", raising=False)
    monkeypatch.delenv("OPENROUTER_PRICE_LARGE_IN", raising=False)
    router = Router(str(tmp_path / "calls.db"))
    monkeypatch.setattr(router, "_request", lambda *args: pytest.fail("Must not make an unpriced call"))
    _, modes = load_content()
    with pytest.raises(LLMUnavailable):
        router.call("diagnostician", {}, modes["tum"], Result, "missing-price")


def test_structured_transports_and_budget(tmp_path, monkeypatch):
    router = Router(str(tmp_path / "transport.db"))

    class Bedrock:
        def converse(self, **request):
            assert request["toolConfig"]["toolChoice"] == {"tool": {"name": "submit_result"}}
            assert request["inferenceConfig"]["maxTokens"] == 700
            return {"output": {"message": {"content": [{"toolUse": {"name": "submit_result", "input": {"value": 1}}}]}},
                    "usage": {"inputTokens": 4, "outputTokens": 2}}

    router.client = Bedrock()
    assert router._request("bedrock", "test", {}, Result.model_json_schema(), 700, None) == ({"value": 1}, 4, 2)
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key-not-a-credential")

    def post(url, **kwargs):
        assert kwargs["json"]["response_format"]["type"] == "json_schema"
        return httpx.Response(200, request=httpx.Request("POST", url), json={
            "choices": [{"message": {"content": '{"value": 2}'}}],
            "usage": {"prompt_tokens": 3, "completion_tokens": 2}})

    monkeypatch.setattr(httpx, "post", post)
    assert router._request("openrouter", "test", {}, Result.model_json_schema(), 700, None) == ('{"value": 2}', 3, 2)
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("BEDROCK_MODEL_MID", "downgraded")
    monkeypatch.setenv("PRICE_MID_IN", "1")
    monkeypatch.setenv("PRICE_MID_OUT", "2")
    db.log_call(router.database, dict(session_id="budget", role="diagnostician", provider="bedrock", model="test",
        in_tokens=1, out_tokens=1, eur=0.11, ms=1, status="ok"))
    def downgraded(provider, model, *args):
        assert model == "downgraded"
        return {"value": 3}, 1, 1
    monkeypatch.setattr(router, "_request", downgraded)
    _, modes = load_content()
    assert router.call("diagnostician", {}, modes["tum"], Result, "budget").value == 3


def test_invalid_diagnosis_evidence_is_not_accepted(tmp_path, monkeypatch):
    from app.agents.diagnostician import diagnose
    from app.agents.reader import read_steps
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("PRICE_LARGE_IN", "1")
    monkeypatch.setenv("PRICE_LARGE_OUT", "2")
    router = Router(str(tmp_path / "invalid.db"))
    invalid = {"root_node_id": "identity", "misconception_id": "identity_all_entries", "misconception_text": "test",
               "confidence": 0.9, "explanation_md": "test", "evidence_step_index": 0, "evidence_quote": "invented evidence"}
    monkeypatch.setattr(router, "_request", lambda *args: (invalid, 1, 1))
    packs, modes = load_content()
    steps = read_steps(router, modes["tum"], "bad", text="student work")
    with pytest.raises(LLMUnavailable):
        diagnose(router, packs["linalg_tum"], modes["tum"], "bad", "orig_eig_1", steps)


def test_photo_pipeline_with_stubbed_provider(tmp_path, monkeypatch):
    import io
    from PIL import Image
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    monkeypatch.setenv("BEDROCK_MODEL_ID", "test-model")
    for tier in ("MID", "LARGE"):
        for direction in ("IN", "OUT"):
            monkeypatch.setenv(f"PRICE_{tier}_{direction}", "1")
    packs, _ = load_content()
    demo = packs["linalg_tum"].demo_attempts[0]
    steps = [{"index": i, "content": text} for i, text in enumerate(demo.steps)]
    def request(self, provider, model, messages, schema, max_tokens, image):
        if image:
            assert image[0] == "png"
            return {"steps": steps}, 10, 20
        return {"root_node_id": "identity", "misconception_id": "identity_all_entries",
                "misconception_text": "test", "confidence": 0.9, "explanation_md": "Check the identity matrix.",
                "evidence_step_index": 0, "evidence_quote": demo.steps[0]}, 30, 40
    monkeypatch.setattr(Router, "_request", request)
    client = TestClient(create_app(str(tmp_path / "photo.db")))
    session = client.post("/api/sessions", json={"mode": "tum"}).json()
    photo = io.BytesIO()
    Image.new("RGB", (64, 64), "white").save(photo, format="PNG")
    response = client.post(f'/api/sessions/{session["session_id"]}/attempt',
        files={"image": ("test.png", photo.getvalue(), "image/png")})
    assert response.status_code == 200, response.text
    assert response.json()["diagnosis"]["root_node_id"] == "identity"
    assert response.json()["session_cost_eur"] == pytest.approx(0.0001)
