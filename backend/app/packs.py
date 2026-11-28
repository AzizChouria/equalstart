"""
Content-pack + mode loader.

Loads packs/*.json and modes/*.json once, validates them against schemas.py plus
cross-reference checks, and offers the lookups the rest of the backend needs:
public (answer-stripped) views, challenge/misconception lookups, the compact pack
for LLM prompts, and the backtrack path (computed in code, never by the LLM).

Answers live only in `Pack` / `PackChallenge` / `OriginalProblem`. Anything that
goes to the frontend must pass through `public_pack()` or `to_challenge()`.
"""
from __future__ import annotations

import json
import os
from collections import deque
from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel

from .schemas import (
    Challenge,
    DemoAttempt,
    Misconception,
    Mode,
    OriginalProblem,
    Pack,
    PackChallenge,
    PackNode,
    PublicNode,
    PublicPack,
    Term,
)

_REPO_ROOT = Path(__file__).resolve().parents[2]
PACKS_DIR = Path(os.environ.get("PACKS_DIR", _REPO_ROOT / "packs"))
MODES_DIR = Path(os.environ.get("MODES_DIR", _REPO_ROOT / "modes"))

Tier = Literal["large", "mid", "small"]


class PackError(ValueError):
    """Pack or mode file is missing, malformed, or internally inconsistent."""


class NotFound(KeyError):
    """Unknown pack / mode / node / challenge id (maps to 404 `not_found`)."""


# ---------------------------------------------------------------------------
# Mode config (internal; GET /api/modes exposes only `mode_summary()`)
# ---------------------------------------------------------------------------
class Branding(BaseModel):
    primary: str
    logo_text: str


class ModeConfig(BaseModel):
    mode: Mode
    pack_id: str
    title: Term
    branding: Branding
    org_view: Literal["lecturer", "volunteer"]
    default_learner_lang: str = "en"
    models: dict[str, Tier]           # role -> tier
    max_tokens: dict[str, int]        # role -> max output tokens
    budget_eur_per_session: float
    on_budget_exceeded: Literal["downgrade"] = "downgrade"
    challenges_to_pass: int = 2
    max_rounds_before_escalation: int = 2


ROLES = ("reader", "diagnostician", "max", "examiner", "guard", "brief")


# ---------------------------------------------------------------------------
# Loading + validation
# ---------------------------------------------------------------------------
def _read_json(path: Path) -> dict:
    """Read one JSON file, wrapping errors with the file name."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as e:
        raise NotFound(str(path)) from e
    except json.JSONDecodeError as e:
        raise PackError(f"{path.name}: invalid JSON: {e}") from e


def validate_pack(pack: Pack) -> None:
    """Cross-reference checks Pydantic can't do. Raises PackError listing every problem."""
    errs: list[str] = []
    node_ids = [n.id for n in pack.nodes]
    ids = set(node_ids)
    if len(ids) != len(node_ids):
        errs.append("duplicate node ids")
    if pack.target_node not in ids:
        errs.append(f"target_node {pack.target_node!r} is not a node")

    ch_ids = [c.id for n in pack.nodes for c in n.challenges] + [o.id for o in pack.original_problems]
    dup = {c for c in ch_ids if ch_ids.count(c) > 1}
    if dup:
        errs.append(f"duplicate challenge/problem ids: {sorted(dup)}")
    mc_ids = [m.id for n in pack.nodes for m in n.misconceptions]
    dup = {m for m in mc_ids if mc_ids.count(m) > 1}
    if dup:
        errs.append(f"duplicate misconception ids: {sorted(dup)}")

    for n in pack.nodes:
        if not n.challenges:
            errs.append(f"node {n.id}: no challenges")
        if not n.misconceptions:
            errs.append(f"node {n.id}: no misconceptions")
        for c in n.challenges:
            if c.answer_format == "choice" and (not c.choices or c.answer not in c.choices):
                errs.append(f"challenge {c.id}: choice answer not in choices")

    for e in pack.edges:
        for end in (e.source, e.target):
            if end not in ids:
                errs.append(f"edge {e.source}->{e.target}: unknown node {end!r}")
    if not errs and _has_cycle(pack):
        errs.append("prerequisite graph has a cycle")

    if not pack.original_problems:
        errs.append("no original_problems")
    for o in pack.original_problems:
        if o.target_node not in ids:
            errs.append(f"original {o.id}: unknown target_node {o.target_node!r}")

    orig_ids = {o.id for o in pack.original_problems}
    for d in pack.demo_attempts:
        if d.problem_id not in orig_ids:
            errs.append(f"demo {d.id}: unknown problem_id {d.problem_id!r}")
        node = next((n for n in pack.nodes if n.id == d.expected_root_node), None)
        if node is None:
            errs.append(f"demo {d.id}: unknown expected_root_node {d.expected_root_node!r}")
        elif d.expected_misconception not in {m.id for m in node.misconceptions}:
            errs.append(f"demo {d.id}: misconception {d.expected_misconception!r} not on node {node.id}")

    if errs:
        raise PackError(f"pack {pack.id}: " + "; ".join(errs))


def _has_cycle(pack: Pack) -> bool:
    """Kahn's algorithm: True if the edge set is not a DAG."""
    indeg = {n.id: 0 for n in pack.nodes}
    out: dict[str, list[str]] = {n.id: [] for n in pack.nodes}
    for e in pack.edges:
        out[e.source].append(e.target)
        indeg[e.target] += 1
    q = deque(k for k, v in indeg.items() if v == 0)
    seen = 0
    while q:
        k = q.popleft()
        seen += 1
        for t in out[k]:
            indeg[t] -= 1
            if indeg[t] == 0:
                q.append(t)
    return seen != len(indeg)


@lru_cache(maxsize=None)
def get_pack(pack_id: str) -> Pack:
    """Load + validate packs/<pack_id>.json (cached). Raises NotFound / PackError."""
    if "/" in pack_id or "\\" in pack_id or pack_id.startswith("."):
        raise NotFound(pack_id)
    path = PACKS_DIR / f"{pack_id}.json"
    pack = Pack.model_validate(_read_json(path))
    if pack.id != pack_id:
        raise PackError(f"{path.name}: id {pack.id!r} does not match file name")
    validate_pack(pack)
    return pack


@lru_cache(maxsize=None)
def get_mode(mode: str) -> ModeConfig:
    """Load modes/<mode>.json (cached); checks its pack loads and every role has a tier."""
    if mode not in ("tum", "charity"):
        raise NotFound(mode)
    cfg = ModeConfig.model_validate(_read_json(MODES_DIR / f"{mode}.json"))
    missing = [r for r in ROLES if r not in cfg.models or r not in cfg.max_tokens]
    if missing:
        raise PackError(f"mode {mode}: models/max_tokens missing roles {missing}")
    get_pack(cfg.pack_id)
    return cfg


def list_modes() -> list[ModeConfig]:
    """All modes found in modes/*.json, sorted by name."""
    return [get_mode(p.stem) for p in sorted(MODES_DIR.glob("*.json"))]


def mode_summary(cfg: ModeConfig) -> dict:
    """Entry for GET /api/modes: {mode, pack_id, title, branding}."""
    return {"mode": cfg.mode, "pack_id": cfg.pack_id,
            "title": cfg.title.model_dump(), "branding": cfg.branding.model_dump()}


def load_all() -> None:
    """Eagerly load and validate every mode and pack; call at app startup to fail fast."""
    for cfg in list_modes():
        get_pack(cfg.pack_id)
    for p in sorted(PACKS_DIR.glob("*.json")):
        get_pack(p.stem)


def reload() -> None:
    """Drop caches (for tests / editing packs while the server runs)."""
    get_pack.cache_clear()
    get_mode.cache_clear()
    compact_pack_json.cache_clear()


# ---------------------------------------------------------------------------
# Lookups
# ---------------------------------------------------------------------------
def get_node(pack: Pack, node_id: str) -> PackNode:
    for n in pack.nodes:
        if n.id == node_id:
            return n
    raise NotFound(f"node {node_id!r} in pack {pack.id}")


def get_challenge(pack: Pack, challenge_id: str) -> tuple[PackNode, PackChallenge]:
    """Micro-challenge by id, with the node it belongs to."""
    for n in pack.nodes:
        for c in n.challenges:
            if c.id == challenge_id:
                return n, c
    raise NotFound(f"challenge {challenge_id!r} in pack {pack.id}")


def get_misconception(pack: Pack, node_id: str, misconception_id: str) -> Misconception:
    """Misconception by id; must belong to node_id (CONTRACT rule 2)."""
    for m in get_node(pack, node_id).misconceptions:
        if m.id == misconception_id:
            return m
    raise NotFound(f"misconception {misconception_id!r} on node {node_id!r}")


def is_valid_diagnosis(pack: Pack, node_id: str, misconception_id: str) -> bool:
    """True if (node_id, misconception_id) is a real pair in the pack."""
    try:
        get_misconception(pack, node_id, misconception_id)
        return True
    except NotFound:
        return False


def get_original_problem(pack: Pack, problem_id: Optional[str] = None) -> OriginalProblem:
    """Original problem by id; default = the pack's first one."""
    if problem_id is None:
        return pack.original_problems[0]
    for o in pack.original_problems:
        if o.id == problem_id:
            return o
    raise NotFound(f"original problem {problem_id!r} in pack {pack.id}")


def get_demo_attempt(pack: Pack, demo_id: str) -> DemoAttempt:
    for d in pack.demo_attempts:
        if d.id == demo_id:
            return d
    raise NotFound(f"demo attempt {demo_id!r} in pack {pack.id}")


def find_demo_attempt(pack: Pack, steps: list[str]) -> Optional[DemoAttempt]:
    """Demo attempt whose steps match `steps` (whitespace-insensitive) — lets MOCK_LLM handle typed demo sheets."""
    norm = lambda xs: [" ".join(s.split()) for s in xs if s.strip()]  # noqa: E731
    target = norm(steps)
    return next((d for d in pack.demo_attempts if norm(d.steps) == target), None)


# ---------------------------------------------------------------------------
# Public views (answers stripped) — the ONLY way pack content reaches the frontend
# ---------------------------------------------------------------------------
def public_pack(pack: Pack) -> PublicPack:
    """GET /api/packs/{id}: nodes (id, label, terms) + edges. No challenges, answers or misconceptions."""
    return PublicPack(
        id=pack.id, title=pack.title, target_node=pack.target_node,
        nodes=[PublicNode(id=n.id, label=n.label, terms=n.terms) for n in pack.nodes],
        edges=pack.edges,
    )


def to_challenge(node_id: str, c: PackChallenge) -> Challenge:
    """PackChallenge -> answer-free Challenge."""
    return Challenge(challenge_id=c.id, node_id=node_id, prompt_md=c.prompt_md,
                     answer_format=c.answer_format, choices=c.choices, hint_md=c.hint_md)


def original_to_challenge(o: OriginalProblem) -> Challenge:
    """OriginalProblem -> answer-free Challenge (SessionResponse.original_problem)."""
    return Challenge(challenge_id=o.id, node_id=o.target_node, prompt_md=o.prompt_md,
                     answer_format=o.answer_format)


# ---------------------------------------------------------------------------
# Graph helpers
# ---------------------------------------------------------------------------
def prerequisites(pack: Pack, node_id: str) -> list[str]:
    """Direct prerequisites of node_id (sources of edges into it), in pack order."""
    return [e.source for e in pack.edges if e.target == node_id]


def backtrack_path(pack: Pack, root_node_id: str, target: Optional[str] = None) -> list[str]:
    """Shortest path target -> ... -> root over reversed edges (animation order).

    BFS visits prerequisites in pack edge order, so ties break deterministically.
    If root is not a prerequisite of target, returns [target, root] so the UI still has both ends.
    """
    target = target or pack.target_node
    get_node(pack, root_node_id)
    get_node(pack, target)
    prev: dict[str, Optional[str]] = {target: None}
    q = deque([target])
    while q:
        cur = q.popleft()
        if cur == root_node_id:
            path = []
            node: Optional[str] = cur
            while node is not None:
                path.append(node)
                node = prev[node]
            return path[::-1]
        for p in prerequisites(pack, cur):
            if p not in prev:
                prev[p] = cur
                q.append(p)
    return [target, root_node_id]


# ---------------------------------------------------------------------------
# LLM prompt material
# ---------------------------------------------------------------------------
def compact_pack(pack: Pack) -> dict:
    """Pack as the Diagnostician sees it: ids, labels, terms, misconception ids+text+signatures, edges.
    No challenges, no answers."""
    return {
        "id": pack.id,
        "target_node": pack.target_node,
        "nodes": [{
            "id": n.id,
            "label": n.label.en,
            "terms": [t.de for t in n.terms],
            "misconceptions": [{"id": m.id, "text": m.text, "signature": m.signature} for m in n.misconceptions],
        } for n in pack.nodes],
        "edges": [[e.source, e.target] for e in pack.edges],
    }


@lru_cache(maxsize=None)
def compact_pack_json(pack_id: str) -> str:
    """Byte-identical compact pack string per pack (keeps the prompt prefix cache-friendly)."""
    return json.dumps(compact_pack(get_pack(pack_id)), ensure_ascii=False, separators=(",", ":"))


def diagnosis_enums(pack: Pack) -> tuple[list[str], list[str]]:
    """(node ids, misconception ids) to use as JSON-schema enums in the Diagnostician tool spec."""
    return [n.id for n in pack.nodes], [m.id for n in pack.nodes for m in n.misconceptions]
