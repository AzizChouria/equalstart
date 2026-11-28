"""Explicit live check: python -m app.preflight. No student data is sent."""
import json
from time import perf_counter

from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv

from .llm import bedrock_client, bedrock_session, converse, model_for_tier
from .content import ROOT


def main() -> int:
    load_dotenv(ROOT / ".env", override=False)
    results = []
    try:
        session = bedrock_session()
        # Verify identity without printing account identifiers or credentials.
        session.client("sts").get_caller_identity()
        client = bedrock_client(session)
        for tier in ("small", "mid", "large"):
            model = model_for_tier(tier)
            start = perf_counter()
            result = converse(client, model, [{"role": "user", "content": [
                {"text": "Reply with the word READY only."}]}])
            text = "".join(block.get("text", "") for block in result["output"]["message"]["content"])
            results.append({"tier": tier, "model": model, "ok": text.strip() == "READY",
                            "ms": round((perf_counter() - start) * 1000),
                            "usage": result.get("usage", {})})
    except (BotoCoreError, ClientError, ValueError) as exc:
        # Raw provider errors can include account identifiers; emit only the error code.
        code = exc.response["Error"]["Code"] if isinstance(exc, ClientError) else type(exc).__name__
        print(json.dumps({"results": results, "error": code}))
        return 1
    print(json.dumps({"results": results}))
    return 0 if all(item["ok"] for item in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
