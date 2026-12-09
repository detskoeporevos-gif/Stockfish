#!/usr/bin/env bash
# Run the browser suites; turn failures into readable GitHub check annotations
# as well as normal logs. BASE_URL, PLAYWRIGHT_CORE and CHROMIUM_PATH are set
# by the caller. The browser and its dependencies are not shipped to users.
set -euo pipefail
cd "$(dirname "$0")/.."
for test in tests/wasm_browser_test.cjs tests/wasm_auto_race_test.cjs tests/wasm_neo_browser_test.cjs \
  tests/wasm_neo_sound_test.cjs tests/wasm_android_browser_test.cjs; do
  log=$(mktemp)
  if node "$test" >"$log" 2>&1; then
    cat "$log"
  else
    code=$?
    cat "$log"
    if [ "${GITHUB_ACTIONS:-}" = "true" ]; then
      python3 - "$test" "$log" <<'PY'
import pathlib, sys
text = pathlib.Path(sys.argv[2]).read_text(errors='replace')[-5000:]
text = text.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
print(f'::error title={sys.argv[1]} failed::{text}')
PY
    fi
    rm -f "$log"
    exit "$code"
  fi
  rm -f "$log"
done
