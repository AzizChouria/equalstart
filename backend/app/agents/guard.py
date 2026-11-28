"""Conservative code-only guard; not a guarantee against paraphrased leaks."""
import json
import re


def guard(text: str, answer):
    normalized = re.sub(r"\s+", "", text.lower())
    if isinstance(answer, list):
        tokens = [str(x) for x in answer]
        leaked = all(re.search(r"(?<![\w.])" + re.escape(token) + r"(?![\w.])", text)
                     for token in tokens) if all(not isinstance(x, list) for x in answer) else (
                         re.sub(r"\s+", "", json.dumps(answer)) in normalized)
    else:
        leaked = bool(re.search(r"(?<![\w.])" + re.escape(str(answer)) + r"(?![\w.])", text))
    return ("Let's focus on the prerequisite and explain your reasoning without revealing the final answer.", 1) if leaked else (text, 0)
