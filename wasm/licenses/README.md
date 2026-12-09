License notices for the Emscripten 6.0.9 toolchain components which may be
linked into the generated WebAssembly/JavaScript: Emscripten, musl libc,
LLVM libc++, libc++abi, and compiler-rt. These notices are copied unmodified
from their corresponding files in that Emscripten release. Stockfish itself is
licensed under GPLv3 or later; see the repository's `Copying.txt`. The PGN
library chess.js has its own BSD-2-Clause notice in `wasm/vendor/chess.LICENSE`.
The Chessground board UI is GPLv3-or-later; see its license and corresponding
TypeScript source in `wasm/vendor/chessground/` (in the packaged archive under
`vendor/chessground/` and `source/wasm/vendor/chessground/`). The embedded Cburnett piece art
by Colin M. L. Burnett is GPLv2-or-later and is distributed here under GPLv3;
see `wasm/vendor/README.md` for attribution and upstream sources.

The independently written analysis interface was informed by the Lichess Lila
analysis UI (https://github.com/lichess-org/lila, AGPL-3.0-or-later); Lila code
is not included. The bundled Chessground component is a separate GPLv3-or-later
project. See `source/docs/wasm.ru.md` in the archive for the inspected revision
and details.

The standalone coach, its original English sentences, the 3D mascot and the
coach/piece images include LichessNeo code and artwork, copyright © 2026
Théophile Wallez, MIT; see `vendor/lichessneo/LICENSE` and the editable source
under `source/wasm/vendor/lichessneo/`. The mascot uses Three.js, and both
bundles use Zod; their MIT notices are `vendor/lichessneo/three.LICENSE` and
`vendor/lichessneo/zod.LICENSE`. The standalone UI and Russian templates are
adaptations; LichessNeo's online opening studies and other web services are
not bundled or contacted.

The review summary's radar and the phases of a game follow LichessNeo's
`judge/profile.ts` and `rating/phases.ts` (MIT, © 2026 Théophile Wallez): the
axes, the scores and the divisions of a game are the same, while the drawing
and the surrounding layout are ours. The colours of the material boards are
the ones LichessNeo reads off the materials it shows
(`src/content/packs/materials.ts`), likewise MIT. The Russian sentences over
the coach's comment are our own translation of Neo's English templates, which
ship no Russian.

The opening theory under `vendor/lichessneo/openings/` is LichessNeo's own
opening data (`tools/openings/theory/*.json`, MIT, © 2026 Théophile Wallez).
Its texts are in part rewritten and translated from Wikibooks' "Chess Opening
Theory" and from Wikipedia's articles on the openings, which are licensed
under the Creative Commons Attribution-ShareAlike 4.0 International licence
(CC BY-SA 4.0); the attribution and the licence text are in
`vendor/lichessneo/openings/wikibooks-opening-theory.txt` and
`vendor/lichessneo/openings/chess-openings.txt`. The Russian texts of the main
lines in `source/wasm/neo-openings.mjs` are our own translation of that
material and are distributed under the same terms.

The review's sounds are synthesised by the browser itself; no audio file is
bundled, loaded or stored.

