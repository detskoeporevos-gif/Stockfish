#!/usr/bin/env python3
"""Package the browser build together with its complete project source."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
RUNTIME_FILES = [
    "index.html", "style.css", "neo.css", "android.css", "app.mjs", "analysis.mjs", "game-tree.mjs", "engine-client.mjs",
    "neo-adapter.mjs", "neo-tree.mjs", "neo-ru.mjs", "neo-ui.mjs",
    "neo-profile.mjs", "neo-radar.mjs", "neo-openings.mjs", "neo-sound.mjs",
    "neo-openings-ru.mjs", "neo-mistakes-ru.mjs", "android.mjs",
    "liaccount.mjs", "li-games.mjs",
    "engine-worker.js", "node-uci.cjs", "stockfish-core.js", "stockfish-core.wasm",
    "stockfish-setting.ini", "stockfish-classic.ini", "stockfish-agrofish.ini",
    "serve_wasm.py", "README.ru.txt",
    "vendor/chess.mjs", "vendor/chess.LICENSE", "vendor/README.md",
    "vendor/chessground/chessground.min.js", "vendor/chessground/LICENSE", "vendor/chessground/README.md",
    "vendor/chessground/package.json", "vendor/chessground/src/chessground.ts",
    "vendor/chessground/assets/chessground.base.css", "vendor/chessground/assets/chessground.brown.css",
    "vendor/chessground/assets/chessground.cburnett.css",
    "vendor/lichessneo/coach.bundle.mjs", "vendor/lichessneo/mascot.bundle.mjs",
    "vendor/lichessneo/LICENSE", "vendor/lichessneo/three.LICENSE", "vendor/lichessneo/zod.LICENSE",
    "vendor/lichessneo/README.md",
    "licenses/stockfish-GPLv3.txt", "licenses/README.md", "licenses/emscripten.txt",
    "licenses/musl.txt", "licenses/libcxx.txt", "licenses/libcxxabi.txt", "licenses/compiler-rt.txt",
]
# Ship Chessground's editable TypeScript beside the runtime, too. The full
# project source is also included under source/ in the same archive.
RUNTIME_FILES += [
    f"vendor/chessground/src/{path.name}"
    for path in sorted((ROOT / "wasm/vendor/chessground/src").glob("*.ts"))
    if path.name != "chessground.ts"
]

RUNTIME_FILES += [
    "vendor/lichessneo/" + path.relative_to(ROOT / "wasm/vendor/lichessneo").as_posix()
    for path in sorted((ROOT / "wasm/vendor/lichessneo/img").rglob("*.webp"))
]

# The opening theory: the chapters the browser reads on demand, and the
# licences their texts come under.
RUNTIME_FILES += [
    "vendor/lichessneo/openings/" + path.name
    for path in sorted((ROOT / "wasm/vendor/lichessneo/openings").glob("*"))
    if path.is_file()
]


def source_files():
    # Include all code and build inputs, but not generated object files, native
    # binaries, caches, or Git internals. The archive is usable without Git.
    for name in ("Copying.txt", "Readme.md", "CMakeLists.txt", "stockfish-setting.ini",
                 "stockfish-setting-full.ini", "stockfish-classic.ini", "stockfish-agrofish.ini"):
        yield ROOT / name
    for directory in ("src", "wasm", "tools", "docs", "tests"):
        for path in sorted((ROOT / directory).rglob("*")):
            if not path.is_file() or "__pycache__" in path.parts or "node_modules" in path.parts:
                continue
            if directory == "src" and path.suffix not in (".cpp", ".h", ".inc") and path.name != "Makefile":
                continue
            if directory != "src" and path.suffix in (".pyc", ".o", ".gcda", ".gcno"):
                continue
            yield path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", default="build/wasm")
    parser.add_argument("--output", default="artifact/stockfish-11-tactical-wasm.zip")
    args = parser.parse_args()
    build = Path(args.build).resolve()
    output = Path(args.output).resolve()
    missing = [name for name in RUNTIME_FILES if not (build / name).is_file()]
    if missing:
        parser.error("build incomplete; run tools/build_wasm.sh first. Missing: " + ", ".join(missing))
    sources = list(source_files())
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for name in RUNTIME_FILES:
            archive.write(build / name, name)
        for path in sources:
            archive.write(path, "source/" + path.relative_to(ROOT).as_posix())
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print(f"{output}\nSHA-256: {digest}")


if __name__ == "__main__":
    main()
