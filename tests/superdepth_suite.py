#!/usr/bin/env python3
"""Compare best moves on a local EPD tactical suite at equal wall time.

The EPD is supplied separately and must contain legal positions with a `bm`
(best move) operation. Requires the optional python-chess package. This is a
small tactical indicator, not a strength or Elo test.
"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import random
import statistics

try:
    import chess
except ImportError as error:
    raise SystemExit("Install the optional test dependency: python -m pip install python-chess") from error

from tactical_uci_test import Engine
from superdepth_compare import completed_iteration, positive_int


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", default="./src/stockfish")
    parser.add_argument("--epd", type=Path, required=True)
    parser.add_argument("--positions", type=positive_int, default=80)
    parser.add_argument("--movetime-ms", type=positive_int, default=400)
    parser.add_argument("--seed", type=int, default=7821)
    parser.add_argument("--fullmove", type=positive_int, default=10,
                        help="synthetic FEN fullmove number (default 10)")
    parser.add_argument("--multipv", type=int, choices=range(1, 5), default=1)
    parser.add_argument("--hash-mb", type=positive_int, default=16)
    parser.add_argument("--threads", type=positive_int, default=1)
    parser.add_argument("--output", type=Path, help="write results, without the EPD positions, as JSON")
    args = parser.parse_args()

    data = args.epd.read_bytes()
    entries = []
    for line in data.decode("utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        board = chess.Board(None)
        operations = board.set_epd(line)
        answers = operations.get("bm") or []
        if board.is_valid() and answers and all(move in board.legal_moves for move in answers):
            # Many suites have no game-ply context. This is a controlled,
            # synthetic assumption, not necessarily the real game move number.
            board.fullmove_number = args.fullmove
            entries.append((str(operations.get("id", len(entries))), board, {move.uci() for move in answers}))
    if not entries:
        parser.error("the EPD contains no valid positions with legal bm moves")
    selected = random.Random(args.seed).sample(entries, min(args.positions, len(entries)))
    print(f"Loaded {len(entries)} legal bm positions; selected {len(selected)}.", flush=True)

    engines = {}
    records = []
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
                                  ("SuperDepth", str(enabled).lower())):
                engine.send(f"setoption name {option} value {value}")
            engine.ready()

        for index, (label, board, answers) in enumerate(selected):
            order = ["normal", "super"]
            random.Random(args.seed + index).shuffle(order)
            row = {"id": label}
            for name in order:
                engine = engines[name]
                engine.send("ucinewgame")
                engine.ready()
                lines = engine.search("position fen " + board.fen(), f"movetime {args.movetime_ms}",
                                      timeout=max(15, args.movetime_ms / 1000 * 4 + 2))
                best = lines[-1].split()[1]
                if chess.Move.from_uci(best) not in board.legal_moves:
                    raise AssertionError((label, name, best, board.fen()))
                depth, nodes = completed_iteration(lines, min(args.multipv, board.legal_moves.count()))
                row[name] = {"move": best, "solved": best in answers,
                             "depth": depth, "nodes_at_iteration": nodes}
            records.append(row)
            if (index + 1) % 20 == 0 or index + 1 == len(selected):
                print(f"{index + 1}/{len(selected)} positions", flush=True)
    finally:
        for engine in engines.values():
            engine.close()

    normal_solved = sum(row["normal"]["solved"] for row in records)
    super_solved = sum(row["super"]["solved"] for row in records)
    only_normal = sum(row["normal"]["solved"] and not row["super"]["solved"] for row in records)
    only_super = sum(row["super"]["solved"] and not row["normal"]["solved"] for row in records)
    changes = [row["super"]["depth"] - row["normal"]["depth"] for row in records]
    summary = {"normal_solved": normal_solved, "super_solved": super_solved,
               "only_normal": only_normal, "only_super": only_super,
               "normal_median_depth": statistics.median(row["normal"]["depth"] for row in records),
               "super_median_depth": statistics.median(row["super"]["depth"] for row in records),
               "depth_higher": sum(d > 0 for d in changes),
               "depth_equal": sum(d == 0 for d in changes),
               "depth_lower": sum(d < 0 for d in changes)}
    print(f"Solved normal/super: {normal_solved}/{super_solved} of {len(records)}; "
          f"only normal/super: {only_normal}/{only_super}")
    print(f"Median completed depth normal/super: {summary['normal_median_depth']}/"
          f"{summary['super_median_depth']}; higher/equal/lower: "
          f"{summary['depth_higher']}/{summary['depth_equal']}/{summary['depth_lower']}")
    print("Synthetic FEN fullmove numbers and selective depth limit interpretation; this is not an Elo test.")
    if args.output:
        result = {"utc": datetime.now(timezone.utc).isoformat(),
                  "engine_sha256": hashlib.sha256(Path(args.engine).read_bytes()).hexdigest(),
                  "epd_sha256": hashlib.sha256(data).hexdigest(), "python_chess": chess.__version__,
                  "valid_epd_positions": len(entries), "seed": args.seed,
                  "movetime_ms": args.movetime_ms, "synthetic_fullmove": args.fullmove,
                  "multipv": args.multipv, "hash_mb": args.hash_mb, "threads": args.threads,
                  "contempt": 24, "summary": summary, "results": records}
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
        print(f"Saved {args.output}")


if __name__ == "__main__":
    main()
