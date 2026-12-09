# Test data attribution

`neo-opera.json` is `site/demo/opera.json` from LichessNeo revision
`5dd62e1b4c90ace301516a097f311c097ba061cb`. `neo-legacy-games.json` retains the
standard-chess nodes from `src/page/review/fixtures/games.json` and their
records from `src/page/review/judge/fixtures/legacy.json` at the same revision;
Chess960 cases and unused fields are omitted. These are regression fixtures,
not results calculated by Stockfish 11 Tactical.

LichessNeo is copyright © 2026 Théophile Wallez, MIT. The notice and license
are in `wasm/vendor/lichessneo/LICENSE`.
