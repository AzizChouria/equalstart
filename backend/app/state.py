"""Phase guard shared by future session actions."""
from fastapi import HTTPException

from .schemas import Phase


def require_phase(actual: Phase, expected: Phase):
    if actual != expected:
        raise HTTPException(409, {"error": "invalid_phase", "message": f"Expected phase {expected}."})
