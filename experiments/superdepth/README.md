# SuperDepth experiment

## What changed

`SuperDepth` is an **optional, default-off** UCI check option. The measurements
below used the defaults (opening boundary 44 plies, minimum move 3, extra
reduction 1); these are now configurable in engine settings. With the defaults,
and only at search nodes whose current game ply is below 44, the engine can add
one ply to the existing LMR reduction for eligible non-root late moves starting
with move 3, when the side to move is not in check and the move does not give
check. The existing
LMR depth clamp and fail-high re-search remain in force. Some non-losing
captures can be eligible as well as quiet moves; special moves and negative-SEE
moves retain their existing protection. Reductions at and beyond ply 44 are
unchanged.

The mode also protects from LMR some quiet moves that uncover an enemy bishop,
rook or queen's attack on a friendly rook or queen. This is a conservative
pattern, not a general sacrifice detector or a judgment that the sacrifice is
sound. The search remains selective in both modes. In particular, higher UCI
`depth` indicates the engine's normal iterative-deepening depth, not equal
coverage of every branch, and there is no claim that one selective ply is
always equivalent to another.

Sending `setoption name SuperDepth value true` enables it; `false` restores the
original tactical policy. Setting the option stops a running search and clears
the transposition table and search history. Default `MultiPV=4`, `Contempt=24`,
HCE piece values and the opening pruning boundaries have not changed.

## Experimental results (2026-11-29)

Tests used the **same Linux executable** with the option on or off, 1 thread,
16 MB hash, Contempt 24, no tablebases, on an Intel Xeon 2.60 GHz virtual CPU
pinned to core 0. It was built with GCC 12.2 using `make build ARCH=x86-64`
(`-O3` and LTO). The executable's SHA-256 is recorded in the JSON files. The
results are exploratory, not an Elo measurement; short timings and small,
correlated opening samples can change the outcome.

### Paired games

Each opening was played with both colours. The node tests requested 60,000 nodes
per move and used 18 opening pairs; the engine can slightly overshoot that
limit. The clock tests used 2 seconds plus 25 milliseconds increment per side
and 10 opening pairs. Claimable draws were automatically claimed by the harness.
Games stopped at 220 plies from the initial position. An unfinished game is
reported separately, **not** counted as a draw. No games in these runs were
lost on time.

| MultiPV | Limit | SuperDepth wins | Normal wins | Draws | Unfinished |
|---:|:---|---:|---:|---:|---:|
| 1 | nodes | 13 | 7 | 15 | 1 |
| 4 | nodes | 12 | 19 | 4 | 1 |
| 1 | clock | 4 | 2 | 13 | 1 |
| 4 | clock | 4 | 7 | 9 | 0 |

The small MultiPV=4 samples lean against the experimental mode. The different
results at MultiPV=1 do not establish an improvement either. The games are too
few, fast, and correlated to quantify strength; no Elo conclusion is justified.
A more aggressive two-ply LMR prototype was also rejected after a 22-game,
30,000-nodes-per-move MultiPV=1 pilot of 2 wins, 6 losses and 14 draws. That
prototype is not the option implemented here.

### Tactical best-move suites

Random samples of 80 positions were drawn from each local EPD suite. Both
modes got the same positions and time; search order was shuffled. Suite `bm`
labels are treated as answers, but matching them is not a substitute for game
strength or independent verification of every puzzle. EPD positions have a
**synthetic fullmove number of 10**, so this specifically exercises the early
search policy and may not reflect the original game context.

| Suite | Time/position | MultiPV | Normal solved | SuperDepth solved | Only normal / only SuperDepth | Median depth normal / super |
|:---|:---|---:|---:|---:|:---|:---|
| WAC | 150 ms | 1 | 75/80 | 75/80 | 1 / 1 | 12 / 13 |
| WAC | 150 ms | 4 | 74/80 | 72/80 | 3 / 1 | 7 / 8 |
| Arasan21 | 400 ms | 1 | 8/80 | 10/80 | 2 / 4 | 10 / 10 |
| Arasan21 | 400 ms | 4 | 8/80 | 14/80 | 1 / 7 | 7 / 8 |

Some solved-mate positions can report exceptionally large iterative depths;
therefore average depth on the tactical suites is not meaningful. The two
suites and time controls are different and give mixed results. The result JSON
contains IDs and the engines' moves and measurements, not the EPD positions or
answer keys.

A separate opening-depth probe used 11 openings twice at 500 ms per search.
Across those **22 correlated observations**, SuperDepth's reported depth was
higher/equal/lower in 14/4/4 observations at MultiPV=1 and 10/8/4 at MultiPV=4.
This demonstrates the selective-depth trade-off, not a guaranteed speedup,
tactical improvement or increase in Elo. The raw logs are alongside this file.

## Repeating the tests

Build a 64-bit engine and run the regression tests:

```sh
make -C src -j2 build ARCH=x86-64
./tests/tactical_style.sh
```

The opening-depth comparison only needs Python's standard library:

```sh
python3 tests/superdepth_compare.py --engine ./src/stockfish --movetime-ms 500 --multipv 4 --repeat 2
```

Paired games and EPD parsing additionally need the optional `python-chess`
package (the recorded runs used the underlying `chess` version 1.11.2). For
example, install it into your own environment with `python -m pip install python-chess`,
then run:

```sh
python3 tests/superdepth_match.py --engine ./src/stockfish --nodes 60000 --multipv 4 --openings additional --output results-mpv4-nodes.json
python3 tests/superdepth_match.py --engine ./src/stockfish --clock-ms 2000 --increment-ms 25 --multipv 4 --openings additional --pairs 10 --output results-mpv4-clock.json
python3 tests/superdepth_suite.py --engine ./src/stockfish --epd /path/to/wac.epd --positions 80 --seed 20261129 --movetime-ms 150 --multipv 4
python3 tests/superdepth_suite.py --engine ./src/stockfish --epd /path/to/arasan21.epd --positions 80 --seed 7821 --movetime-ms 400 --multipv 4
```

The source EPD files are not included; their redistribution terms have not
been verified. The tested copies match these source snapshots:

* [WAC](https://github.com/cosmobobak/uci-suite/blob/1d03e6dc9b0d441d093ac27933a88ba1b2e38d89/epds/wac.epd), SHA-256 `8d51741f4f47709f5c269954a57d2f9493ba8550091475b7f21946eb3cdc38cf`.
* [Arasan21](https://github.com/cosmobobak/uci-suite/blob/1d03e6dc9b0d441d093ac27933a88ba1b2e38d89/epds/arasan21.epd), SHA-256 `7e76db977de1262f1596b422f65be290919df1a848326ddf33d87bb146f15dda`.

Use longer time controls and many more independent opening pairs, preferably
against multiple engines, before making any claim about playing strength.
