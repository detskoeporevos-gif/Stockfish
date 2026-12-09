#!/usr/bin/env python3
"""Exercise the ten experimental style controls through real UCI searches.

No external packages are required; the same tests run on Linux and Windows.
"""
import os
from pathlib import Path
import re
import sys
import tempfile
import time

from engine_settings_test import KIWIPETE, press, profile, set_option, start, term

LATE_KIWIPETE = KIWIPETE.rsplit(" ", 1)[0] + " 40"
ATTACK = "2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 40"


def legal_moves(engine, fen, moves=()):
    suffix = " moves " + " ".join(moves) if moves else ""
    engine.send("position fen " + fen + suffix)
    engine.send("go perft 1")
    lines = engine.until(lambda line: line.startswith("Nodes searched:"))
    return {line.split(":", 1)[0] for line in lines
            if re.match(r"^[a-h][1-8][a-h][1-8][qrbn]?:", line)}


def checked_search(engine, fen, depth=6, cold=True):
    if cold:
        engine.send("ucinewgame")
    lines = engine.search("position fen " + fen, f"depth {depth}", timeout=30)
    info = next(line for line in reversed(lines) if line.startswith(f"info depth {depth} "))
    score = re.search(r"\bscore (?:cp|mate) -?\d+", info).group(0)
    nodes = int(re.search(r"\bnodes (\d+)", info).group(1))
    best = lines[-1].split()[1]
    pv = info.split(" pv ", 1)[1].split()
    assert pv and best == pv[0], (best, pv)
    # Verify every reported PV move against the engine's independent perft
    # move generator, not just the best move or its syntax.
    played = []
    for move in pv:
        assert move in legal_moves(engine, fen, played), (fen, played, move)
        played.append(move)
    return best, score, nodes


def search_controls(engine):
    # This FEN is on move 40; opening mode is explicitly off. The cases below
    # use one fixed set of other switches, a cold one-thread search, and prove
    # that each of the nine search controls changes the actual search tree.
    initial = (
        ("Hash", 1), ("Threads", 1), ("MultiPV", 1), ("Tactical Opening Moves", 0),
        ("Sacrifice Search", "true"), ("Sacrifice Search Depth", 6),
        ("Sacrifice Minimum Loss", 0), ("Sacrifice King Radius", 7),
        ("Sacrifice Include Pawns", "true"), ("Sacrifice Pruning Protection", "true"),
        ("Sacrifice Depth Protection", 100), ("Sacrifice Move Ordering", 4000),
        ("Sacrifice Check Extension", "false"), ("Attack Coordination", 0),
    )
    for name, value in initial:
        set_option(engine, name, value)
    base = checked_search(engine, LATE_KIWIPETE)
    cases = (
        ("Sacrifice Search", "false", "true"),
        ("Sacrifice Search Depth", 1, 6),
        ("Sacrifice Minimum Loss", 1024, 0),
        ("Sacrifice King Radius", 0, 7),
        ("Sacrifice Include Pawns", "false", "true"),
        ("Sacrifice Pruning Protection", "false", "true"),
        ("Sacrifice Depth Protection", 0, 100),
        ("Sacrifice Move Ordering", 0, 4000),
        ("Sacrifice Check Extension", "true", "false"),
    )
    for name, changed, default in cases:
        set_option(engine, name, changed)
        alternative = checked_search(engine, LATE_KIWIPETE)
        assert alternative != base, (name, base, alternative)
        set_option(engine, name, default)
        # No ucinewgame: changing an option must itself clear TT and history.
        restored = checked_search(engine, LATE_KIWIPETE, cold=False)
        assert restored == base, (name, base, restored)


def coordination(engine):
    # Mirror vertically and exchange colors: the bonus must be symmetric and
    # benefit the side with a coordinated attack, not the root player by fiat.
    ranks, rest = ATTACK.split(" ", 1)
    mirrored = "/".join(rank.swapcase() for rank in reversed(ranks.split("/"))) + " b - - 0 40"

    def middle_game(line):
        return float(line.rsplit("|", 1)[1].split()[0])

    def terms():
        return term(engine, ATTACK, "King safety"), term(engine, mirrored, "King safety")

    before = terms()
    set_option(engine, "Attack Coordination", 32)
    after = terms()
    change = middle_game(after[0]) - middle_game(before[0])
    reflected = middle_game(after[1]) - middle_game(before[1])
    assert change > 0 and reflected < 0 and abs(change + reflected) < 0.03, (before, after)
    set_option(engine, "Attack Coordination", 0)
    assert terms() == before, "changing the parameter must not leave stale evaluations"

    base = checked_search(engine, ATTACK, depth=5)
    set_option(engine, "Attack Coordination", 32)
    assert checked_search(engine, ATTACK, depth=5) != base
    set_option(engine, "Attack Coordination", 0)
    assert checked_search(engine, ATTACK, depth=5, cold=False) == base


def boundaries_and_threads(engine, directory):
    spins = {
        "Sacrifice Search Depth": (1, 12), "Sacrifice Minimum Loss": (0, 1024),
        "Sacrifice King Radius": (0, 7), "Sacrifice Depth Protection": (0, 100),
        "Sacrifice Move Ordering": (0, 20000), "Attack Coordination": (0, 32),
    }
    checks = ("Sacrifice Search", "Sacrifice Include Pawns", "Sacrifice Pruning Protection",
              "Sacrifice Check Extension")
    set_option(engine, "Threads", 2)
    legal = legal_moves(engine, LATE_KIWIPETE)
    save_path = directory / "extremes.ini"
    for high in (False, True):
        values = {name: (hi if high else lo) for name, (lo, hi) in spins.items()}
        values.update({name: "true" if high else "false" for name in checks})
        for name, value in values.items():
            set_option(engine, name, value)
        set_option(engine, "Settings File", save_path)
        press(engine, "Save Settings")
        saved = profile(save_path)
        assert all(saved[name] == str(value) for name, value in values.items())
        result = engine.search("position fen " + LATE_KIWIPETE, "nodes 5000", timeout=30)
        assert result[-1].split()[1] in legal

    # Invalid settings are rejected without changing the saved value.
    for name, (low, high) in spins.items():
        for invalid in (low - 1, high + 1, "1.5", "999999999999999999999999"):
            engine.send(f"setoption name {name} value {invalid}")
            lines = engine.until(lambda line: line.startswith("info string Invalid value"))
            assert name in lines[-1], lines[-1]
    engine.send("setoption name Sacrifice Search value maybe")
    engine.until(lambda line: line.startswith("info string Invalid value"))
    press(engine, "Save Settings")
    saved = profile(save_path)
    assert all(saved[name] == str(high) for name, (_, high) in spins.items())
    assert saved["Sacrifice Search"] == "true"

    # Parameter changes during an active two-thread search stop workers and
    # apply consistently to the next search.
    for name, value in (("Sacrifice Search Depth", 3), ("Attack Coordination", 12)):
        engine.send("position fen " + LATE_KIWIPETE)
        engine.send("go infinite")
        time.sleep(0.05)
        engine.send(f"setoption name {name} value {value}")
        lines = engine.until(lambda line: line.startswith("bestmove "), timeout=20)
        assert lines[-1].split()[1] in legal
        engine.ready()
        result = engine.search("position fen " + LATE_KIWIPETE, "nodes 5000", timeout=30)
        assert result[-1].split()[1] in legal


def main(executable):
    engine, _ = start(os.path.abspath(executable))
    try:
        search_controls(engine)
        coordination(engine)
        with tempfile.TemporaryDirectory(prefix="sf custom style ") as folder:
            boundaries_and_threads(engine, Path(folder))
    finally:
        engine.close()
    print("Ten custom style controls, late-game search, PV legality, bounds and threads: OK")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "./src/stockfish")
