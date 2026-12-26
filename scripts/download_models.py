#!/usr/bin/env python3
"""Download a faster-whisper model into the directory layout the plugin scans.

Usage:
    python scripts/download_models.py small
    python scripts/download_models.py medium
    python scripts/download_models.py large-v3

Requires: pip install huggingface_hub
The target defaults to:
    %DSH_HOME%/bili-live-data/bili-live/faster-whisper-<name>
or ~/.dsh/bili-live-data/bili-live/faster-whisper-<name>.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

REPOS = {
    "small": "Systran/faster-whisper-small",
    "medium": "Systran/faster-whisper-medium",
    "large-v3": "Systran/faster-whisper-large-v3",
}


def data_dir() -> Path:
    override = os.environ.get("BILI_LIVE_DATA_DIR", "").strip()
    if override:
        return Path(override).expanduser()
    dsh_home = os.environ.get("DSH_HOME", "").strip()
    base = Path(dsh_home).expanduser() if dsh_home else Path.home() / ".dsh"
    return base / "bili-live-data"


def main() -> int:
    name = (sys.argv[1] if len(sys.argv) > 1 else "small").strip()
    if name not in REPOS:
        print(f"Unknown model '{name}'. Choose one of: {', '.join(REPOS)}", file=sys.stderr)
        return 2
    target = data_dir() / "bili-live" / f"faster-whisper-{name}"
    if (target / "model.bin").is_file():
        print(f"Already present: {target}")
        return 0
    try:
        from huggingface_hub import snapshot_download
    except ImportError:
        print("Install huggingface_hub first: pip install huggingface_hub", file=sys.stderr)
        return 1
    target.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {REPOS[name]} -> {target}")
    snapshot_download(repo_id=REPOS[name], local_dir=str(target))
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
