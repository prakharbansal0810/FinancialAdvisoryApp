"""Headless tests for the Streamlit lab and the Excel screener export (no browser).
Run: .venv/bin/python verify/check_lab.py"""
import io
import sys
from pathlib import Path

import openpyxl
from streamlit.testing.v1 import AppTest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "lab")); sys.path.insert(0, str(ROOT / "ml"))
from screener_xlsx import COLS, to_bytes       # noqa: E402

at = AppTest.from_file(str(ROOT / "lab" / "app.py"), default_timeout=180).run()
assert not at.exception, at.exception
assert len(at.tabs) == 3
before = at.metric[0].value
at.slider[0].set_value(40).run()               # tighten the volatility filter: app must rerun cleanly
assert not at.exception, at.exception
at.slider[3].set_value(12.0).run()             # change the projection's expected return
assert not at.exception and at.metric[0].value != before, (before, at.metric[0].value)
print(f"app renders; goal probability reacts to inputs ({before} -> {at.metric[0].value})")

# Excel export round-trip
import pandas as pd
from common import load_stocks
rows, meta = load_stocks()
df = pd.DataFrame(rows)
df["sector"] = df["sc"].map(lambda i: meta["sectors"][i] if i is not None and i >= 0 else None)
df["country"], df["mc_b"], df["fvol"] = df["c"], df["mc"] / 1000.0, 25.0
data = to_bytes(df.head(300))
wb = openpyxl.load_workbook(io.BytesIO(data)); ws = wb["Screener"]
assert [c.value for c in ws[1]] == [c[1] for c in COLS], "header mismatch"
assert ws.max_row == 301 and ws.auto_filter.ref and ws.freeze_panes == "C2"
assert ws["A2"].value == rows[0]["s"] and ws["B2"].value == rows[0]["n"]
assert all(not isinstance(c.value, str) or c.value != "nan" for r in ws.iter_rows(min_row=2) for c in r)
print(f"xlsx round-trip OK: {ws.max_row - 1} rows, {ws.max_column} columns, filter {ws.auto_filter.ref}, data bars on {len(ws.conditional_formatting)} columns")
print("LAB OK")
