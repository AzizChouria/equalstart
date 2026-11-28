"""Model configuration: role -> tier, tier -> provider, fallback chain, budgets, and that nothing falls back to mock."""
import httpx
import pytest
from pydantic import BaseModel

from app import db, model_config
from app.llm import LLMUnavailable, Router


class Result(BaseModel):
    value: int


def test_role_tier_mapping_is_in_one_place():
    expected = {"readiness_mentor": "mid", "course_analyzer": "mid", "quiz_solver": "mid", "ana_chat": "mid",
                "prescription": "large", "diagnosis_summary": "large"}
    for role, tier in expected.items():
        assert model_config.tier_for(role) == tier
    with pytest.raises(KeyError):
        model_config.tier_for("unknown_role")


def test_openrouter_only_serves_large_and_chain_never_contains_mock():
    assert model_config.chain("large") == [("large", "openrouter"), ("mid", "bedrock"), ("small", "bedrock")]
    assert model_config.chain("mid") == [("mid", "bedrock"), ("small", "bedrock")]
    assert model_config.chain("small") == [("small", "bedrock")]
    assert {provider for tier in ("small", "mid", "large") for _, provider in model_config.chain(tier)} == {"bedrock", "openrouter"}
    assert [p for t, p in model_config.chain("mid")] == ["bedrock", "bedrock"]  # mid/small never use OpenRouter


def test_budgets_live_in_the_config():
    assert model_config.mode_for("readiness_mentor", 100)["budget_eur_per_session"] == 0.03
    assert model_config.mode_for("course_analyzer", 100)["budget_eur_per_session"] == 0.10
    assert model_config.mode_for("quiz_solver", 100)["budget_eur_per_session"] == model_config.DEFAULT_BUDGET_EUR
    mode = model_config.mode_for("prescription", 700)
    assert mode == {"models": {"prescription": "large"}, "max_tokens": {"prescription": 700}, "budget_eur_per_session": 0.03}


@pytest.fixture
def priced(monkeypatch):
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    for name in ("SMALL", "MID", "LARGE"):
        monkeypatch.setenv(f"BEDROCK_MODEL_{name}", f"bedrock-{name.lower()}")
    monkeypatch.setenv("OPENROUTER_MODEL_LARGE", "or-large")
    for prefix in ("PRICE", "OPENROUTER_PRICE"):
        for tier in ("SMALL", "MID", "LARGE"):
            monkeypatch.setenv(f"{prefix}_{tier}_IN", "1")
            monkeypatch.setenv(f"{prefix}_{tier}_OUT", "2")


def test_large_uses_openrouter_then_falls_back_to_mid_then_small(tmp_path, priced, monkeypatch):
    router = Router(str(tmp_path / "chain.db"))
    seen = []

    def request(provider, model, *args):
        seen.append((provider, model))
        if model in ("or-large", "bedrock-mid"):
            raise httpx.ConnectError("down")
        return {"value": 7}, 3, 2

    monkeypatch.setattr(router, "_request", request)
    mode = model_config.mode_for("prescription", 100)
    assert router.call("prescription", {}, mode, Result, "s1").value == 7
    assert seen == [("openrouter", "or-large"), ("bedrock", "bedrock-mid"), ("bedrock", "bedrock-small")]
    rows = db.connect(router.database).execute("SELECT role, provider, model, status FROM llm_calls ORDER BY id").fetchall()
    assert [(r[1], r[2], r[3]) for r in rows] == [("openrouter", "or-large", "provider_error"), ("bedrock", "bedrock-mid", "provider_error"), ("bedrock", "bedrock-small", "ok")]


def test_mid_roles_never_touch_openrouter_and_never_fall_back_to_mock(tmp_path, priced, monkeypatch):
    router = Router(str(tmp_path / "mid.db"))
    providers = []

    def request(provider, model, *args):
        providers.append(provider)
        raise httpx.ConnectError("down")

    monkeypatch.setattr(router, "_request", request)
    with pytest.raises(LLMUnavailable):
        router.call("readiness_mentor", {}, model_config.mode_for("readiness_mentor", 100), Result, "s2", mock={"value": 1})
    assert providers == ["bedrock", "bedrock"]  # mid then small, both Bedrock; the mock fixture is never used


def test_every_call_is_logged_with_role_model_tokens_and_cost(tmp_path, priced, monkeypatch):
    router = Router(str(tmp_path / "log.db"))
    monkeypatch.setattr(router, "_request", lambda *a: ({"value": 1}, 1000, 500))
    router.call("course_analyzer", {}, model_config.mode_for("course_analyzer", 100), Result, "s3")
    role, provider, model, tin, tout, eur = db.connect(router.database).execute(
        "SELECT role, provider, model, in_tokens, out_tokens, eur FROM llm_calls").fetchone()
    assert (role, provider, model, tin, tout) == ("course_analyzer", "bedrock", "bedrock-mid", 1000, 500)
    assert eur == pytest.approx((1000 * 1 + 500 * 2) / 1_000_000)


def test_claude_5_models_are_called_without_temperature():
    assert model_config.inference_config("eu.anthropic.claude-haiku-5-5", 100) == {"maxTokens": 100}
    assert model_config.inference_config("eu.amazon.nova-lite-v1:0", 100) == {"maxTokens": 100, "temperature": 0}
