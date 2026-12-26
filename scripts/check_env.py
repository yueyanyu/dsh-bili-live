#!/usr/bin/env python3
"""Quick local environment check for the bili-live plugin.

Run with the same Python interpreter you configure as `sttPython` or
`BILI_LIVE_PYTHON`:
    python scripts/check_env.py
"""
from __future__ import annotations

import importlib.util
import os
import shutil
from pathlib import Path


def data_dir() -> Path:
    override = os.environ.get("BILI_LIVE_DATA_DIR", "").strip()
    if override:
        return Path(override).expanduser()
    dsh_home = os.environ.get("DSH_HOME", "").strip()
    base = Path(dsh_home).expanduser() if dsh_home else Path.home() / ".dsh"
    return base / "bili-live-data"


def has(module: str) -> bool:
    return importlib.util.find_spec(module) is not None


def main() -> int:
    ok = True
    print(f"python: {os.sys.executable}")
    for module in ("faster_whisper", "numpy", "soundfile"):
        present = has(module)
        print(f"{'OK  ' if present else 'MISS'} {module}")
        ok = ok and present
    ffmpeg = shutil.which("ffmpeg")
    print(f"{'OK  ' if ffmpeg else 'MISS'} ffmpeg" + (f" -> {ffmpeg}" if ffmpeg else ""))
    ok = ok and bool(ffmpeg)

    root = data_dir() / "bili-live"
    models = sorted(p.name for p in root.glob("faster-whisper-*") if (p / "model.bin").is_file())
    print(f"model dir: {root}")
    print("faster-whisper models: " + (", ".join(models) if models else "(none)"))
    for optional, label in (
        ("ai_edge_litert", "YAMNet classifier"),
        ("funasr", "CAM++ speaker separation"),
        ("torch", "BGE embeddings"),
        ("transformers", "BGE embeddings"),
    ):
        if has(optional):
            print(f"optional: {label} available")
    if not models:
        ok = False
        print("No ASR model found. Run: python scripts/download_models.py small")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
