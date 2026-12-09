# LichessNeo components (vendored)

`src/` contains the runtime-reachable source files from
[LichessNeo](https://github.com/theophile-wallez/LichessNeo), revision
`5dd62e1b4c90ace301516a097f311c097ba061cb`. LichessNeo and its original
coach and piece art are MIT licensed, copyright © 2026 Théophile Wallez; see
`LICENSE`. `src/standalone/` contains our two small entry points. These
export the real Neo judge, coach, English templates and 3D mascot, rather
than the extension's Lichess-bound UI or its remote Stockfish 19 engine.

`coach.bundle.mjs` and `mascot.bundle.mjs` are the checked-in offline browser
bundles. The latter includes Three.js 0.186.1; both include portions of Zod
4.6.7. Their MIT notices are in `three.LICENSE` and `zod.LICENSE`.
To reproduce the bundles from this directory with Node 22 or later:

```sh
npm ci
npm run build
```

The normal Stockfish WASM build does **not** need npm or network access: it
uses the checked-in bundles. The full source archive includes these sources,
`package.json`, lockfile and build script, but never `node_modules`. Images are
also original local Neo assets: `img/coaches` and `img/pieces`. The upstream
online explorer, sound assets and external services are not included; the
opening theory is included, in `openings/`, and is described below. Russian
templates, adaptation and standalone UI live in the parent `wasm/` directory.

## The opening theory

`openings/` holds Neo's own opening data: `tools/openings/theory/*.json` from
the same revision, 34 chapters and about 6100 entries. Each entry gives the
line in algebraic notation, the moves theory goes on with, the errors players
make in it with the moves that punish them, and the marks to draw on the
board (Lichess's brushes `G`, `R`, `B`, `Y`).

The texts are in part rewritten and translated by upstream from Wikibooks'
"Chess Opening Theory" and from Wikipedia's articles on the openings, which
are licensed under the Creative Commons Attribution-ShareAlike 4.0
International licence (CC BY-SA 4.0). The attribution and the licence text
are in `openings/wikibooks-opening-theory.txt` and
`openings/chess-openings.txt`; the JSON data themselves are part of Neo's
MIT-licensed work.

`chess-openings.txt` is the opening list the texts are written against; it
carries the same CC BY-SA 4.0 terms.

Our own Russian texts of the main lines live in the parent `wasm/`
directory (`neo-openings.mjs`) and are distributed under the same terms.

## Provenance of the images

`img/pieces/` holds the extension's **own** eight piece sets — Mochi, Mellow,
Poppy, Bop, Pebble, Loop, Fold and Bitty — as WebP. Upstream draws them for the
extension itself (`src/content/packs/piece-sets.ts` calls them "the extension's
own piece sets, drawn for it", `tools/piece-sets/convert.py` scales the
full-size drawings). They are therefore part of the MIT-licensed work of
© 2026 Théophile Wallez, covered by `LICENSE`.

`img/coaches/` holds the 26 mascot stills of the same work. The RhosGFX sample
pieces and the CC0 sample sounds that upstream ships in `packs/samples/` are
**not** included here, so no separate CC0 notice is needed for what we ship.

The mascot is rendered in the browser with Three.js (MIT, `three.LICENSE`); the
bundles also contain parts of Zod (MIT, `zod.LICENSE`).

## What is adapted from the sources here

* `judge/profile.ts` — the six axes of a player's profile and the scores on
  them; our `wasm/neo-profile.mjs` reads the same axes from the same verdicts.
* `rating/phases.ts` — the division of a game into its phases; ours uses the
  same rules and the same region scores.
* `comment/title.ts` — the shape of the sentence over the coach's comment
  ("{m} is best"); ours adds the Russian sentences, which upstream has not.
* `content/packs/materials.ts` — the colours of the material boards; ours uses
  the same pairs as its own board themes.

The drawings themselves (the radar, the phase list) are ours.
