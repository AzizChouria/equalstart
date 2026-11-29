"""Smoke test for AWS Bedrock access: who am I, which models are visible, does Converse work.

Usage: python backend/scripts/bedrock_check.py [model_id ...]
With no args it tests BEDROCK_MODEL_LARGE/MID/SMALL from .env. Never prints credentials.
"""
import os
import sys
from pathlib import Path

import boto3


def load_env(path: Path) -> None:
    """Load KEY=VALUE lines from .env into os.environ (inline '# comments' stripped)."""
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        v = v.split(" #")[0].strip()
        if v:
            os.environ.setdefault(k.strip(), v)


load_env(Path(__file__).resolve().parents[2] / ".env")
region = os.environ.get("AWS_REGION", "eu-central-1")
if os.environ.get("AWS_ACCESS_KEY_ID"):
    os.environ.pop("AWS_PROFILE", None)  # explicit keys win over a stale profile name

try:
    ident = boto3.client("sts", region_name=region).get_caller_identity()
    print(f"[ok] credentials valid, account {ident['Account']}, region {region}")
except Exception as e:
    sys.exit(f"[fail] STS: {type(e).__name__}: {e}")

try:
    models = boto3.client("bedrock", region_name=region).list_foundation_models()["modelSummaries"]
    print(f"[ok] {len(models)} foundation models visible in {region}:")
    for m in sorted(models, key=lambda m: m["modelId"]):
        print("   ", m["modelId"])
except Exception as e:
    print(f"[warn] list_foundation_models denied/failed ({type(e).__name__}); pass model ids as args instead")

ids = sys.argv[1:] or [os.environ.get(f"BEDROCK_MODEL_{t}") for t in ("LARGE", "MID", "SMALL")]
rt = boto3.client("bedrock-runtime", region_name=region)
for mid in filter(None, ids):
    try:
        r = rt.converse(modelId=mid, messages=[{"role": "user", "content": [{"text": "Reply with the single word: pong"}]}],
                        inferenceConfig={"maxTokens": 20})
        u = r["usage"]
        print(f"[ok] {mid}: {r['output']['message']['content'][0]['text'].strip()!r} ({u['inputTokens']} in / {u['outputTokens']} out)")
    except Exception as e:
        print(f"[fail] {mid}: {type(e).__name__}: {str(e)[:200]}")
