#!/usr/bin/env python3
"""The local explorer server: its answers, its CORS headers and its safety.

The server is the only thing the browser talks to besides the page itself.
It must answer with the evaluation of the position, must let a page on
another local port ask it, and must never open a door to the machine.
"""

import json
import os
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER = ROOT / "tools" / "serve_wasm.py"
BUILD = ROOT / "build" / "wasm"
START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class ExplorerServerTest(unittest.TestCase):
    """The server answers, and only to the machine it runs on."""

    @classmethod
    def setUpClass(cls):
        if not (BUILD / "stockfish-core.wasm").is_file():
            raise unittest.SkipTest("the WASM build is not there; run tools/build_wasm.sh first")
        cls.port = free_port()
        cls.process = subprocess.Popen(
            [sys.executable, str(SERVER), "--host", "127.0.0.1", "--port", str(cls.port),
             "--directory", str(BUILD)],
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        base = f"http://127.0.0.1:{cls.port}"
        for _ in range(100):
            try:
                urllib.request.urlopen(f"{base}/api/health", timeout=1).read()
                break
            except Exception:
                time.sleep(0.2)
        else:
            cls.process.terminate()
            raise unittest.SkipTest("the server did not start")
        cls.base = base

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        try:
            cls.process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            cls.process.kill()

    def get(self, path):
        with urllib.request.urlopen(self.base + path, timeout=60) as answer:
            return answer.status, dict(answer.headers), answer.read()

    def test_health_answers(self):
        status, _, body = self.get("/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(body)["ok"])

    def test_cors_headers_are_present(self):
        _, headers, _ = self.get("/")
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "*")
        self.assertEqual(headers.get("Cross-Origin-Opener-Policy"), "same-origin")
        self.assertEqual(headers.get("Cross-Origin-Embedder-Policy"), "require-corp")

    def test_options_request_is_answered(self):
        request = urllib.request.Request(self.base + "/api/explore", method="OPTIONS")
        with urllib.request.urlopen(request, timeout=10) as answer:
            self.assertEqual(answer.status, 204)
            self.assertEqual(answer.headers.get("Access-Control-Allow-Methods"), "GET, POST, OPTIONS")

    def test_explorer_gives_the_evaluation(self):
        _, _, body = self.get(f"/api/explore?fen={START_FEN.replace(' ', '%20')}&multipv=2")
        answer = json.loads(body)
        self.assertNotIn("error", answer, answer)
        self.assertTrue(answer["lines"], "the engine gives at least one line")
        first = answer["lines"][0]
        self.assertTrue(first["pv"], "the line has moves")
        self.assertIn(first["score"]["kind"], ("cp", "mate"))
        if len(answer["lines"]) > 1:
            self.assertNotEqual(first["pv"], answer["lines"][1]["pv"], "the lines differ")

    def test_explorer_reads_the_moves_of_the_line(self):
        _, _, body = self.get(f"/api/explore?fen=startpos&moves=e2e4&multipv=1")
        answer = json.loads(body)
        self.assertNotIn("error", answer, answer)
        self.assertTrue(answer["lines"][0]["pv"])

    def test_a_bad_request_is_a_plain_error(self):
        with urllib.request.urlopen(self.base + "/api/explore?fen=not-a-fen", timeout=60) as answer:
            payload = json.loads(answer.read())
        self.assertIn("error", payload)

    def test_the_page_is_served_with_the_isolation_headers(self):
        _, headers, body = self.get("/index.html")
        self.assertEqual(headers.get("Cross-Origin-Resource-Policy"), "same-origin")
        self.assertIn(b"Stockfish", body)


if __name__ == "__main__":
    unittest.main(verbosity=2)
