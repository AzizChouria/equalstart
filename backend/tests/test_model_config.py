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
    assert model_config.mode_for("readiness_mentor", 100)["budget_eur_per_session"] == 0.08
    assert model_config.mode_for("course_analyzer", 100)["budget_eur_per_session"] == 0.10
    assert model_config.mode_for("quiz_solver", 100)["budget_eur_per_session"] == model_config.DEFAULT_BUDGET_EUR
    mode = model_config.mode_for("prescription", 700)
    assert mode == {"models": {"prescription": "large"}, "max_tokens": {"prescription": 700}, "budget_eur_per_session": 0.06}


# The most a full live run of path A or B cost, per budget (15 runs). readiness_mentor is partly an estimate. See BUDGET_EUR.
MEASURED_MAX = {"ana_chat": 0.0459, "readiness_mentor": 0.0367, "diagnosis_summary": 0.0293, "prescription": 0.0211,
                "course_analyzer": 0.0011}


@pytest.mark.parametrize("role, spent", MEASURED_MAX.items())
def test_every_budget_leaves_about_twice_what_a_full_live_run_costs(role, spent):
    assert model_config.BUDGET_EUR[role] >= 1.9 * spent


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


def solver_router(tmp_path, monkeypatch, verdicts):
    """A router whose solver models answer from `verdicts` ({model: value or exception}); 1 agrees with the key."""
    router, seen = Router(str(tmp_path / "solver.db")), []

    def request(provider, model, *args):
        seen.append(model)
        if isinstance(verdicts[model], Exception):
            raise verdicts[model]
        return {"value": verdicts[model]}, 3, 2

    def verify(result):
        if result.value != 1:
            raise ValueError("Quiz solutions do not match the draft keys.")

    monkeypatch.setattr(router, "_request", request)
    return router, seen, lambda: router.call("quiz_solver", {}, model_config.mode_for("quiz_solver", 100), Result, "s", validate=verify)


def test_quiz_solver_chain_goes_up_to_the_large_tier_and_never_to_the_small_one():
    assert model_config.chain("mid", "quiz_solver") == [("mid", "bedrock"), ("large", "openrouter")]
    assert model_config.chain("large", "quiz_solver") == [("large", "openrouter")]
    assert model_config.chain("mid", "readiness_mentor") == [("mid", "bedrock"), ("small", "bedrock")]  # others are unchanged


@pytest.mark.parametrize("haiku, sonnet, accepted, models", [
    (1, 0, True, ["bedrock-mid"]),                                             # Haiku agrees: no tiebreaker
    (0, 1, True, ["bedrock-mid", "or-large"]),                                 # Haiku disagrees, Sonnet decides
    (0, 0, False, ["bedrock-mid", "or-large"]),                                # both disagree: rejected after one verdict each
    (0, httpx.ConnectError("down"), False, ["bedrock-mid", "or-large"]),       # no tiebreaker available: still rejected
])
def test_quiz_solver_uses_sonnet_as_the_tiebreaker(tmp_path, priced, monkeypatch, haiku, sonnet, accepted, models):
    router, seen, solve = solver_router(tmp_path, monkeypatch, {"bedrock-mid": haiku, "or-large": sonnet, "bedrock-small": 1})
    if accepted:
        assert solve().value == 1
    else:
        with pytest.raises(LLMUnavailable):
            solve()
    assert seen == models


def test_quiz_solver_is_not_downgraded_to_the_small_tier_over_budget(tmp_path, priced, monkeypatch):
    router, seen, solve = solver_router(tmp_path, monkeypatch, {"bedrock-mid": 0, "or-large": 0, "bedrock-small": 1})
    db.log_call(router.database, dict(session_id="s", role="readiness_mentor", provider="bedrock", model="m",
                                      in_tokens=1, out_tokens=1, eur=1.0, ms=1, status="ok"))
    with pytest.raises(LLMUnavailable):
        solve()
    assert seen == ["bedrock-mid", "or-large"]
    assert model_config.downgrade("mid", "readiness_mentor") == "small"                                # others still are


@pytest.mark.parametrize("role", ["ana_chat", "readiness_mentor", "course_analyzer"])
def test_a_full_run_never_drops_to_nova_lite_over_budget(tmp_path, priced, monkeypatch, role):
    router, models = Router(str(tmp_path / "run.db")), []

    def request(provider, model, *args):
        models.append(model)
        return {"value": 1}, 1, 1

    monkeypatch.setattr(router, "_request", request)
    for spent in (MEASURED_MAX[role], 0.9 * MEASURED_MAX[role], 1.0):               # one full run, almost a second one, far too much
        db.log_call(router.database, dict(session_id="s", role="diagnosis_summary", provider="openrouter", model="m",
                                          in_tokens=1, out_tokens=1, eur=spent, ms=1, status="ok"))
        router.call(role, {}, model_config.mode_for(role, 100), Result, "s")
    assert models == ["bedrock-mid", "bedrock-mid", "bedrock-small"]                 # the limit itself still works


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
