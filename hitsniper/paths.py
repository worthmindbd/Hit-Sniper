"""Where Hit-Sniper keeps its data (database, uploads, screenshots)."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("HITSNIPER_DATA", ROOT / "data")).resolve()
WEB_DIST = Path(__file__).resolve().parent / "web" / "dist"


def data_dir() -> Path:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    return DATA_DIR


def db_path() -> Path:
    return data_dir() / "hitsniper.db"


def uploads_dir() -> Path:
    d = data_dir() / "uploads"
    d.mkdir(exist_ok=True)
    return d


def campaign_dir(campaign_id: int) -> Path:
    d = data_dir() / "campaigns" / str(campaign_id)
    d.mkdir(parents=True, exist_ok=True)
    return d


def screenshots_dir(campaign_id: int) -> Path:
    d = campaign_dir(campaign_id) / "screenshots"
    d.mkdir(exist_ok=True)
    return d
