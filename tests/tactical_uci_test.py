#!/usr/bin/env python3
"""Black-box regression checks for the Stockfish 11 tactical-search changes."""

import queue
import re
import subprocess
import sys
import threading
import time


class Engine:
    def __init__(self, executable, cwd=None):
        self.process = subprocess.Popen(
            [executable], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT, text=True, encoding="utf-8", bufsize=1, cwd=cwd,
        )
        self.lines = queue.Queue()
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()

    def _read(self):
        for line in self.process.stdout:
            self.lines.put(line.rstrip("\n"))
        self.lines.put(None)

    def send(self, command):
        self.process.stdin.write(command + "\n")
        self.process.stdin.flush()

    def until(self, predicate, timeout=15):
        deadline = time.monotonic() + timeout
        result = []
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise AssertionError("engine timed out; last lines: " + repr(result[-12:]))
            try:
                line = self.lines.get(timeout=remaining)
            except queue.Empty as error:
                raise AssertionError("engine timed out; last lines: " + repr(result[-12:])) from error
            if line is None:
                raise AssertionError("engine exited early; last lines: " + repr(result[-12:]))
            result.append(line)
            if predicate(line):
                return result

    def ready(self):
        self.send("isready")
        self.until(lambda line: line == "readyok")

    def search(self, position, limit, timeout=15):
        self.send(position)
        self.send("go " + limit)
        return self.until(lambda line: line.startswith("bestmove "), timeout)

    def eval(self, fen):
        self.send("position fen " + fen)
        self.send("eval")
        return self.until(lambda line: line.startswith("Total evaluation:"))

    def close(self):
        if self.process.poll() is None:
            self.send("quit")
            self.process.wait(timeout=5)
        if self.process.returncode != 0:
            raise AssertionError("engine exited with " + str(self.process.returncode))


def perft(engine, position, depth, expected):
    engine.send(position)
    engine.send("go perft " + str(depth))
    lines = engine.until(lambda line: line.startswith("Nodes searched:"))
    count = int(lines[-1].split(":", 1)[1])
    assert count == expected, (position, depth, count, expected)
    return {line.split(":", 1)[0] for line in lines if re.match(r"^[a-h][1-8][a-h][1-8][qrbn]?:", line)}


def score_from_eval(lines):
    return float(lines[-1].split()[2])


def asymmetry_from_eval(lines):
    line = next(line for line in lines if "Asymmetry |" in line)
    return tuple(float(value) for value in line.rsplit("|", 1)[1].split())


def main(executable):
    engine = Engine(executable)
    try:
        engine.send("uci")
        uci = engine.until(lambda line: line == "uciok")
        assert any(line.startswith("id name Stockfish 11") for line in uci)
        assert any("option name MultiPV type spin default 4 " in line for line in uci)
        assert any("option name Contempt type spin default 24 " in line for line in uci)
        assert any("option name SuperDepth type check default false" in line for line in uci)
        engine.ready()

        legal = perft(engine, "position startpos", 5, 4865609)
        assert len(legal) == 20
        kiwipete = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"
        perft(engine, "position fen " + kiwipete, 3, 97862)
        perft(engine, "position fen 8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 4, 43238)
        safety = next(line for line in engine.eval(kiwipete) if "King safety |" in line)
        assert tuple(float(value) for value in safety.rsplit("|", 1)[1].split()) == (0.50, -0.30), safety

        start_board = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 "
        early_eval = score_from_eval(engine.eval(start_board + "22"))
        late_eval = score_from_eval(engine.eval(start_board + "23"))
        assert (early_eval, late_eval) == (0.19, 0.13), (early_eval, late_eval)

        asym_board = "r1n4k/ppp5/8/8/8/8/PPP5/K2Q4 "
        assert asymmetry_from_eval(engine.eval(asym_board + "w - - 0 10")) == (0.23, 0.23)
        assert asymmetry_from_eval(engine.eval(asym_board + "b - - 0 10")) == (-0.23, -0.23)
        assert asymmetry_from_eval(engine.eval(start_board + "1")) == (0.0, 0.0)

        # On the same board, the opening search should exercise the less
        # selective policy; start each run with identical history and TT state.
        engine.send("setoption name MultiPV value 1")
        engine.ready()
        node_counts = []
        for fullmove in ("1", "23"):
            engine.send("ucinewgame")
            lines = engine.search("position fen " + start_board + fullmove, "depth 6")
            final_info = next(line for line in reversed(lines) if line.startswith("info depth 6 "))
            node_counts.append(int(re.search(r"\bnodes (\d+)", final_info).group(1)))
        assert node_counts[0] > 2 * node_counts[1], node_counts
        engine.send("setoption name MultiPV value 4")
        engine.send("ucinewgame")
        engine.ready()

        lines = engine.search("position startpos", "depth 5")
        variations = {}
        for line in lines:
            match = re.match(r"info depth 5 .* multipv ([1-4]) .* pv (\S+)", line)
            if match:
                variations[int(match.group(1))] = match.group(2)
        assert set(variations) == {1, 2, 3, 4}, variations
        assert len(set(variations.values())) == 4, variations
        assert all(move in legal for move in variations.values()), variations
        assert lines[-1].split()[1] == variations[1], (lines[-1], variations)

        # Anderssen's 22.Qf6+ offers the queen to a knight, followed by mate.
        immortal = ("position fen r1bk2nr/p2p1pNp/n2B4/1p1NP2P/6P1/"
                    "3P1Q2/P1P1K3/q5b1 w - - 1 22")
        engine.send("ucinewgame")
        lines = engine.search(immortal, "depth 5")
        assert lines[-1].startswith("bestmove f3f6"), lines[-1]
        assert any("multipv 1 score mate 2" in line and "pv f3f6 g8f6 d6e7" in line
                   for line in lines), lines[-8:]

        # A complex opening node exercises the larger quiescence search.
        complex_position = ("position fen r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/"
                            "2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1")
        started = time.monotonic()
        lines = engine.search(complex_position, "movetime 150", timeout=5)
        elapsed = time.monotonic() - started
        assert elapsed < 3 and lines[-1].split()[1] != "(none)", (elapsed, lines[-1])

        engine.send(complex_position)
        engine.send("go infinite")
        time.sleep(0.1)
        started = time.monotonic()
        engine.send("stop")
        lines = engine.until(lambda line: line.startswith("bestmove "), timeout=5)
        elapsed = time.monotonic() - started
        assert elapsed < 3 and lines[-1].split()[1] != "(none)", (elapsed, lines[-1])

        engine.send("setoption name Threads value 2")
        engine.ready()
        lines = engine.search("position startpos", "nodes 5000")
        assert lines[-1].split()[1] in legal, lines[-1]

        # Switching search policy must flush TT and history so cached results
        # from SuperDepth do not change a subsequent normal search.
        engine.send("setoption name Threads value 1")
        engine.send("setoption name MultiPV value 1")
        engine.send("setoption name SuperDepth value false")
        engine.ready()

        def normal_search_snapshot():
            search = engine.search("position startpos", "depth 8")
            info = next(line for line in reversed(search) if line.startswith("info depth 8 "))
            return search[-1], int(re.search(r"\bnodes (\d+)", info).group(1))

        before = normal_search_snapshot()
        engine.send("setoption name SuperDepth value true")
        engine.ready()
        lines = engine.search("position startpos", "depth 8")
        assert lines[-1].split()[1] in legal, lines[-1]

        # Exercise the experimental mode with the actual four-PV default.
        engine.send("setoption name MultiPV value 4")
        engine.send("ucinewgame")
        lines = engine.search("position startpos", "depth 5")
        variations = {}
        for line in lines:
            match = re.match(r"info depth 5 .* multipv ([1-4]) .* pv (\S+)", line)
            if match:
                variations[int(match.group(1))] = match.group(2)
        assert set(variations) == {1, 2, 3, 4}, variations
        assert len(set(variations.values())) == 4, variations
        assert all(move in legal for move in variations.values()), variations
        assert lines[-1].split()[1] == variations[1], (lines[-1], variations)

        engine.send("setoption name MultiPV value 1")
        engine.send("ucinewgame")
        lines = engine.search(immortal, "depth 5")
        assert lines[-1].startswith("bestmove f3f6"), lines[-1]
        assert any("multipv 1 score mate 2" in line and "pv f3f6 g8f6 d6e7" in line
                   for line in lines), lines[-8:]

        engine.send("setoption name SuperDepth value false")
        engine.ready()
        after = normal_search_snapshot()
        assert before == after, (before, after)

        # From ply 44 onward, no searched child re-enters the opening policy,
        # so identical cold searches must agree in both modes.
        def late_search_snapshot():
            engine.send("ucinewgame")
            search = engine.search("position fen " + start_board + "23", "depth 6")
            info = next(line for line in reversed(search) if line.startswith("info depth 6 "))
            return search[-1], int(re.search(r"\bnodes (\d+)", info).group(1))

        engine.send("setoption name SuperDepth value true")
        engine.ready()
        late_super = late_search_snapshot()
        engine.send("setoption name SuperDepth value false")
        engine.ready()
        late_normal = late_search_snapshot()
        assert late_super == late_normal, (late_super, late_normal)

        # A policy change during an infinite search must stop it, clear its
        # state, and respond rather than waiting forever for the search.
        engine.send(complex_position)
        engine.send("go infinite")
        time.sleep(0.1)
        engine.send("setoption name SuperDepth value true")
        engine.until(lambda line: line.startswith("bestmove "), timeout=5)
        engine.ready()
        engine.send("setoption name Threads value 2")
        engine.ready()
        lines = engine.search("position startpos", "nodes 5000")
        assert lines[-1].split()[1] in legal, lines[-1]
        print("UCI, SuperDepth, perft, MultiPV, queen sacrifice, time and stop: OK")
    finally:
        engine.close()


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "./src/stockfish")
