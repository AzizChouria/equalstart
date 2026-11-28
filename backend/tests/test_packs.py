"""Tests for app.packs: every shipped pack/mode loads, answers never leak, graph helpers are right."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import packs  # noqa: E402
from app.schemas import Pack  # noqa: E402

PACK_IDS = [p.stem for p in sorted(packs.PACKS_DIR.glob("*.json"))]


def test_load_all():
    packs.load_all()
    assert {m.mode for m in packs.list_modes()} == {"tum", "charity"}


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_public_pack_has_no_answers(pack_id):
    pack = packs.get_pack(pack_id)
    blob = packs.public_pack(pack).model_dump_json()
    for key in ("answer", "challenges", "misconceptions", "signature", "demo_attempts", "original_problems"):
        assert f'"{key}"' not in blob


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_challenges_strip_answers(pack_id):
    pack = packs.get_pack(pack_id)
    for n in pack.nodes:
        for c in n.challenges:
            assert "answer" not in packs.to_challenge(n.id, c).model_dump()
    for o in pack.original_problems:
        assert "answer" not in packs.original_to_challenge(o).model_dump()


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_demo_attempts_have_valid_targets_and_paths(pack_id):
    pack = packs.get_pack(pack_id)
    for d in pack.demo_attempts:
        assert packs.is_valid_diagnosis(pack, d.expected_root_node, d.expected_misconception)
        target = packs.get_original_problem(pack, d.problem_id).target_node
        path = packs.backtrack_path(pack, d.expected_root_node, target)
        assert path[0] == target and path[-1] == d.expected_root_node
        assert packs.find_demo_attempt(pack, d.steps) == d


def test_backtrack_path_linalg():
    pack = packs.get_pack("linalg_tum")
    assert packs.backtrack_path(pack, "identity") == ["eigval", "char_poly", "identity"]
    assert packs.backtrack_path(pack, "det2") == ["eigval", "char_poly", "det2"]
    assert packs.backtrack_path(pack, "eigval") == ["eigval"]
    assert packs.backtrack_path(pack, "vec_ops") == ["eigval", "char_poly", "eigen_def", "vec_ops"]


def test_compact_pack_has_enums_but_no_answers():
    pack = packs.get_pack("linalg_tum")
    s = packs.compact_pack_json("linalg_tum")
    assert '"answer"' not in s and '"prompt_md"' not in s
    nodes, mcs = packs.diagnosis_enums(pack)
    assert "identity" in nodes and "identity_all_entries" in mcs
    assert packs.compact_pack_json("linalg_tum") is s  # cached, byte-identical


def test_lookups_and_not_found():
    pack = packs.get_pack("linalg_tum")
    node, c = packs.get_challenge(pack, "identity_1")
    assert node.id == "identity" and c.answer_format == "matrix"
    assert not packs.is_valid_diagnosis(pack, "det2", "identity_all_entries")  # wrong node
    with pytest.raises(packs.NotFound):
        packs.get_pack("../etc/passwd")
    with pytest.raises(packs.NotFound):
        packs.get_challenge(pack, "nope")
    with pytest.raises(packs.NotFound):
        packs.get_mode("nope")


def test_validate_pack_catches_broken_references():
    raw = json.loads((packs.PACKS_DIR / "linalg_tum.json").read_text())
    raw["edges"].append({"source": "ghost", "target": "eigval"})
    raw["demo_attempts"][0]["expected_misconception"] = "det_plus"
    with pytest.raises(packs.PackError, match="ghost.*det_plus|det_plus.*ghost|ghost"):
        packs.validate_pack(Pack.model_validate(raw))


def test_validate_pack_catches_cycle():
    raw = json.loads((packs.PACKS_DIR / "linalg_tum.json").read_text())
    raw["edges"].append({"source": "eigval", "target": "vec_ops"})
    with pytest.raises(packs.PackError, match="cycle"):
        packs.validate_pack(Pack.model_validate(raw))


def test_mode_summary_matches_mocks():
    mocks = json.loads((Path(__file__).resolve().parents[2] / "frontend/src/api/mocks/modes.json").read_text(encoding="utf-8"))
    got = [packs.mode_summary(m).model_dump(mode="json") for m in packs.list_modes()]
    assert sorted(got, key=lambda m: m["mode"]) == sorted(mocks, key=lambda m: m["mode"])
