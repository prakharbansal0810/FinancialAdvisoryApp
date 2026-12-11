"""Recalculate every formula of an exported Meridian workbook with an independent engine and compare it with the cached values.
Usage: .venv/bin/python verify/check_xlsx.py path/to/meridian-plan.xlsx   (Plan page -> Excel)"""
import sys, warnings
warnings.filterwarnings("ignore")
import formulas, openpyxl

path = sys.argv[1]
sol = formulas.ExcelModel().loads(path).finish().calculate()
f, v = openpyxl.load_workbook(path), openpyxl.load_workbook(path, data_only=True)
name = path.split("/")[-1]
n = bad = 0
for ws in f.worksheets:
    for row in ws.iter_rows():
        for c in row:
            if isinstance(c.value, str) and c.value.startswith("="):
                n += 1
                got = float(sol[f"'[{name}]{ws.title.upper()}'!{c.coordinate}"].value[0, 0]); cached = v[ws.title][c.coordinate].value
                if cached is None or abs(got - float(cached)) > 1e-6 * max(1, abs(float(cached))):
                    bad += 1; print("MISMATCH", ws.title, c.coordinate, c.value, got, cached)
print(f"{'OK' if not bad else 'FAILED'}: {n} formulas recalculated, {bad} mismatches")
sys.exit(1 if bad else 0)
