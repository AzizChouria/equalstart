"""Keep the tests independent of the developer's real .env (models, prices, keys)."""
import os

import pytest

MODEL_ENV = ("PRICE_", "OPENROUTER_PRICE_", "BEDROCK_MODEL_", "OPENROUTER_MODEL", "OPENROUTER_API_KEY", "AWS_PROFILE")


@pytest.fixture(autouse=True)
def isolated_model_env(monkeypatch):
    # app.main loads the root .env at import time and again in create_app(); neither may leak real settings in.
    monkeypatch.setattr("app.main.load_dotenv", lambda *args, **kwargs: False)
    for name in list(os.environ):
        if name.startswith(MODEL_ENV):
            monkeypatch.delenv(name)
