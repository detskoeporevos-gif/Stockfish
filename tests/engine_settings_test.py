#!/usr/bin/env python3
"""Black-box UCI tests for parameter effects, search, and settings files.

Uses only the Python standard library and works on both Linux and Windows.
"""

import os
from pathlib import Path
import re
import sys
import tempfile
import time

from tactical_uci_test import Engine, asymmetry_from_eval, score_from_eval


START_BOARD = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 "
ASYMMETRY = "r1n4k/ppp5/8/8/8/8/PPP5/K2Q4 w - - 0 10"
KIWIPETE = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"
FEATURE_POSITION = "rnbqkb1r/1ppppp1p/p7/6pn/8/7P/PPPPPPP1/RNBQKBNR b KQkq - 0 5"
PASSED_POSITION = "2n5/7k/1pp2p1p/3P4/6P1/2P1P2R/r1P2K2/2B3N1 b - - 2 35"
QUEEN_ATTACK = "rnbqk2r/1pppppb1/p6p/6pQ/8/4P2P/PPPP1PP1/RNB1KBNR b KQkq - 0 7"
QUEEN_CHECK = "rnbqk2r/1ppp1pb1/p6p/8/4pQ2/4P2P/PPPP1PP1/RNB1KBNR b KQkq - 1 9"
KNIGHT_ATTACK = "1rbqkbnr/1p1p1ppp/8/pQp1p3/3nP1P1/P1P5/1P1P1P1P/RNB1KBNR b KQk - 1 7"
BISHOP_CHECK = "2bq4/nr1k1p2/2nb4/pp2p1B1/4P1P1/P1P5/RP2NK2/1N3B1R b - - 0 21"
BISHOP_ATTACK = "7R/4n3/8/1B6/1bP1k3/5b2/N1N5/6K1 b - - 3 49"
ROOK_ATTACK = "8/7k/1pp2r1p/4P3/6P1/2P5/2P1N3/2B3K1 b - - 0 43"
HEADER = "# Stockfish 11 Tactical settings v1"
HIDDEN_DEFAULTS = "# Stockfish 11 Tactical implicit hidden defaults v1"
ROOT = Path(__file__).resolve().parent.parent

# These are precisely the settings in the original 41-field Hyper-Tal profile.
PREVIOUS_STYLE = {
    "MultiPV", "Contempt", "Tactical Opening Moves", "Opening Futility",
    "Opening ProbCut", "Opening SEE Pruning", "Opening Move Pruning", "Tactical LMR Percent",
    "Search Futility", "Search ProbCut", "Search SEE Pruning", "Search Move Count Pruning",
    "Search Countermove Pruning", "Search LMR", "Search LMR Percent", "Search Razoring",
    "Search Quiescence Checks", "Search Check Extension", "Search Null Move", "SuperDepth",
    "SuperDepth Extra Reduction", "Eval Lazy", "Pawn Structure Weight", "Piece Activity Weight",
    "Mobility Weight", "Threats Weight", "Space Weight", "King Safety Weight",
    "King Danger MG Divisor", "King Danger No Queen", "King Danger Weak Ring",
    "King Danger Unsafe Checks", "King Attack Knight", "King Attack Bishop",
    "King Attack Rook", "King Attack Queen", "Asymmetry Bonus", "Opening Tempo",
    "Normal Tempo", "Initiative Both Flanks", "Initiative Base",
}
NEW_STYLE = {
    "Sacrifice Search", "Sacrifice Search Depth", "Sacrifice Minimum Loss",
    "Sacrifice King Radius", "Sacrifice Include Pawns", "Sacrifice Pruning Protection",
    "Sacrifice Depth Protection", "Sacrifice Move Ordering", "Sacrifice Check Extension",
    "Attack Coordination",
}
STANDARD = {
    "Debug Log File", "Contempt", "Analysis Contempt", "Threads", "Hash", "Clear Hash",
    "Ponder", "MultiPV", "Skill Level", "Move Overhead", "Minimum Thinking Time", "Slow Mover",
    "nodestime", "UCI_Chess960", "UCI_AnalyseMode", "UCI_LimitStrength", "UCI_Elo",
    "SyzygyPath", "SyzygyProbeDepth", "Syzygy50MoveRule", "SyzygyProbeLimit",
    "Settings File", "Save Settings", "Load Settings",
}


def start(executable, cwd=None):
    engine = Engine(executable, cwd=cwd)
    engine.send("uci")
    options = engine.until(lambda line: line == "uciok")
    engine.ready()
    return engine, options


def set_option(engine, name, value):
    engine.send(f"setoption name {name} value {value}")
    engine.ready()


def press(engine, name, success=True):
    engine.send(f"setoption name {name}")
    prefix = "info string Settings "
    lines = engine.until(lambda line: line.startswith(prefix), timeout=15)
    text = lines[-1]
    assert (" failed:" not in text) == success, text
    engine.ready()
    return text


def term(engine, fen, marker):
    return next(line for line in engine.eval(fen) if marker + " |" in line)


def snapshot(engine, position="position startpos", depth=7, cold=True):
    if cold:
        engine.send("ucinewgame")
    lines = engine.search(position, f"depth {depth}", timeout=30)
    info = next(line for line in reversed(lines) if line.startswith(f"info depth {depth} "))
    score = re.search(r"\bscore (?:cp|mate) -?\d+", info).group(0)
    nodes = int(re.search(r"\bnodes (\d+)", info).group(1))
    return lines[-1], score, nodes


def profile(path):
    lines = path.read_text(encoding="utf-8").splitlines()
    assert lines[0] == HEADER, lines[:2]
    return dict(line.split("=", 1) for line in lines[1:] if line and not line.startswith("#"))


def test_option_declarations(lines):
    names = [line[len("option name "):].split(" type ", 1)[0]
             for line in lines if line.startswith("option name ")]
    assert len(PREVIOUS_STYLE) == 41 and len(NEW_STYLE) == 10
    assert len(names) == 73 and len(set(names)) == len(names)
    assert set(names) == PREVIOUS_STYLE | NEW_STYLE | STANDARD, set(names) ^ (PREVIOUS_STYLE | NEW_STYLE | STANDARD)
    # The ordinary Stockfish 11 profile only names the styles it changes;
    # everything else keeps the value the engine has by itself. The engine
    # keeps a few of its own options to itself, so the profile may name
    # more than the engine announces.
    assert set(profile(ROOT / "stockfish-classic.ini")) <= PREVIOUS_STYLE | NEW_STYLE | STANDARD | {
        "Initiative Weight", "Passed Pawns Weight"}
    assert {"Pawn Isolated MG", "Endgame Function KPK", "King Danger EG Divisor"}.isdisjoint(names)
    expected = {
        "Tactical Opening Moves": (22, 0, 100), "Tactical LMR Percent": (0, 0, 50),
        "Opening Tempo": (40, -100, 100), "Normal Tempo": (28, -100, 100),
        "Asymmetry Bonus": (50, 0, 200), "King Danger MG Divisor": (3200, 1000, 10000),
        "King Attack Knight": (81, 0, 200), "King Attack Bishop": (52, 0, 200),
        "King Attack Rook": (44, 0, 200), "King Attack Queen": (10, 0, 200),
        "Pawn Structure Weight": (100, 0, 200), "Piece Activity Weight": (100, 0, 200),
        "Mobility Weight": (100, 0, 200), "King Safety Weight": (100, 0, 200),
        "Threats Weight": (100, 0, 200), "Space Weight": (100, 0, 200),
        "Sacrifice Search Depth": (6, 1, 12), "Sacrifice Minimum Loss": (32, 0, 1024),
        "Sacrifice King Radius": (4, 0, 7), "Sacrifice Depth Protection": (100, 0, 100),
        "Sacrifice Move Ordering": (4000, 0, 20000), "Attack Coordination": (0, 0, 32),
    }
    for name, (default, minimum, maximum) in expected.items():
        wanted = f"option name {name} type spin default {default} min {minimum} max {maximum}"
        assert wanted in lines, wanted
    for name in ("Opening Futility", "Opening ProbCut", "Opening SEE Pruning", "Opening Move Pruning",
                 "Sacrifice Search", "Sacrifice Check Extension"):
        assert f"option name {name} type check default false" in lines, name
    for name in ("Sacrifice Include Pawns", "Sacrifice Pruning Protection"):
        assert f"option name {name} type check default true" in lines, name
    assert "option name Save Settings type button" in lines
    assert "option name Load Settings type button" in lines
    assert "option name Settings File type string default stockfish-setting.ini" in lines


def test_eval_parameters(engine):
    cases = [
        ("Pawn Structure Weight", 100, 0, FEATURE_POSITION, "Pawns"),
        ("Piece Activity Weight", 100, 0, FEATURE_POSITION, "Knights"),
        ("Mobility Weight", 100, 0, FEATURE_POSITION, "Mobility"),
        ("King Safety Weight", 100, 0, FEATURE_POSITION, "King safety"),
        ("Threats Weight", 100, 0, FEATURE_POSITION, "Threats"),
        ("Passed Pawns Weight", 100, 0, PASSED_POSITION, "Passed"),
        ("Space Weight", 100, 0, FEATURE_POSITION, "Space"),
        ("Initiative Weight", 100, 0, FEATURE_POSITION, "Initiative"),
        ("King Danger MG Divisor", 3200, 1000, QUEEN_ATTACK, "King safety"),
        ("King Danger EG Divisor", 16, 4, QUEEN_ATTACK, "King safety"),
        ("King Attack Knight", 81, 200, KNIGHT_ATTACK, "King safety"),
        ("King Attack Bishop", 52, 200, BISHOP_ATTACK, "King safety"),
        ("King Attack Rook", 44, 200, ROOK_ATTACK, "King safety"),
        ("King Attack Queen", 10, 200, QUEEN_ATTACK, "King safety"),
        ("King Safe Check Knight", 790, 0, KNIGHT_ATTACK, "King safety"),
        ("King Safe Check Bishop", 635, 0, BISHOP_CHECK, "King safety"),
        ("King Safe Check Rook", 1080, 0, PASSED_POSITION, "King safety"),
        ("King Safe Check Queen", 780, 0, QUEEN_CHECK, "King safety"),
    ]
    for name, default, changed, fen, marker in cases:
        before = term(engine, fen, marker)
        set_option(engine, name, changed)
        after = term(engine, fen, marker)
        assert before != after, (name, before, after)
        set_option(engine, name, default)
        assert term(engine, fen, marker) == before, name

    # The material hash has already been populated, so this also catches a
    # stale configurable bonus accidentally stored in that cache.
    assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == (0.23, 0.23)
    set_option(engine, "Asymmetry Bonus", 0)
    assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == (0.0, 0.0)
    set_option(engine, "Asymmetry Bonus", 200)
    assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == (0.94, 0.94)
    set_option(engine, "Asymmetry Bonus", 50)

    set_option(engine, "Opening Tempo", 90)
    set_option(engine, "Normal Tempo", 10)
    set_option(engine, "Tactical Opening Moves", 30)
    assert score_from_eval(engine.eval(START_BOARD + "1")) == 0.42
    assert score_from_eval(engine.eval(START_BOARD + "23")) == 0.42
    assert score_from_eval(engine.eval(START_BOARD + "31")) == 0.05
    set_option(engine, "Tactical Opening Moves", 0)
    assert score_from_eval(engine.eval(START_BOARD + "1")) == 0.05
    set_option(engine, "Tactical Opening Moves", 100)
    assert score_from_eval(engine.eval(START_BOARD + "100")) == 0.42
    assert score_from_eval(engine.eval(START_BOARD + "101")) == 0.05
    set_option(engine, "Tactical Opening Moves", 22)
    set_option(engine, "Opening Tempo", 40)
    set_option(engine, "Normal Tempo", 28)


def test_search_parameters(engine):
    base = snapshot(engine)
    for name, value, default in (
        ("Opening Futility", "true", "false"),
        ("Opening ProbCut", "true", "false"),
        ("Opening SEE Pruning", "true", "false"),
        ("Opening Move Pruning", "true", "false"),
        ("Tactical LMR Percent", "50", "0"),
        ("Tactical Opening Moves", "0", "22"),
    ):
        set_option(engine, name, value)
        changed = snapshot(engine)
        assert changed != base, (name, base, changed)
        set_option(engine, name, default)
        # No ucinewgame here: the option callback itself must clear TT/history.
        assert snapshot(engine, cold=False) == base, name

    position = "position fen " + KIWIPETE
    base_eval_search = snapshot(engine, position, depth=4)
    set_option(engine, "King Safety Weight", 0)
    assert snapshot(engine, position, depth=4) != base_eval_search
    set_option(engine, "King Safety Weight", 100)
    assert snapshot(engine, position, depth=4, cold=False) == base_eval_search

    # Malformed numeric values, decimals, infinities, and out-of-range values
    # must not crash, apply a partial number, or alter the current setting.
    safety = term(engine, QUEEN_ATTACK, "King safety")
    for invalid in ("garbage", "nan", "1000.5", "1e99", "0", "10001", "999999999999999999999999999"):
        engine.send("setoption name King Danger MG Divisor value " + invalid)
        lines = engine.until(lambda line: line.startswith("info string Invalid value"))
        assert "King Danger MG Divisor" in lines[-1], lines[-1]
        assert term(engine, QUEEN_ATTACK, "King safety") == safety


def test_persistence(executable, directory):
    unicode_directory = directory / "настройки ♞"
    unicode_directory.mkdir()
    path = unicode_directory / "мой profile = 1.ini"
    second = directory / "round trip.ini"
    fresh = directory / "factory.ini"
    engine, _ = start(executable, cwd=str(directory))
    try:
        set_option(engine, "Settings File", fresh)
        press(engine, "Save Settings")
        factory = profile(fresh)
        assert len(factory) == 69, len(factory)
        assert HIDDEN_DEFAULTS in fresh.read_text(encoding="utf-8").splitlines()
        assert "Pawn Isolated MG" not in factory
        # A saved snapshot resets unlisted hidden fields, but a normal partial
        # profile does not. Invalid marked snapshots must have no side effects.
        set_option(engine, "Pawn Isolated MG", 64)
        partial = directory / "partial.ini"
        partial.write_text(HEADER + "\nContempt=31\n", encoding="utf-8")
        set_option(engine, "Settings File", partial)
        press(engine, "Load Settings")
        set_option(engine, "Settings File", second)
        press(engine, "Save Settings")
        assert profile(second)["Pawn Isolated MG"] == "64"
        partial.write_text(HEADER + "\n" + HIDDEN_DEFAULTS + "\nUnknown Option=1\n", encoding="utf-8")
        set_option(engine, "Settings File", partial)
        press(engine, "Load Settings", success=False)
        set_option(engine, "Settings File", second)
        press(engine, "Save Settings")
        assert profile(second)["Pawn Isolated MG"] == "64"
        set_option(engine, "Settings File", fresh)
        press(engine, "Load Settings")
        set_option(engine, "Settings File", second)
        press(engine, "Save Settings")
        assert profile(second) == factory

        # Log destinations can be switched and an invalid one must not kill the
        # engine when a profile from a different machine is loaded.
        first_log, second_log = directory / "first.log", directory / "second.log"
        set_option(engine, "Debug Log File", first_log)
        set_option(engine, "Debug Log File", second_log)
        set_option(engine, "Debug Log File", "")
        assert first_log.exists() and second_log.exists()
        set_option(engine, "Debug Log File", directory / "missing folder" / "bad.log")
        set_option(engine, "Debug Log File", "")

        set_option(engine, "Settings File", path)
        settings = {
            "Threads": 2, "Hash": 4, "MultiPV": 3, "Contempt": 35,
            "Analysis Contempt": "White", "SuperDepth": "true",
            "Tactical Opening Moves": 30, "Opening Futility": "true",
            "Opening ProbCut": "true", "Opening SEE Pruning": "true",
            "Opening Move Pruning": "true", "Tactical LMR Percent": 50,
            "Opening Tempo": 73, "Normal Tempo": 17, "Asymmetry Bonus": 75,
            "King Danger MG Divisor": 2500, "King Danger EG Divisor": 20,
            "King Attack Knight": 145, "King Safe Check Knight": 1300,
            "Pawn Structure Weight": 130, "Mobility Weight": 70,
            "Threats Weight": 110, "Initiative Weight": 80,
            "Pawn Isolated MG": 64, "Mobility Knight 3 MG": -10,
            "King Shelter File B Rank 2": 200,
            "Material Ours BishopPair BishopPair": 1000,
            "Endgame Push Edge A8": 140, "Endgame Function KRKP": "false",
            "Search Null Move": "false", "Search LMR Percent": 80,
            "Time Move Horizon": 35,
            "Sacrifice Search": "true", "Sacrifice Search Depth": 3,
            "Sacrifice Minimum Loss": 50, "Sacrifice King Radius": 3,
            "Sacrifice Include Pawns": "false", "Sacrifice Pruning Protection": "true",
            "Sacrifice Depth Protection": 80, "Sacrifice Move Ordering": 7000,
            "Sacrifice Check Extension": "true", "Attack Coordination": 15,
        }
        for name, value in settings.items():
            set_option(engine, name, value)
        press(engine, "Save Settings")
        first = profile(path)
        assert 69 < len(first) < 100, "visible settings plus changed legacy values only"
        assert HIDDEN_DEFAULTS in path.read_text(encoding="utf-8").splitlines()
        for name, value in settings.items():
            assert first[name] == str(value), (name, first[name], value)
        assert "Settings File" not in first and "Save Settings" not in first and "Clear Hash" not in first

        # Replace an existing file too (in particular on native Windows).
        set_option(engine, "Contempt", 36)
        press(engine, "Save Settings")
        saved = profile(path)
        assert saved["Contempt"] == "36"
        assert not list(directory.rglob("*.tmp.*")), list(directory.iterdir())
    finally:
        engine.close()

    # An existing default-named file must not be read implicitly on startup.
    default_profile = directory / "stockfish-setting.ini"
    default_profile.write_text(HEADER + "\nOpening Tempo=99\n", encoding="utf-8")
    engine, _ = start(executable, cwd=str(directory))
    try:
        assert score_from_eval(engine.eval(START_BOARD + "1")) == 0.19

        set_option(engine, "Settings File", path)
        engine.send("position startpos")
        engine.send("go infinite")
        time.sleep(0.1)
        engine.send("setoption name Load Settings")
        lines = engine.until(lambda line: line.startswith("info string Settings loaded"), timeout=15)
        assert any(line.startswith("bestmove ") for line in lines), lines[-10:]
        engine.ready()

        # Loading changed Threads. The already-set position must now point to
        # the new main thread even before a new 'position' command arrives.
        engine.send("eval")
        eval_lines = engine.until(lambda line: line.startswith("Total evaluation:"))
        assert score_from_eval(eval_lines) == 0.34, eval_lines[-1]
        set_option(engine, "Settings File", second)
        press(engine, "Save Settings")
        assert profile(second) == saved

        # After reloading a two-thread profile, changing an evaluation option
        # during a live search must stop it and leave the engine usable.
        engine.send("position startpos")
        engine.send("go infinite")
        time.sleep(0.1)
        engine.send("setoption name King Danger MG Divisor value 3000")
        engine.until(lambda line: line.startswith("bestmove "), timeout=10)
        engine.ready()
        lines = engine.search("position startpos", "nodes 5000", timeout=15)
        assert lines[-1].split()[1] != "(none)", lines[-1]

        bad = directory / "invalid.ini"
        before = asymmetry_from_eval(engine.eval(ASYMMETRY))
        for body in (
            "Asymmetry Bonus=0\nOpening Tempo=not-a-number\n",
            "Asymmetry Bonus=0\nUnknown Option=1\n",
            "Asymmetry Bonus=0\nasymmetry bonus=2\n",
            "Asymmetry Bonus=0\nSave Settings=\n",
            "Asymmetry Bonus=0\nSettings File=other.ini\n",
            "Asymmetry Bonus=0\nKing Danger MG Divisor=0\n",
            "Asymmetry Bonus=0\nnot-an-assignment\n",
        ):
            bad.write_text(HEADER + "\n" + body, encoding="utf-8")
            set_option(engine, "Settings File", bad)
            press(engine, "Load Settings", success=False)
            assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == before, body
        bad.write_text("not the right header\nAsymmetry Bonus=0\n", encoding="utf-8")
        press(engine, "Load Settings", success=False)
        assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == before
        bad.write_bytes((HEADER + "\n").encode() + b"x" * (2 * 1024 * 1024 + 1))
        press(engine, "Load Settings", success=False)
        assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == before

        # Human-edited partial profiles and Windows CRLF are supported.
        bad.write_bytes((HEADER + "\r\nAsymmetry Bonus=90\r\n").encode())
        press(engine, "Load Settings")
        assert asymmetry_from_eval(engine.eval(ASYMMETRY)) == (0.42, 0.42)

        missing = directory / "missing folder" / "settings.ini"
        set_option(engine, "Settings File", missing)
        press(engine, "Load Settings", success=False)
        press(engine, "Save Settings", success=False)
        assert not missing.exists()

        existing_dir = directory / "not a file"
        existing_dir.mkdir()
        set_option(engine, "Settings File", existing_dir)
        press(engine, "Save Settings", success=False)
        assert existing_dir.is_dir() and not list(directory.rglob("*.tmp.*"))
    finally:
        engine.close()


def test_bundled_profiles(executable, directory):
    current = profile(ROOT / "stockfish-classic.ini")
    legacy = profile(ROOT / "stockfish-setting-full.ini")
    # The ordinary Stockfish 11 profile sets the styles the engine knows and
    # leaves the rest alone; the old full file sets every value of its day.
    assert set(current) <= PREVIOUS_STYLE | NEW_STYLE | {
        "Initiative Weight", "Passed Pawns Weight"}
    assert len(current) == 32 and len(legacy) == 726
    assert NEW_STYLE.isdisjoint(legacy)
    # The plain profile is the plain one: the tactical changes of the fork
    # are off and the weights of the evaluation are the stock ones.
    assert current["SuperDepth"] == "false"
    assert current["Tactical Opening Moves"] == "0"
    assert current["Contempt"] == "0"
    assert current["Pawn Structure Weight"] == "100"
    assert current["Piece Activity Weight"] == "100"
    assert current["Mobility Weight"] == "100"
    assert current["King Safety Weight"] == "100"
    assert current["Threats Weight"] == "100"
    assert current["Space Weight"] == "100"

    engine, _ = start(executable, cwd=str(directory))
    try:
        set_option(engine, "Threads", 2)
        set_option(engine, "Hash", 4)
        set_option(engine, "Settings File", ROOT / "stockfish-classic.ini")
        press(engine, "Load Settings")
        copy = directory / "current-snapshot.ini"
        set_option(engine, "Settings File", copy)
        press(engine, "Save Settings")
        saved = profile(copy)
        assert len(saved) == 69
        # The engine keeps a couple of its own options to itself, so the
        # snapshot names fewer values than the profile asked for.
        hidden = {"Passed Pawns Weight", "Initiative Weight"}
        assert all(saved[name] == value for name, value in current.items()
                   if name not in hidden)
        assert saved["Threads"] == "2" and saved["Hash"] == "4"

        # Historical queen offer, including after the new profile's opening
        # boundary. The perft move list is an independent legality check.
        board = "r1bk2nr/p2p1pNp/n2B4/1p1NP2P/6P1/3P1Q2/P1P1K3/q5b1 w - - 1 "
        for fullmove in ("22", "40"):
            position = "position fen " + board + fullmove
            engine.send(position)
            engine.send("go perft 1")
            lines = engine.until(lambda line: line.startswith("Nodes searched:"))
            legal = {line.split(":", 1)[0] for line in lines if re.match(r"^[a-h][1-8][a-h][1-8][qrbn]?:", line)}
            assert "f3f6" in legal
            result = engine.search(position, "depth 5", timeout=30)
            assert result[-1].split()[1] == "f3f6", (fullmove, result[-1])
            assert any("score mate 2" in line and "pv f3f6" in line for line in result), result[-8:]
    finally:
        engine.close()

    engine, _ = start(executable, cwd=str(directory))
    try:
        set_option(engine, "Settings File", ROOT / "stockfish-setting-full.ini")
        press(engine, "Load Settings")
        set_option(engine, "Settings File", directory / "legacy-snapshot.ini")
        press(engine, "Save Settings")
        restored = profile(directory / "legacy-snapshot.ini")
        assert len(restored) == 69
        assert all(restored[name] == legacy[name] for name in PREVIOUS_STYLE)
        assert restored["Sacrifice Search"] == "false" and restored["Attack Coordination"] == "0"
        assert restored["Threads"] == "1" and restored["Hash"] == "16"
    finally:
        engine.close()


def main(executable):
    executable = os.path.abspath(executable)
    engine, lines = start(executable)
    try:
        test_option_declarations(lines)
        set_option(engine, "Hash", 1)
        set_option(engine, "MultiPV", 1)
        test_eval_parameters(engine)
        test_search_parameters(engine)
    finally:
        engine.close()
    with tempfile.TemporaryDirectory(prefix="sf settings ") as folder:
        directory = Path(folder)
        test_persistence(executable, directory)
        test_bundled_profiles(executable, directory)
    print("UCI settings, evaluation/search effects, bundled profiles, concurrency and save/load: OK")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "./src/stockfish")
