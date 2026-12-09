#!/bin/sh
# Build the same engine as a browser/Node WebAssembly module with pthreads.
# Activate the official Emscripten SDK first; see docs/wasm.ru.md.
set -eu
cd "$(dirname "$0")/.."

EMXX=${EMXX:-em++}
OUT=${WASM_OUTPUT_DIR:-build/wasm}
if ! command -v "$EMXX" >/dev/null 2>&1; then
  echo "Emscripten C++ compiler not found: $EMXX (activate emsdk first)" >&2
  exit 1
fi
mkdir -p "$OUT"
set -- wasm/bridge.cpp
for source in src/*.cpp src/syzygy/*.cpp; do
  [ "$source" = src/main.cpp ] || set -- "$@" "$source"
done
# Optional Emscripten runtime diagnostics without changing the release build.
if [ "${WASM_ASSERTIONS:-0}" = 1 ]; then
  set -- "$@" -sASSERTIONS=1
fi

# A Threads change destroys then recreates search threads synchronously. Browser
# pthread cleanup is asynchronous, so reserve twice the public max (4) to make
# the usual resize safe even before retired workers return to the pool.
"$EMXX" -std=c++11 -O3 -DNDEBUG -pthread -Isrc "$@" \
  --no-entry \
  -sMODULARIZE=1 -sEXPORT_NAME=createStockfish \
  -sENVIRONMENT=web,worker,node -sPTHREAD_POOL_SIZE=8 -sPTHREAD_POOL_SIZE_STRICT=2 \
  -sINITIAL_MEMORY=134217728 -sMAXIMUM_MEMORY=536870912 -sALLOW_MEMORY_GROWTH=1 \
  -sSTACK_SIZE=8388608 -sDEFAULT_PTHREAD_STACK_SIZE=8388608 \
  -sFORCE_FILESYSTEM=1 -sEXIT_RUNTIME=0 \
  -sEXPORTED_FUNCTIONS='["_sf_initialize","_sf_command","_sf_shutdown"]' \
  -sEXPORTED_RUNTIME_METHODS='["ccall","FS"]' \
  --embed-file stockfish-classic.ini@/stockfish-classic.ini \
  --embed-file stockfish-agrofish.ini@/stockfish-agrofish.ini \
  -o "$OUT/stockfish-core.js"

cp wasm/engine-worker.js wasm/node-uci.cjs wasm/index.html wasm/style.css wasm/neo.css \
  wasm/android.css wasm/icon.svg \
  wasm/app.mjs wasm/analysis.mjs wasm/game-tree.mjs wasm/engine-client.mjs \
  wasm/neo-adapter.mjs wasm/neo-tree.mjs wasm/neo-ru.mjs wasm/neo-ui.mjs \
  wasm/neo-profile.mjs wasm/neo-radar.mjs wasm/neo-openings.mjs wasm/neo-sound.mjs wasm/README.ru.txt \
  wasm/neo-openings-ru.mjs wasm/neo-mistakes-ru.mjs wasm/android.mjs \
  wasm/liaccount.mjs wasm/li-games.mjs \
  tools/serve_wasm.py "$OUT/"
mkdir -p "$OUT/vendor" "$OUT/licenses"
cp wasm/vendor/chess.mjs wasm/vendor/chess.LICENSE wasm/vendor/README.md "$OUT/vendor/"
# Include the preferred editable Chessground source as well as its runtime.
cp -R wasm/vendor/chessground "$OUT/vendor/"
# The Neo runtime is checked in; editable sources are included in source/ by
# the packager. Do not copy npm's optional node_modules into the build.
mkdir -p "$OUT/vendor/lichessneo"
cp wasm/vendor/lichessneo/*.bundle.mjs wasm/vendor/lichessneo/LICENSE \
  wasm/vendor/lichessneo/three.LICENSE wasm/vendor/lichessneo/zod.LICENSE \
  wasm/vendor/lichessneo/README.md "$OUT/vendor/lichessneo/"
cp -R wasm/vendor/lichessneo/img "$OUT/vendor/lichessneo/"
# The opening theory, read by the browser as it needs it.
mkdir -p "$OUT/vendor/lichessneo/openings"
cp wasm/vendor/lichessneo/openings/*.json "$OUT/vendor/lichessneo/openings/"
cp wasm/vendor/lichessneo/openings/*.txt "$OUT/vendor/lichessneo/openings/"
cp wasm/licenses/* "$OUT/licenses/"
cp stockfish-classic.ini "$OUT/stockfish-classic.ini"
cp stockfish-agrofish.ini "$OUT/stockfish-agrofish.ini"
# The profiles of the earlier versions are gone; a build in an old directory
# must not keep them.
rm -f "$OUT/stockfish-setting.ini" "$OUT/stockfish-setting-full.ini"
cp Copying.txt "$OUT/licenses/stockfish-GPLv3.txt"
echo "WASM engine built in $OUT"
