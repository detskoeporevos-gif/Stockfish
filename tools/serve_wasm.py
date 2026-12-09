#!/usr/bin/env python3
"""Serve the WASM demo with the isolation headers required by pthreads.

The server also answers the explorer's requests. The explorer is the one
place the browser talks to something else: it asks this server for the
evaluation of a position, and the server asks the same Stockfish 11 build
that ships with the page. The browser never talks to a chess site, and the
server never leaves the machine.

Cross-origin requests are answered with permissive CORS headers, so the
explorer can also be opened from a file on another port of the same machine.
"""
import argparse
import json
import os
import re
import select
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

MAX_DEPTH = int(os.environ.get("EXPLORE_DEPTH", "14"))
# The explorer answers in a fixed time, so the reader waits the same long for
# every position. Set EXPLORE_MOVETIME to change it, in milliseconds.
MOVETIME = int(os.environ.get("EXPLORE_MOVETIME", "2500"))
START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
# Chess.com's public API insists on a User-Agent, which a browser cannot
# set; the proxy below supplies it.
CHESSCOM = "https://api.chess.com/pub"
USER_AGENT = "LiAnalysis/1.0 (local application)"


class Engine:
    """One Stockfish process, shared by the explorer's requests."""

    def __init__(self, directory: Path):
        self.directory = directory
        self.process = None
        self.lock = threading.Lock()

    def _start(self):
        worker = self.directory / "node-uci.cjs"
        if not worker.is_file():
            return None
        self.process = subprocess.Popen(
            ["node", str(worker)], cwd=str(self.directory), stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
        self._send("uci")
        self._send("isready")
        return self.process

    def _send(self, command):
        if not self.process:
            return
        try:
            self.process.stdin.write(command + "\n")
            self.process.stdin.flush()
        except (BrokenPipeError, ValueError):
            self.process = None

    def _read_until(self, prefix, timeout):
        """Reads the engine's answers until one of them starts with `prefix`."""
        lines = []
        deadline = time.time() + timeout
        while time.time() < deadline:
            remaining = max(0.05, deadline - time.time())
            ready, _, _ = select.select([self.process.stdout], [], [], remaining)
            if not ready:
                break
            line = self.process.stdout.readline()
            if not line:
                break
            line = line.strip()
            lines.append(line)
            if line.startswith(prefix):
                return lines
        return lines

    def analyse(self, fen, moves, multipv=3, timeout=30.0):
        """The best lines of a position, as the engine sees them."""
        if fen in ("startpos", "", None):
            fen = START_FEN
        with self.lock:
            if self.process is None or self.process.poll() is not None:
                if self._start() is None:
                    return {"error": "no engine"}
            self._send("stop")
            # "isready" makes the engine answer "readyok"; reading up to it
            # clears whatever the previous search left in the pipe.
            self._send("isready")
            self._read_until("readyok", 10.0)
            self._send(f"setoption name MultiPV value {multipv}")
            self._send("isready")
            self._read_until("readyok", 10.0)
            position = f"position fen {fen}"
            if moves:
                position += " moves " + " ".join(moves)
            self._send(position)
            self._send("isready")
            self._read_until("readyok", 10.0)
            self._send(f"go depth {MAX_DEPTH} movetime {MOVETIME}")
            lines = self._read_until("bestmove", timeout)
        lines = [line for line in lines if line.startswith("info depth")]
        best = {}
        for line in lines:
            fields = line.split()
            if "multipv" not in fields or "pv" not in fields:
                continue
            number = int(fields[fields.index("multipv") + 1])
            pv = fields[fields.index("pv") + 1:]
            score = None
            if "score" in fields:
                at = fields.index("score")
                if fields[at + 1] == "cp":
                    score = {"kind": "cp", "value": int(fields[at + 2])}
                elif fields[at + 1] == "mate":
                    score = {"kind": "mate", "value": int(fields[at + 2])}
            if number not in best or len(pv) > len(best[number]["pv"]):
                best[number] = {"pv": pv, "score": score}
        if not best:
            return {"error": "no result"}
        return {"lines": [best[number] for number in sorted(best)]}


class IsolatedHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".wasm": "application/wasm", ".mjs": "text/javascript",
                      ".json": "application/json"}
    engine = None

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        # The explorer may be opened from another local port.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        request = urlparse(self.path)
        if request.path == "/api/explore":
            self.explore(parse_qs(request.query))
            return
        if request.path.startswith("/api/chesscom/"):
            self.chesscom(request.path[len("/api/chesscom/"):], parse_qs(request.query))
            return
        if request.path == "/api/health":
            self.answer({"ok": True, "engine": bool(self.engine)})
            return
        super().do_GET()

    def answer(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def explore(self, query):
        fen = (query.get("fen") or ["startpos"])[0]
        moves = [move for move in (query.get("moves") or [""])[0].split() if move]
        try:
            multipv = max(1, min(8, int((query.get("multipv") or ["3"])[0])))
        except ValueError:
            multipv = 3
        if self.engine is None:
            self.answer({"error": "the explorer is not available"}, 503)
            return
        try:
            self.answer(self.engine.analyse(fen, moves, multipv))
        except Exception as error:  # the engine may die; say so plainly
            self.answer({"error": str(error)}, 500)

    def chesscom(self, nickname, query):
        """The games of a player, from Chess.com's public API.

        The site refuses requests without a User-Agent, which a browser
        cannot set. This proxy sets it and asks for the newest games.
        """
        nickname = unquote(nickname).strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{1,39}", nickname):
            self.answer({"error": "Недопустимый ник."}, 400)
            return
        try:
            limit = max(1, min(100, int((query.get("max") or ["25"])[0])))
        except ValueError:
            limit = 25
        try:
            games = self.chesscom_games(nickname, limit)
        except urllib.error.HTTPError as error:
            if error.code == 404:
                self.answer({"error": "Такого игрока на Chess.com нет."}, 404)
            else:
                self.answer({"error": f"Chess.com ответил ошибкой {error.code}."}, error.code)
            return
        except Exception as error:
            self.answer({"error": str(error)}, 500)
            return
        self.answer({"games": games})

    def chesscom_games(self, nickname, limit):
        """The newest games of a player, taken from the current month and
        from the month before it."""
        headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
        request = urllib.request.Request(
            f"{CHESSCOM}/player/{quote(nickname)}/games/archives", headers=headers)
        with urllib.request.urlopen(request, timeout=30) as answer:
            archives = json.loads(answer.read()).get("archives") or []
        if not archives:
            return []
        months = archives[-2:] if len(archives) > 1 else archives
        games = []
        for archive in months:
            request = urllib.request.Request(archive, headers=headers)
            with urllib.request.urlopen(request, timeout=30) as answer:
                for game in json.loads(answer.read()).get("games") or []:
                    games.append({
                        "id": game.get("uuid", ""),
                        "pgn": game.get("pgn", ""),
                        "white": (game.get("white") or {}).get("username", "?"),
                        "black": (game.get("black") or {}).get("username", "?"),
                        "result": game.get("result", ""),
                        "end_time": game.get("end_time"),
                        "time_class": game.get("time_class", ""),
                        "rated": game.get("rated", True),
                        "url": game.get("url", ""),
                    })
        games.sort(key=lambda game: game.get("end_time") or 0, reverse=True)
        return games[:limit]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", help="directory containing index.html and stockfish-core.wasm")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--no-explorer", action="store_true", help="serve the files only")
    args = parser.parse_args()
    script_dir = Path(__file__).resolve().parent
    # Works both in the source tree (tools/) and beside a packaged WASM build.
    default_dir = script_dir if (script_dir / "stockfish-core.wasm").is_file() else script_dir.parent / "build" / "wasm"
    directory = Path(args.directory).resolve() if args.directory else default_dir.resolve()
    if not (directory / "stockfish-core.wasm").is_file():
        parser.error(f"WASM build not found in {directory}; run tools/build_wasm.sh first")
    if not args.no_explorer and shutil.which("node") is None:
        print("Node is not installed: the explorer will not answer.", flush=True)
    handler = partial(IsolatedHandler, directory=str(directory))
    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        if not args.no_explorer:
            IsolatedHandler.engine = Engine(directory)
        print(f"Serving {directory} at http://{args.host}:{args.port}", flush=True)
        if not args.no_explorer:
            print("Explorer: http://{0}:{1}/api/explore?fen=startpos".format(args.host, args.port), flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
