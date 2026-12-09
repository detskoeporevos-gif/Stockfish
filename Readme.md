## Overview

[![Build Status](https://travis-ci.org/official-stockfish/Stockfish.svg?branch=master)](https://travis-ci.org/official-stockfish/Stockfish)
[![Build Status](https://ci.appveyor.com/api/projects/status/github/official-stockfish/Stockfish?branch=master&svg=true)](https://ci.appveyor.com/project/mcostalba/stockfish/branch/master)

[Stockfish](https://stockfishchess.org) is a free, powerful UCI chess engine
derived from Glaurung 2.1. It is not a complete chess program and requires a
UCI-compatible GUI (e.g. XBoard with PolyGlot, Scid, Cute Chess, eboard, Arena,
Sigma Chess, Shredder, Chess Partner or Fritz) in order to be used comfortably.
Read the documentation for your GUI of choice for information about how to use
Stockfish with it.


## Browser / WebAssembly

This fork also includes a local browser prototype for PGN/FEN analysis and a
multithreaded WebAssembly build of the same modified engine. Its interactive
board uses Lichess's GPL-3.0-or-later [Chessground](https://github.com/lichess-org/chessground),
with chess.js for rules and Stockfish 11 Tactical for calculation. Its
Lichess-inspired analysis layout automatically evaluates each selected position;
users can explore variations, compare moves and save reports. Explanations are
conservative and fact-based, not a full Chess.com-style coach. The app is not
affiliated with Lichess. Build, hosting, licenses, privacy, UCI, profiles and limitations
are documented in [Russian](docs/wasm.ru.md).

## Tactical-analysis variant

This checkout is a modified Stockfish 11 HCE build (2026-11-29), not the
unmodified official release. It reports `Stockfish 11 Tactical` over UCI.

* By default, before game ply 44 (the start of move 23), child, parent and quiescence
  futility pruning, ProbCut and SEE pruning are disabled. Move-count and
  history-based shallow pruning are also disabled in this interval. The
  position's **current** game ply is used inside the search, not just the
  root position: a line that reaches ply 44 uses the normal rules again.
  The fullmove number supplied in the FEN therefore matters.
* In the same interval, a move with negative destination-square SEE is
  searched without LMR; promotions, en passant and castling are protected
  conservatively because the original SEE treats special moves as neutral.
  SEE cannot identify all sacrifices, such as a move that exposes a different
  piece. Razoring, null-move pruning, transposition cutoffs, quiescence move
  selection and other selective search mechanisms still apply. This is not
  an exhaustive search or a guarantee that a sacrifice is correct.
* By default, a 50-unit material style bonus favors the root player when the unmatched
  material is queen versus rook plus minor, or rook versus two minors. This
  is a subjective preference, not a claim about objective evaluation. It is
  scaled normally by game phase and endgame factors. `eval` treats the side
  to move as the root side for displaying the Asymmetry term.
* By default, the middlegame king-danger divisor is 3200; tempo is 40 before ply 44 and
  28 afterwards. Piece values and piece-square tables are unchanged. MultiPV
  defaults to 4 and Contempt to 24. Set `MultiPV` to 1 to search a single
  line more deeply within a fixed time.

The less selective search can be dramatically slower at a fixed depth; a
higher nominal search depth from the unmodified engine is not directly
comparable. The old official benchmark signature no longer applies. Routine
signature and profile-build checks use `bench 16 1 6`, with the expected
signature in `tests/bench_signature.txt`; an unqualified `bench` still uses
the original depth 13 and can take much longer.

### Experimental SuperDepth

`SuperDepth` is a UCI check option and is **off by default**. For example:

```
setoption name SuperDepth value true
setoption name MultiPV value 4
```

Before the configurable tactical-opening boundary (by default game ply 44),
it adds one extra ply of late-move reduction by default to eligible late moves that
neither give check nor evade check. `SuperDepth Extra Reduction` adjusts the
amount; the move-count threshold is hidden and defaults to 3. It also protects
quiet moves that uncover an enemy sliding attack on a friendly rook or queen. The protection for
negative-SEE and special moves remains in place. By default protected moves
receive no LMR; `Tactical LMR Percent` can allow up to half a normal reduction. No number is added to the UCI depth: the engine reports its
normal iterative-deepening depth. Some branches are searched more selectively,
so the result is not equivalent to a full-width search at that depth. The
protection detects only one type of discovered attack, not every sacrifice.

This is an experiment, not a proven strength improvement. Small tests showed
mixed tactical and match results, including a negative tendency at the default
MultiPV=4; see `experiments/superdepth/README.md`. Set `SuperDepth` to `false`
to use the original tactical policy. Setting this option clears hash and search
history and stops an active search. For more time per single line, you can set
`MultiPV` to 1 instead; that also changes the number of displayed variations.
`Skill Level` and `UCI_LimitStrength` deliberately weaken play, and their old
Elo calibration is not a measured rating for this modified build.

### Adjustable engine parameters and profiles

The engine announces **73 UCI options**: the original 41 Hyper-Tal profile
settings, 10 new experimental settings, and 22 additional standard/service
controls. Exact names, defaults and ranges are in [the catalog](docs/engine-options.ru.md).
Hundreds of previous fine-grained controls are hidden from the UCI list but
remain available for compatibility with legacy profiles. On a fresh engine
they retain their factory values. Existing piece values and PSQT are unchanged.

The new `Sacrifice Search` family can protect selected negative-SEE moves from
some pruning and LMR, order quiet candidates and optionally extend checking
offers. It operates at a configurable remaining depth in all phases, not only
the opening. `Attack Coordination` adds a bounded, symmetric king-ring
coordination term to HCE. Both features are disabled at factory defaults; the
bundled profile enables them. SEE is only a heuristic: this neither proves a
sacrifice sound nor guarantees all sacrifices will be searched. Non-default
settings are experiments, not a proven Elo gain.

The root-level `stockfish-setting.ini` is a partial 51-field Hyper-Tal profile;
it leaves `Threads`, `Hash` and paths untouched. Set `Settings File` to its path
and press `Load Settings`; profiles are **not** loaded automatically. The old
`stockfish-setting-full.ini` is retained only for compatibility and does not
contain the ten new settings. `Save Settings` writes the current visible values
and any modified hidden values; a marker restores omitted hidden defaults when
reloading a saved snapshot. Saving to the preset path overwrites it. Profiles
can include paths such as the debug log and Syzygy path, so load only trusted
files. A UCI GUI may retain and later reapply its own values; declarations show
factory defaults, not the contents of a loaded profile.

See [the full Russian settings and save/load guide](docs/engine-settings.ru.md),
[the source-based comparison with other engines](docs/engine-research.ru.md),
and [the default-equivalence and speed checks](docs/performance-settings.ru.md).

Run the tactical-policy and UCI regression tests on a 64-bit Unix build:

```
./tests/tactical_style.sh
```

### Windows x64 executable

The GitHub Actions workflow builds a generic 64-bit Windows executable on each
branch push and runs the UCI regression tests. Download the
`stockfish-11-tactical-windows-x64` artifact from the successful run's Actions
page. The archive contains the `.exe`, its SHA-256 checksum, the license and a
snapshot of the corresponding source, the two profile files, and the Russian
settings and research guides in `docs/`. The executable is a UCI engine, not a standalone graphical
chess program.

To build the same executable locally with Visual Studio and CMake:

```
cmake -S . -B build -A x64 -DSTOCKFISH_BUILD_TESTS=ON
cmake --build build --config Release --parallel
build/Release/stockfish_tuning_test.exe
build/Release/stockfish_policy_test.exe
python tests/tactical_uci_test.py build/Release/stockfish.exe
python tests/engine_settings_test.py build/Release/stockfish.exe
python tests/custom_style_test.py build/Release/stockfish.exe
python tests/tuning_uci_test.py build/Release/stockfish.exe
python tools/export_uci_options.py build/Release/stockfish.exe docs/engine-options.ru.md --check
```


## Files

This distribution of Stockfish consists of the following files:

  * Readme.md, the file you are currently reading.

  * Copying.txt, a text file containing the GNU General Public License version 3.

  * src, a subdirectory containing the full source code, including a Makefile
    that can be used to compile Stockfish on Unix-like systems.


## UCI parameters

Selected standard UCI options are described below; see the [catalog](docs/engine-options.ru.md)
for the complete list of options visible in this variant.

  * #### Debug Log File
    Write all communication to and from the engine into a text file.

  * #### Contempt
    A positive value for contempt favors middle game positions and avoids draws.

  * #### Analysis Contempt
    By default, contempt is set to prefer the side to move. Set this option to "White"
    or "Black" to analyse with contempt for that side, or "Off" to disable contempt.

  * #### Threads
    The number of CPU threads used for searching a position. For best performance, set
    this equal to the number of CPU cores available.

  * #### Hash
    The size of the hash table in MB.

  * #### Clear Hash
    Clear the hash table.

  * #### Ponder
    Let Stockfish ponder its next move while the opponent is thinking.

  * #### MultiPV
    Output the N best lines (principal variations, PVs) when searching.
    This variant defaults to 4; set it to 1 for best performance.

  * #### SuperDepth
    Experimental selective opening search; defaults to false. It can increase
    reported depth without a proven increase in strength. See the experiment
    notes above for tactical limitations and how to compare both modes.

  * #### Skill Level
    Lower the Skill Level in order to make Stockfish play weaker (see also UCI_LimitStrength).
    Internally, MultiPV is enabled, and with a certain probability depending on the Skill Level a
    weaker move will be played.

  * #### UCI_LimitStrength
    Enable weaker play aiming for an Elo rating as set by UCI_Elo. This option overrides Skill Level.

  * #### UCI_Elo
    If enabled by UCI_LimitStrength, aim for an engine strength of the given Elo.
    This Elo rating has been calibrated at a time control of 60s+0.6s and anchored to CCRL 40/4.

  * #### Move Overhead
    Assume a time delay of x ms due to network and GUI overheads. This is useful to
    avoid losses on time in those cases.

  * #### Minimum Thinking Time
    Search for at least x ms per move.

  * #### Slow Mover
    Lower values will make Stockfish take less time in games, higher values will
    make it think longer.

  * #### nodestime
    Tells the engine to use nodes searched instead of wall time to account for
    elapsed time. Useful for engine testing.

  * #### UCI_Chess960
    An option handled by your GUI. If true, Stockfish will play Chess960.

  * #### UCI_AnalyseMode
    An option handled by your GUI.

  * #### SyzygyPath
    Path to the folders/directories storing the Syzygy tablebase files. Multiple
    directories are to be separated by ";" on Windows and by ":" on Unix-based
    operating systems. Do not use spaces around the ";" or ":".

    Example: `C:\tablebases\wdl345;C:\tablebases\wdl6;D:\tablebases\dtz345;D:\tablebases\dtz6`

    It is recommended to store .rtbw files on an SSD. There is no loss in storing
    the .rtbz files on a regular HD. It is recommended to verify all md5 checksums
    of the downloaded tablebase files (`md5sum -c checksum.md5`) as corruption will
    lead to engine crashes.

  * #### SyzygyProbeDepth
    Minimum remaining search depth for which a position is probed. Set this option
    to a higher value to probe less agressively if you experience too much slowdown
    (in terms of nps) due to TB probing.

  * #### Syzygy50MoveRule
    Disable to let fifty-move rule draws detected by Syzygy tablebase probes count
    as wins or losses. This is useful for ICCF correspondence games.

  * #### SyzygyProbeLimit
    Limit Syzygy tablebase probing to positions with at most this many pieces left
    (including kings and pawns).


## What to expect from Syzygybases?

If the engine is searching a position that is not in the tablebases (e.g.
a position with 8 pieces), it will access the tablebases during the search.
If the engine reports a very large score (typically 153.xx), this means
that it has found a winning line into a tablebase position.

If the engine is given a position to search that is in the tablebases, it
will use the tablebases at the beginning of the search to preselect all
good moves, i.e. all moves that preserve the win or preserve the draw while
taking into account the 50-move rule.
It will then perform a search only on those moves. **The engine will not move
immediately**, unless there is only a single good move. **The engine likely
will not report a mate score even if the position is known to be won.**

It is therefore clear that this behaviour is not identical to what one might
be used to with Nalimov tablebases. There are technical reasons for this
difference, the main technical reason being that Nalimov tablebases use the
DTM metric (distance-to-mate), while Syzygybases use a variation of the
DTZ metric (distance-to-zero, zero meaning any move that resets the 50-move
counter). This special metric is one of the reasons that Syzygybases are
more compact than Nalimov tablebases, while still storing all information
needed for optimal play and in addition being able to take into account
the 50-move rule.


## Compiling Stockfish yourself from the sources

On Unix-like systems, it should be possible to compile Stockfish
directly from the source code with the included Makefile.

Stockfish has support for 32 or 64-bit CPUs, the hardware POPCNT
instruction, big-endian machines such as Power PC, and other platforms.

In general it is recommended to run `make help` to see a list of make
targets with corresponding descriptions. When not using the Makefile to
compile (for instance with Microsoft MSVC) you need to manually
set/unset some switches in the compiler command line; see file *types.h*
for a quick reference.

When reporting an issue or a bug, please tell us which version and
compiler you used to create your executable. These informations can
be found by typing the following commands in a console:

```
    ./stockfish
    compiler
```

## Understanding the code base and participating in the project

Stockfish's improvement over the last couple of years has been a great
community effort. There are a few ways to help contribute to its growth.

### Donating hardware

Improving Stockfish requires a massive amount of testing. You can donate
your hardware resources by installing the [Fishtest Worker](https://github.com/glinscott/fishtest/wiki/Running-the-worker:-overview)
and view the current tests on [Fishtest](https://tests.stockfishchess.org/tests).

### Improving the code

If you want to help improve the code, there are several valuable resources:

* [In this wiki,](https://www.chessprogramming.org) many techniques used in
Stockfish are explained with a lot of background information.

* [The section on Stockfish](https://www.chessprogramming.org/Stockfish)
describes many features and techniques used by Stockfish. However, it is
generic rather than being focused on Stockfish's precise implementation.
Nevertheless, a helpful resource.

* The latest source can always be found on [GitHub](https://github.com/official-stockfish/Stockfish).
Discussions about Stockfish take place in the [FishCooking](https://groups.google.com/forum/#!forum/fishcooking)
group and engine testing is done on [Fishtest](https://tests.stockfishchess.org/tests).
If you want to help improve Stockfish, please read this [guideline](https://github.com/glinscott/fishtest/wiki/Creating-my-first-test)
first, where the basics of Stockfish development are explained.


## Terms of use

Stockfish is free, and distributed under the **GNU General Public License version 3**
(GPL v3). Essentially, this means that you are free to do almost exactly
what you want with the program, including distributing it among your
friends, making it available for download from your web site, selling
it (either by itself or as part of some bigger software package), or
using it as the starting point for a software project of your own.

The only real limitation is that whenever you distribute Stockfish in
some way, you must always include the full source code, or a pointer
to where the source code can be found. If you make any changes to the
source code, these changes must also be made available under the GPL.

For full details, read the copy of the GPL v3 found in the file named
*Copying.txt*.
