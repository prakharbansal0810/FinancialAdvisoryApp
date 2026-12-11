#!/usr/bin/env bash
# Run every offline check. From the project root:  bash verify/run_all.sh
set -e
cd "$(dirname "$0")/.."
PY=.venv/bin/python
echo "== C++ kernels vs JS golden values";  clang++ -O2 -std=c++17 verify/cpp/meridian_check.cpp -o verify/cpp/meridian_check && verify/cpp/meridian_check verify/golden.json | tail -1
echo "== NumPy port vs JS golden values";   $PY verify/check_py.py | tail -1
echo "== Streamlit lab + Excel export";     $PY verify/check_lab.py 2>/dev/null | tail -1
echo "== TensorFlow vs PyTorch parity";     $PY ml/parity_tf.py 2>/dev/null | tail -1
echo "== LaTeX note builds from results";   $PY docs/build_methodology.py
echo "Browser tests: serve the project root (python3 -m http.server 8766) and open tests/engine.test.html"
