#!/usr/bin/env python3
"""Compare normal and SuperDepth searches at equal wall time.

This small opening sample is for exploration, not an Elo or strength test.
No third-party Python packages are required.
"""

import argparse
import re
import statistics

from tactical_uci_test import Engine


# Legal opening sequences, sent as UCI moves so the full move history and
# game-ply context are retained. Both modes get the identical position.
OPENINGS = [
    ("start", ""),
    ("italian", "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 e1g1 d7d6"),
    ("najdorf", "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6"),
    ("qgd", "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8"),
    ("french", "e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5 a2a3 b4c3 b2c3"),
    ("caro-kann", "e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5"),
    ("kings-gambit", "e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 f1c4 g5g4 e1g1"),
    ("dragon", "e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6 b1c3 f8g7 c1e3"),
    ("kings-indian", "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2"),
    ("reti", "g1f3 d7d5 g2g3 g8f6 f1g2 g7g6 e1g1 f8g7 c2c4 e8g8"),
    ("ruy-lopez", "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7"),
]


def positive_int(value):
    number = int(value)
    if number <= 0:
        raise argparse.ArgumentTypeError("must be positive")
    return number


def completed_iteration(lines, multipv):
    """Find the latest depth at which all requested PVs were reported."""
    variations = {}
    nodes = {}
    for line in lines:
        match = re.match(r"info depth (\d+) .* multipv (\d+) ", line)
        if not match or " upperbound " in line or " lowerbound " in line:
            continue
        depth, pv = map(int, match.groups())
        if 1 <= pv <= multipv:
            variations.setdefault(depth, set()).add(pv)
            if pv == 1:
                n = re.search(r"\bnodes (\d+)", line)
                if n:
                    nodes[depth] = int(n.group(1))
    complete = [d for d, values in variations.items() if len(values) == multipv and d in nodes]
    depth = max(complete, default=0)
    return depth, nodes.get(depth, 0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", default="./src/stockfish", help="path to the UCI engine")
    parser.add_argument("--movetime-ms", type=positive_int, default=500)
    parser.add_argument("--multipv", type=int, choices=range(1, 5), default=1)
    parser.add_argument("--hash-mb", type=positive_int, default=16)
    parser.add_argument("--threads", type=positive_int, default=1)
    parser.add_argument("--repeat", type=positive_int, default=1)
    args = parser.parse_args()

    engine = Engine(args.engine)
    rows = []
    try:
        engine.send("uci")
        uci = engine.until(lambda line: line == "uciok")
        if not any(line.startswith("option name SuperDepth type check") for line in uci):
            raise RuntimeError("the engine does not provide the SuperDepth option")
        for option, value in (("Threads", args.threads), ("Hash", args.hash_mb),
                              ("MultiPV", args.multipv), ("Contempt", 24)):
            engine.send(f"setoption name {option} value {value}")
        engine.ready()

        for repeat in range(args.repeat):
            for index, (name, moves) in enumerate(OPENINGS):
                order = (False, True) if (index + repeat) % 2 == 0 else (True, False)
                position = "position startpos" + (" moves " + moves if moves else "")
                results = {}
                for mode in order:
                    engine.send(f"setoption name SuperDepth value {'true' if mode else 'false'}")
                    engine.ready()
                    engine.send("ucinewgame")
                    lines = engine.search(position, f"movetime {args.movetime_ms}",
                                          timeout=max(15, args.movetime_ms / 1000 * 4 + 2))
                    depth, nodes = completed_iteration(lines, args.multipv)
                    results[mode] = (depth, nodes, lines[-1].split()[1])
                rows.append((name, results[False], results[True]))
                print(f"{name:14} normal={results[False]}  super={results[True]}", flush=True)
    finally:
        engine.close()

    changes = [super_result[0] - normal[0] for _, normal, super_result in rows]
    print(f"Depth higher/equal/lower: {sum(d > 0 for d in changes)}/"
          f"{sum(d == 0 for d in changes)}/{sum(d < 0 for d in changes)}; "
          f"mean change: {statistics.mean(changes):+.2f}")
    print("Depths are selectively searched and may fluctuate; this is not an Elo test.")


if __name__ == "__main__":
    main()
