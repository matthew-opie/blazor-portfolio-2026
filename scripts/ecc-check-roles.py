"""Validate project-local Codex registrations with the standard TOML parser."""
import json
from pathlib import Path
import tomllib

root = Path(__file__).resolve().parents[1]
roles = json.loads((root / "docs/ecc/install-manifest.json").read_bytes())["roles"]
config = root / ".codex/config.toml"
with config.open("rb") as stream:
    agents = tomllib.load(stream)["agents"]

for role in roles:
    registration = agents[role.replace("-", "_")]
    path = f"agents/{role}.toml"
    if registration["config_file"] != path or not registration["description"].strip():
        raise ValueError(f"Invalid Codex registration for {role}")
    with (config.parent / path).open("rb") as stream:
        if not tomllib.load(stream)["developer_instructions"].strip():
            raise ValueError(f"Empty instructions for {role}")
