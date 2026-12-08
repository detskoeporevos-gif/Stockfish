# Vendored browser libraries

* `chess.mjs` is the browser ES module from chess.js 1.4.0 (BSD-2-Clause),
  https://github.com/jhlywa/chess.js. Its source-map comment was removed; see
  `chess.LICENSE`. It provides PGN parsing, legal moves and notation.
* `chessground/` is the unmodified npm release `@lichess-org/chessground`
  **10.5.0**, https://github.com/lichess-org/chessground (GPL-3.0-or-later).
  The npm tarball's integrity is
  `sha512-LmTNnzCQ67RQsryzouWY0jYoN24LlpubtPyYko1gmdpTj5HSfz0VgUGB4Gpo6oifg0MyeT9YeV2TdZEbOP6byA==`.
  The ES module, its preferred TypeScript source, CSS assets, upstream README,
  package metadata and GPL notice are included. To rebuild the bundled module
  from this source, for example, run from `chessground/`:

  ```sh
  npx --yes esbuild@0.28.1 src/chessground.ts --bundle --format=esm --minify --outfile=chessground.min.js
  ```

  `chessground.cburnett.css` embeds the Cburnett piece artwork by Colin M. L.
  Burnett (GPL-2.0-or-later); see also
  https://github.com/lichess-org/lila/blob/master/COPYING.md. The bundled
  artwork is distributed here under GPLv3-or-later. The CSS board theme and
  module come from Chessground; local board colour overrides are in `style.css`.

Chessground is an interactive board UI, not a rules or chess-search engine.
chess.js supplies the legal destinations, while Stockfish 11 Tactical supplies
analysis. All runtime files are local; no npm installation or CDN is needed.
