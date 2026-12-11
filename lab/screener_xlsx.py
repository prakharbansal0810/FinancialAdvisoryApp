"""Write the screened stock universe to a formatted Excel workbook with openpyxl (filters, frozen header, data bars)."""
from __future__ import annotations

import io
import sys
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ml"))

COLS = [  # (dataframe column, header, width, number format)
    ("s", "Ticker", 12, None), ("n", "Name", 34, None), ("country", "Country", 9, None), ("sector", "Sector", 22, None),
    ("mc_b", "Mkt cap ($B)", 13, "#,##0.0"), ("pe", "P/E", 8, "0.0"), ("dy", "Div yield %", 11, "0.0"), ("roe", "ROE %", 9, "0"),
    ("rg", "Rev growth %", 12, "0"), ("de", "Debt/equity", 11, "0.00"), ("r12", "1Y return %", 11, "0.0"), ("vol", "Vol %", 8, "0"),
    ("fvol", "Vol outlook %", 13, "0"), ("fQ", "Quality", 9, "0"), ("fV", "Value", 9, "0"), ("fG", "Growth", 9, "0"), ("fM", "Momentum", 10, "0"),
    ("fL", "Stability", 10, "0"), ("fY", "Income", 9, "0"),
]


def build(df: pd.DataFrame, target) -> None:
    """df needs the columns in COLS; target is a path or a file-like object."""
    wb = Workbook(); ws = wb.active; ws.title = "Screener"
    head_fill, head_font = PatternFill("solid", fgColor="4F46E5"), Font(bold=True, color="FFFFFF")
    for j, (_, title, width, _) in enumerate(COLS, 1):
        c = ws.cell(row=1, column=j, value=title); c.fill, c.font = head_fill, head_font
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(j)].width = width
    for i, row in enumerate(df[[c[0] for c in COLS]].itertuples(index=False), 2):
        for j, ((_, _, _, fmt), v) in enumerate(zip(COLS, row), 1):
            if isinstance(v, float) and v != v:
                v = None
            c = ws.cell(row=i, column=j, value=v)
            if fmt and v is not None:
                c.number_format = fmt
    last = len(df) + 1
    ws.freeze_panes = "C2"; ws.auto_filter.ref = f"A1:{get_column_letter(len(COLS))}{last}"; ws.row_dimensions[1].height = 30
    for j, (key, *_rest) in enumerate(COLS, 1):
        if key in ("fQ", "fV", "fG", "fM", "fL", "fY") and last > 1:
            col = get_column_letter(j)
            ws.conditional_formatting.add(f"{col}2:{col}{last}", DataBarRule(start_type="num", start_value=0, end_type="num", end_value=100, color="7C73F0"))
    ws2 = wb.create_sheet("About")
    for r, line in enumerate(["Meridian stock screener export", "Educational data, not advice. Scores are 0-100 relative to the screened universe.",
                              "Vol outlook = 3-month volatility forecast from ml/forecast.py (display only)."], 1):
        ws2.cell(row=r, column=1, value=line)
    ws2["A1"].font = Font(bold=True, size=14); ws2.column_dimensions["A"].width = 90
    wb.save(target)


def to_bytes(df: pd.DataFrame) -> bytes:
    buf = io.BytesIO(); build(df, buf); return buf.getvalue()
