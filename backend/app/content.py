"""Load the legacy content used by the original session endpoints."""
from pathlib import Path

from .packs import ModeConfig, get_pack, list_modes, validate_pack
from .schemas import Pack

ROOT = Path(__file__).resolve().parents[2]


def load_content(root: Path = ROOT):
    if root == ROOT:
        configs = list_modes()
        packs = {config.pack_id: get_pack(config.pack_id) for config in configs}
    else:
        packs = {}
        for path in sorted((root / "packs").glob("*.json")):
            pack = Pack.model_validate_json(path.read_text(encoding="utf-8"))
            validate_pack(pack)
            if pack.id in packs:
                raise ValueError("Duplicate pack ID")
            packs[pack.id] = pack
        configs = [ModeConfig.model_validate_json(path.read_text(encoding="utf-8"))
                   for path in sorted((root / "modes").glob("*.json"))]
    modes = {config.mode: config.model_dump() for config in configs}
    if len(configs) != 2 or set(modes) != {"tum", "charity"}:
        raise ValueError("Both supported modes are required exactly once")
    if any(config.pack_id not in packs for config in configs):
        raise ValueError("Invalid mode reference")
    return packs, modes
