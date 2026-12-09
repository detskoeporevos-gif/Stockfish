#!/bin/sh
# Run the tactical policy unit checks and UCI integration checks.
# Uses the baseline 64-bit build; no third-party test packages are required.
set -eu

cd "$(dirname "$0")/.."
make -C src -j2 build ARCH=x86-64

tmpdir=$(mktemp -d "${TMPDIR:-/tmp}/sf11-tactical-tests.XXXXXX")
trap 'rm -rf "$tmpdir"' EXIT HUP INT TERM

# The engine's main() is deliberately excluded so the test can initialize the
# same tables and exercise the policy, SEE, material cache and TT keys directly.
objects=""
for obj in src/*.o src/syzygy/tbprobe.o; do
    [ "$obj" = "src/main.o" ] || objects="$objects $obj"
done
${CXX:-${COMPILER:-g++}} -std=c++11 -O2 -DIS_64BIT -Isrc -pthread \
    tests/tactical_style_test.cc $objects -o "$tmpdir/tactical_style_test"
"$tmpdir/tactical_style_test"
${CXX:-${COMPILER:-g++}} -std=c++11 -O2 -DIS_64BIT -Isrc -pthread \
    tests/tuning_snapshot_test.cc $objects -o "$tmpdir/tuning_snapshot_test"
"$tmpdir/tuning_snapshot_test"
python3 tests/tactical_uci_test.py ./src/stockfish
python3 tests/engine_settings_test.py ./src/stockfish
python3 tests/custom_style_test.py ./src/stockfish
python3 tests/tuning_uci_test.py ./src/stockfish
python3 tools/export_uci_options.py ./src/stockfish docs/engine-options.ru.md --check
