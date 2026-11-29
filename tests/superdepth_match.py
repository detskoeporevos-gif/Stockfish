#!/usr/bin/env python3
"""Play paired opening games between normal and experimental SuperDepth.

Requires the optional python-chess package; the engine itself has no Python
runtime dependency. Unfinished games at the ply cap are NOT scored as draws.
"""

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import time

try:
    import chess
except ImportError as error:
    raise SystemExit("Install the optional test dependency: python -m pip install python-chess") from error

from tactical_uci_test import Engine
from superdepth_compare import OPENINGS


# A separate set of openings, with both colours played from each one. They
# have already been used for exploratory tests, not a statistical holdout.
ADDITIONAL_OPENINGS = [
    ("scandinavian", "e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c7c6"),
    ("alekhine", "e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3 g7g6 c2c4 d5b6"),
    ("pirc", "e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 g1f3 f8g7 f1e2 e8g8"),
    ("modern", "e2e4 g7g6 d2d4 f8g7 b1c3 d7d6 g1f3 a7a6"),
    ("vienna", "e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4"),
    ("petroff", "e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4"),
    ("ruy-exchange", "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 e1g1 f7f6"),
    ("two-knights", "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5"),
    ("qgd-exchange", "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 c1g5 f8e7"),
    ("slav", "d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5"),
    ("nimzo", "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5"),
    ("fianchetto", "d2d4 g8f6 c2c4 g7g6 g2g3 f8g7 f1g2 e8g8 g1f3 d7d6 e1g1"),
    ("grunfeld", "d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4 d5c3 b2c3"),
    ("catalan", "d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 g1f3 e8g8 e1g1"),
    ("english", "c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6"),
    ("benko", "d2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6 b5a6"),
    ("dutch", "d2d4 f7f5 g1f3 g8f6 g2g3 e7e6 f1g2 f8e7 e1g1 e8g8"),
    ("budapest", "d2d4 g8f6 c2c4 e7e5 d4e5 f6g4 g1f3 b8c6 c1f4"),
]


def positive_int(value):
    number = int(value)
    if number <= 0:
        raise argparse.ArgumentTypeError("must be positive")
    return number


def nonnegative_int(value):
    number = int(value)
    if number < 0:
        raise argparse.ArgumentTypeError("must be nonnegative")
    return number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", default="./src/stockfish")
    control = parser.add_mutually_exclusive_group()
    control.add_argument("--nodes", type=positive_int, help="nodes per move (default 30000)")
    control.add_argument("--clock-ms", type=positive_int, help="initial clock per side in ms")
    parser.add_argument("--increment-ms", type=nonnegative_int, default=25,
                        help="increment for clock games (default 25 ms)")
    parser.add_argument("--multipv", type=int, choices=range(1, 5), default=1)
    parser.add_argument("--hash-mb", type=positive_int, default=16)
    parser.add_argument("--threads", type=positive_int, default=1)
    parser.add_argument("--max-plies", type=positive_int, default=220,
                        help="maximum plies from the start, including the opening")
    parser.add_argument("--openings", choices=("initial", "additional"), default="additional")
    parser.add_argument("--pairs", type=positive_int, help="use the first N opening pairs")
    parser.add_argument("--output", type=Path, help="write game moves and results as JSON")
    args = parser.parse_args()
    openings = OPENINGS if args.openings == "initial" else ADDITIONAL_OPENINGS
    if args.pairs and args.pairs > len(openings):
        parser.error(f"at most {len(openings)} pairs are available")
    openings = openings[:args.pairs] if args.pairs else openings
    nodes = args.nodes if args.nodes else (None if args.clock_ms else 30000)

    engines = {}
    games = []
    started = time.monotonic()
    try:
        for name, enabled in (("normal", False), ("super", True)):
            engine = Engine(args.engine)
            engines[name] = engine
            engine.send("uci")
            uci = engine.until(lambda line: line == "uciok")
            if not any(line.startswith("option name SuperDepth type check") for line in uci):
                raise RuntimeError("the engine does not provide the SuperDepth option")
            for option, value in (("Threads", args.threads), ("Hash", args.hash_mb),
                                  ("MultiPV", args.multipv), ("Contempt", 24),
                                  ("Move Overhead", 10), ("Minimum Thinking Time", 1),
                                  ("SuperDepth", str(enabled).lower())):
                engine.send(f"setoption name {option} value {value}")
            engine.ready()

        for index, (label, moves) in enumerate(openings):
            opening = chess.Board()
            for move in moves.split():
                opening.push_uci(move)  # Also validates the opening.
            # Alternate the colour order to reduce any systematic timing bias.
            colours = (chess.WHITE, chess.BLACK) if index % 2 == 0 else (chess.BLACK, chess.WHITE)
            for super_colour in colours:
                board = opening.copy(stack=True)
                clocks = {chess.WHITE: float(args.clock_ms or 0),
                          chess.BLACK: float(args.clock_ms or 0)}
                flagged = None
                for engine in engines.values():
                    engine.send("ucinewgame")
                    engine.ready()

                while len(board.move_stack) < args.max_plies and board.outcome(claim_draw=True) is None:
                    color = board.turn
                    name = "super" if color == super_colour else "normal"
                    position = "position startpos"
                    if board.move_stack:
                        position += " moves " + " ".join(m.uci() for m in board.move_stack)
                    if nodes:
                        limit = f"nodes {nodes}"
                    else:
                        limit = (f"wtime {max(1, int(clocks[chess.WHITE]))} "
                                 f"btime {max(1, int(clocks[chess.BLACK]))} "
                                 f"winc {args.increment_ms} binc {args.increment_ms}")
                    before = time.monotonic()
                    lines = engines[name].search(position, limit, timeout=max(15, (args.clock_ms or 0) / 1000 + 5))
                    elapsed_ms = (time.monotonic() - before) * 1000
                    if not nodes:
                        clocks[color] -= elapsed_ms
                        if clocks[color] <= 0:
                            flagged = name
                            break
                        clocks[color] += args.increment_ms
                    best = lines[-1].split()[1]
                    move = chess.Move.from_uci(best)
                    if move not in board.legal_moves:
                        raise AssertionError((name, board.fen(), best, lines[-5:]))
                    board.push(move)

                outcome = board.outcome(claim_draw=True)
                if flagged:
                    winner_color = not board.turn
                    winner = "draw" if board.has_insufficient_material(winner_color) else (
                        "super-win" if winner_color == super_colour else "normal-win")
                    reason = "flag"
                elif outcome is None:
                    winner, reason = "unfinished", "ply cap"
                elif outcome.winner is None:
                    winner, reason = "draw", outcome.termination.name
                else:
                    winner = "super-win" if outcome.winner == super_colour else "normal-win"
                    reason = outcome.termination.name
                game = {"opening": label, "super_color": "white" if super_colour else "black",
                        "result": winner, "reason": reason, "flagged": flagged,
                        "plies": len(board.move_stack),
                        "moves": " ".join(m.uci() for m in board.move_stack)}
                games.append(game)
                print(f"{label} super={game['super_color']} result={winner} "
                      f"reason={reason} plies={game['plies']}", flush=True)
    finally:
        for engine in engines.values():
            engine.close()

    counts = dict(Counter(game["result"] for game in games))
    print(f"TOTAL {len(games)} counts={counts} elapsed_s={time.monotonic() - started:.1f}")
    print("Unfinished games are not scored; short matches do not establish Elo.")
    if args.output:
        record = {"utc": datetime.now(timezone.utc).isoformat(),
                  "engine_sha256": hashlib.sha256(Path(args.engine).read_bytes()).hexdigest(),
                  "platform": platform.platform(), "python_chess": chess.__version__,
                  "nodes_per_move": nodes, "initial_clock_ms": args.clock_ms,
                  "increment_ms": args.increment_ms if not nodes else None,
                  "multipv": args.multipv, "hash_mb": args.hash_mb, "threads": args.threads,
                  "contempt": 24, "move_overhead_ms": 10, "minimum_thinking_ms": 1,
                  "max_plies": args.max_plies, "opening_set": args.openings,
                  "counts": counts, "games": games}
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
        print(f"Saved {args.output}")


if __name__ == "__main__":
    main()
