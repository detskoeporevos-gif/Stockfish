#!/usr/bin/env python3
"""End-to-end tests for individual HCE, search, endgame and tuning profiles.

Only the Python standard library is required; this runs on Linux and Windows.
"""
import os
from pathlib import Path
import re
import sys
import tempfile
import time

from engine_settings_test import (
    BISHOP_ATTACK, FEATURE_POSITION, HEADER, KIWIPETE, KNIGHT_ATTACK,
    PASSED_POSITION, QUEEN_ATTACK, QUEEN_CHECK, START_BOARD,
    press, profile, set_option, snapshot, start, term,
)

KPK = "1K1k4/8/8/8/P7/8/8/8 w - - 0 40"
KXK = "k7/8/8/8/8/8/2R5/K7 w - - 0 35"
KBNK = "K7/1N6/8/8/3B4/8/3k4/8 w - - 0 40"
KNNK = "4N3/8/8/1k6/8/8/8/N2K4 b - - 0 40"
KRPKR = "6R1/8/2r5/7k/8/1K4P1/8/8 w - - 0 40"
KPKP = "8/3k4/8/8/1pK3P1/8/8/8 b - - 0 40"
SCALE = "8/3r4/8/5R2/4K3/1kP5/1P6/8 w - - 0 40"
CAPTURE_EXTENSION = "8/6k1/2n5/1p6/4B3/5P2/6K1/8 w - - 0 40"
# Legal promotion-rich position: four bishops and six blocked white pawns.
WIDE_INTERPOLATION = "4n3/K2pP3/3Pp3/2BpP3/1B1Pp3/3pP3/1B1P4/6Bk w - - 0 40"
LATE_START = START_BOARD + "40"
LATE_KIWIPETE = KIWIPETE.rsplit(" ", 1)[0] + " 40"


def eval_line(engine, fen, marker):
    lines = engine.eval(fen)
    if marker is None:
        return lines[-1]
    return next(line for line in lines if marker + " |" in line)


def individual_evaluation(engine):
    # These hit distinct terms and cached pawn, king-shelter and material cells.
    # The same position is evaluated again without restarting the process.
    cases = [
        ("Pawn Isolated MG", 5, 256, PASSED_POSITION, "Pawns"),
        ("Pawn Backward EG", 24, 256,
         "rnbqkbnr/2pppppp/p7/1p6/1P1N3P/8/PBPPPPP1/RN1QKB1R b KQkq - 5 5", "Pawns"),
        ("Pawn Doubled MG", 11, 256, PASSED_POSITION, "Pawns"),
        ("Pawn Connected Rank 3", 8, 256, KIWIPETE, "Pawns"),
        ("Pawn Connected Support", 21, 128, KIWIPETE, "Pawns"),
        ("Mobility Knight 3 MG", -4, 512, FEATURE_POSITION, "Mobility"),
        ("Mobility Bishop 5 EG", 42, 512, KIWIPETE, "Mobility"),
        ("Eval Bishop Pawns MG", 3, 256, KIWIPETE, "Bishops"),
        ("Rook Open File MG", 47, 256, PASSED_POSITION, "Rooks"),
        ("Eval Threat By Safe Pawn MG", 173, 256, KIWIPETE, "Threats"),
        ("Threat Minor Queen MG", 79, 256, KNIGHT_ATTACK, "Threats"),
        ("Passed Rank 5 MG", 62, 512, PASSED_POSITION, "Passed"),
        ("Passed Safe Span", 35, 64,
         "1n3Nr1/3pk3/B2b4/p3pp1p/P4n2/Rp2P3/1P1K3p/2B3N1 b - - 1 45", "Passed"),
        ("King Shelter File B Rank 2", 61, 512, KIWIPETE, "King safety"),
        ("King Storm File C Rank 3", 168, 512,
         "n1b3r1/5p2/2p1P1pk/1Qb4P/8/2p2P2/PP4q1/RN1K2N1 b - - 2 33", "King safety"),
        ("King Danger Weak Ring", 185, 500, QUEEN_ATTACK, "King safety"),
        ("King Danger Unsafe Checks", 148, 500, BISHOP_ATTACK, "King safety"),
        ("King Pawn Distance EG", 16, 64, KIWIPETE, "King safety"),
        ("Material Ours BishopPair BishopPair", 1438, 2048, BISHOP_ATTACK, "Imbalance"),
        ("Material Theirs Queen Pawn", 100, 2048, QUEEN_CHECK, "Imbalance"),
        ("Initiative Passed Pawns", 9, 64, PASSED_POSITION, "Initiative"),
        ("Space Divisor", 16, 64, KIWIPETE, "Space"),
        ("Endgame Push Edge A8", 100, 256, KXK, None),
        ("Endgame Push Corner D2", 5120, 0, KBNK, None),
        ("Endgame KPK Rank Bonus", 1, 16, KPK, None),
        ("Endgame Function KPK", "true", "false", KPK, None),
        ("Endgame Function KXK", "true", "false", KXK, None),
        ("Endgame Function KNNK", "true", "false", KNNK, None),
        ("Endgame Function KBNK", "true", "false", KBNK, None),
        ("Endgame Function KPKP", "true", "false", KPKP, None),
        ("Endgame Function KRPKR", "true", "false", KRPKR, None),
        ("Endgame Specialized Evaluation", "true", "false", KPK, None),
        ("Endgame Generic Scaling", "true", "false", SCALE, None),
    ]
    for name, default, changed, fen, marker in cases:
        before = eval_line(engine, fen, marker)
        set_option(engine, name, changed)
        after = eval_line(engine, fen, marker)
        assert before != after, (name, before, after)
        set_option(engine, name, default)
        assert eval_line(engine, fen, marker) == before, ("stale cache", name)


def wide_interpolation(engine):
    # With the group weight still at the default 100%, the unscaled bishop
    # penalty is large enough that 32-bit phase/scale multiplication overflows.
    options = [
        ("Eval Lazy", "false", "true"),
        ("Eval Bishop Pawns MG", 256, 3),
        ("Eval Bishop Pawns EG", 256, 7),
        ("Eval Bishop Blocked Base", 8, 1),
        ("Eval Bishop Blocked Factor", 8, 1),
        ("Endgame Generic Scaling", "false", "true"),
    ]
    for name, value, _ in options:
        set_option(engine, name, value)
    lines = engine.eval(WIDE_INTERPOLATION)
    score = float(lines[-1].split()[2])
    assert score < -100, lines[-1]  # Strong negative score is clamped, not wrapped positive.
    assert engine.search("position fen " + WIDE_INTERPOLATION, "nodes 3000", timeout=25)[-1].startswith("bestmove ")
    for name, _, default in options:
        set_option(engine, name, default)


def individual_search(engine):
    set_option(engine, "Tactical Opening Moves", 0)
    cases = [
        ("Search Razoring", "false", "true", LATE_START, 8),
        ("Search Futility", "false", "true", LATE_START, 6),
        ("Search Null Move", "false", "true", LATE_START, 6),
        ("Search ProbCut", "false", "true", LATE_KIWIPETE, 6),
        ("Search Move Count Pruning", "false", "true", LATE_START, 6),
        ("Search Countermove Pruning", "false", "true", LATE_START, 6),
        ("Search SEE Pruning", "false", "true", LATE_START, 6),
        ("Search LMR", "false", "true", LATE_START, 6),
        ("Search Internal Iterative Deepening", "false", "true", LATE_START, 6),
        ("Search Singular Extension", "false", "true", PASSED_POSITION, 6),
        ("Search Multi Cut", "false", "true", LATE_START, 6),
        ("Search Check Extension", "false", "true", LATE_START, 6),
        ("Search Passed Pawn Extension", "false", "true", PASSED_POSITION, 10),
        ("Search Last Capture Extension", "false", "true", CAPTURE_EXTENSION, 7),
        ("Search Castling Extension", "false", "true", LATE_KIWIPETE, 6),
        ("Search TT Cutoffs", "false", "true", LATE_START, 6),
        ("Search Aspiration Windows", "false", "true", LATE_START, 6),
        ("Search Dynamic Contempt", "false", "true", LATE_START, 6),
        ("Search Quiescence Checks", "false", "true", LATE_START, 6),
        ("Search LMR Percent", 0, 100, LATE_START, 6),
        ("Search Null Reduction Offset", 3, 0, LATE_START, 6),
        ("Search Razor Margin", 0, 531, LATE_START, 6),
        ("Search Q Futility Margin", 0, 154, LATE_START, 6),
        ("Order Capture MVV Multiplier", 0, 6, LATE_START, 6),
        ("Order Continuation 1", 0, 2, LATE_START, 6),
        ("Order Good Capture SEE", 0, 55, LATE_START, 6),
        ("History Bonus Linear", 0, 155, LATE_START, 6),
    ]
    preconditions = {
        "Search Internal Iterative Deepening": [("Search IID Depth", 2, 7), ("Search IID Reduction", 1, 7)],
        "Search Multi Cut": [("Search Singular Depth", 3, 6), ("Search Singular Margin", 8, 2)],
    }
    for name, changed, default, fen, depth in cases:
        for option, value, _ in preconditions.get(name, []):
            set_option(engine, option, value)
        position = "position fen " + fen
        before = snapshot(engine, position, depth)
        set_option(engine, name, changed)
        after = snapshot(engine, position, depth)
        assert before != after, (name, before, after)
        set_option(engine, name, default)
        # A parameter change itself must invalidate old search results.
        assert snapshot(engine, position, depth, cold=False) == before, name
        for option, _, value in preconditions.get(name, []):
            set_option(engine, option, value)
    set_option(engine, "Tactical Opening Moves", 22)


def extremes_and_threads(engine, declarations, directory):
    prefixes = ("Eval ", "Pawn ", "King ", "Mobility ", "Rook ", "Threat ",
                "Passed ", "Material ", "Endgame ", "Initiative ", "Space ",
                "Search ", "Order ", "History ", "Time ")
    # Historical declarations are a compatibility fixture, not publicly
    # advertised options. Preserve the broad boundary and old-profile tests.
    fixture = Path(__file__).resolve().parent / "fixtures" / "legacy-uci-options.txt"
    legacy = fixture.read_text(encoding="utf-8").splitlines()
    assert len(legacy) == 730
    spins, checks = {}, {}
    for line in legacy + declarations:
        match = re.fullmatch(r"option name (.+) type spin default (-?\d+) min (-?\d+) max (-?\d+)", line)
        if match and match.group(1).startswith(prefixes):
            spins[match.group(1)] = tuple(map(int, match.groups()[1:]))
        match = re.fullmatch(r"option name (.+) type check default (true|false)", line)
        if match and match.group(1).startswith(prefixes):
            checks[match.group(1)] = match.group(2)
    assert len(spins) > 550 and len(checks) >= 40, (len(spins), len(checks))
    set_option(engine, "Threads", 2)
    path = directory / "extremes.ini"
    for high in (False, True):
        desired = {name: str(hi if high else lo) for name, (_, lo, hi) in spins.items()}
        desired.update({name: "true" if high else "false" for name in checks})
        path.write_text(HEADER + "\n" + "".join(f"{n}={v}\n" for n, v in desired.items()), encoding="utf-8")
        set_option(engine, "Settings File", path)
        press(engine, "Load Settings")
        # More than 512 legacy input lines remain accepted. Unchanged hidden
        # factory values are implicit in a newly saved complete snapshot.
        press(engine, "Save Settings")
        saved = profile(path)
        assert len(saved) > 69
        for name, value in desired.items():
            default = str(spins[name][0]) if name in spins else checks[name]
            assert saved.get(name, default) == value, (name, value, saved.get(name), default)
        for fen in (KIWIPETE, FEATURE_POSITION, PASSED_POSITION, BISHOP_ATTACK,
                    LATE_START, KPK, KXK, KBNK, KPKP, CAPTURE_EXTENSION):
            assert engine.eval(fen)[-1].startswith("Total evaluation:")
        for fen in (LATE_START, PASSED_POSITION, CAPTURE_EXTENSION):
            lines = engine.search("position fen " + fen, "nodes 3000", timeout=25)
            assert lines[-1].split()[1] != "(none)", lines[-1]
    # Changing a deep coefficient during a search must stop all workers and
    # apply to the next search, including when a cache was populated before.
    engine.send("position fen " + KIWIPETE)
    engine.send("go infinite")
    time.sleep(0.05)
    engine.send("setoption name Pawn Isolated MG value 3")
    engine.until(lambda line: line.startswith("bestmove "), timeout=15)
    engine.ready()
    assert engine.search("position fen " + KIWIPETE, "nodes 3000", timeout=25)[-1].startswith("bestmove ")


def main(executable):
    engine, declarations = start(os.path.abspath(executable))
    try:
        set_option(engine, "Hash", 1)
        set_option(engine, "MultiPV", 1)
        individual_evaluation(engine)
        wide_interpolation(engine)
        individual_search(engine)
        with tempfile.TemporaryDirectory(prefix="stockfish-tuning-") as folder:
            extremes_and_threads(engine, declarations, Path(folder))
    finally:
        engine.close()
    print("Individual evaluation/search/endgame tuning, extremes, profiles and two threads: OK")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "./src/stockfish")
