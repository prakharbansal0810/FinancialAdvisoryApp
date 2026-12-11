"""Shared helpers: read the app's generated data files and rebuild weekly price series from the 8-bit sparklines."""
from __future__ import annotations

import base64
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "app" / "data"


def _read_js(name: str) -> dict:
    raw = (DATA / name).read_text()
    return json.loads(raw[raw.index("=") + 1 :].strip().rstrip(";"))


def load_stocks() -> tuple[list[dict], dict]:
    d = _read_js("stocks.js")
    cols = d["cols"]
    return [dict(zip(cols, r)) for r in d["rows"]], d


def load_market() -> dict:
    return _read_js("market.js")


def weekly_prices(rec: dict) -> np.ndarray | None:
    """Undo the pipeline's quantisation: byte b in [0,255] -> sl + b/255*(sh-sl)."""
    sp, lo, hi = rec.get("sp"), rec.get("sl"), rec.get("sh")
    if not sp or lo is None or hi is None or hi <= lo:
        return None
    b = np.frombuffer(base64.urlsafe_b64decode(sp + "=" * (-len(sp) % 4)), dtype=np.uint8).astype(float)
    p = lo + b / 255.0 * (hi - lo)
    return p if len(p) >= 40 and np.all(p > 0) else None


def log_returns(p: np.ndarray) -> np.ndarray:
    return np.diff(np.log(p))
