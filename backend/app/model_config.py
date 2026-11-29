"""Model configuration in one place: which tier each role uses, which provider serves each tier,
the fallback chain between tiers, and the per-session budgets.

Models and prices are NOT here: they come from the environment (see .env.example):
  small/mid  -> Bedrock:     BEDROCK_MODEL_SMALL / BEDROCK_MODEL_MID,  PRICE_<TIER>_IN / PRICE_<TIER>_OUT
  large      -> OpenRouter:  OPENROUTER_MODEL_LARGE,                   OPENROUTER_PRICE_LARGE_IN / _OUT
(prices are verified EUR per million tokens). OpenRouter is used ONLY for the large tier.
"""

# Which tier each role runs on. Roles not listed here (the legacy pack/Max agents) bring their own
# tiers through modes/*.json and are routed by the same provider + fallback rules below.
ROLE_TIER = {
    "readiness_mentor": "mid",
    "course_analyzer": "mid",
    "examiner": "mid",            # reflection cue in learning.py
    "quiz_solver": "mid",         # independent check of generated quiz answer keys
    "ana_chat": "mid",            # Ana's messages and intent parsing
    "prescription": "large",      # Ana's study plan (prescription.py): large, then mid, then a code-sorted plan
    "diagnosis_summary": "large",  # Ana's diagnosis text (diagnosis.py): large, then mid, then the fixed text
}

# Which provider serves each tier. Never "mock": mocks are only ever chosen explicitly (MOCK_LLM=1).
TIER_PROVIDER = {"small": "bedrock", "mid": "bedrock", "large": "openrouter"}

# If a tier cannot answer (unconfigured, unpriced, provider down, invalid output twice), try this one next.
FALLBACK_TIER = {"large": "mid", "mid": "small"}

# Roles with their own chain. quiz_solver checks generated answer keys: a weaker model must never overrule a stronger
# one, so it goes UP (Haiku, then Sonnet as the tiebreaker), never to the small tier, not even over budget.
ROLE_FALLBACK = {"quiz_solver": {"mid": "large"}}

# Attempts per tier. The solver gives one verdict per model: asking again until one agrees would accept wrong keys.
DEFAULT_ATTEMPTS = 2
ROLE_ATTEMPTS = {"quiz_solver": 1}

# Per-session spend (EUR) above which a call is downgraded one tier (see Router.call). The spend counts every role that
# uses the same session id. About twice the most a full live run cost (18 runs of paths A and B, 29 Nov 2026), so that a
# normal run never reaches Nova Lite.
DEFAULT_BUDGET_EUR = 0.03
BUDGET_EUR = {
    "ana_chat": 0.13,  # a whole Ana session, with the plan and a diagnosis that needed its retry: up to 0.062
    # A mentor run, with its solver. Measured: 0.021 with redrafts and Sonnet tiebreaks, before Sonnet had to confirm
    # practice and the fresh question. Two confirmations add up to 0.016, so about 0.037. Without redrafts: 0.017.
    "readiness_mentor": 0.08,
    "course_analyzer": 0.10,
    "examiner": 0.10,
    # A hard cap on this role's spend per session: a call whose worst case would pass it is not made.
    # Room for two large calls (about 0.024 each at worst) and one mid call. Measured: up to 0.021.
    "prescription": 0.06,
    # The same kind of cap: two large calls (about 0.028 each at worst) and one mid call. Measured, with a retry: up to 0.037.
    "diagnosis_summary": 0.08,
}


# Claude 5.x models reject `temperature` ("deprecated for this model"); sending it fails every call.
# Matched as substrings of the Bedrock model id. Other models keep temperature 0.
NO_TEMPERATURE = ("claude-haiku-5", "claude-sonnet-5", "claude-opus-5", "claude-fable", "claude-mythos")


def inference_config(model: str, max_tokens: int) -> dict:
    """Bedrock inferenceConfig: temperature 0 unless the model does not accept it."""
    config = {"maxTokens": max_tokens}
    if not any(name in model for name in NO_TEMPERATURE):
        config["temperature"] = 0
    return config


def tier_for(role: str) -> str:
    try:
        return ROLE_TIER[role]
    except KeyError:
        raise KeyError(f"No tier configured for role {role!r}; add it to ROLE_TIER in model_config.py") from None


def chain(tier: str, role: str | None = None) -> list[tuple[str, str]]:
    """(tier, provider) pairs to try, in order: the tier itself, then its fallbacks (the role's own, if it has any)."""
    fallback, result = ROLE_FALLBACK.get(role, FALLBACK_TIER), []
    while tier is not None:
        result.append((tier, TIER_PROVIDER[tier]))
        tier = fallback.get(tier)
    return result


def downgrade(tier: str, role: str) -> str:
    """The tier to start from once the session is over budget. Roles with their own chain keep their tier."""
    return tier if role in ROLE_FALLBACK else FALLBACK_TIER.get(tier, tier)


def attempts(role: str) -> int:
    return ROLE_ATTEMPTS.get(role, DEFAULT_ATTEMPTS)


def mode_for(role: str, max_tokens: int) -> dict:
    """The per-call settings Router.call expects, with tier and budget taken from this file."""
    return {
        "models": {role: tier_for(role)},
        "max_tokens": {role: max_tokens},
        "budget_eur_per_session": BUDGET_EUR.get(role, DEFAULT_BUDGET_EUR),
    }
