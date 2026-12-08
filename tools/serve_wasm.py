#!/usr/bin/env python3
"""Serve the WASM demo with the isolation headers required by pthreads."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class IsolatedHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".wasm": "application/wasm", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", help="directory containing index.html and stockfish-core.wasm")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    script_dir = Path(__file__).resolve().parent
    # Works both in the source tree (tools/) and beside a packaged WASM build.
    default_dir = script_dir if (script_dir / "stockfish-core.wasm").is_file() else script_dir.parent / "build" / "wasm"
    directory = Path(args.directory).resolve() if args.directory else default_dir.resolve()
    if not (directory / "stockfish-core.wasm").is_file():
        parser.error(f"WASM build not found in {directory}; run tools/build_wasm.sh first")
    handler = partial(IsolatedHandler, directory=str(directory))
    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"Serving {directory} at http://{args.host}:{args.port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
