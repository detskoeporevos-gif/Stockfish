// Neo's judge/coach are upstream; these checks cover our Stockfish adapter,
// score orientation, terminal/mate semantics, language and fixture integration.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseGame } from '../wasm/analysis.mjs';
import { coachComment, neoFromComparison, neoFromPositions, RU_LABELS, RU_THEMES,
  playerAccuracy, classCounts } from '../wasm/neo-adapter.mjs';
import { ru } from '../wasm/neo-ru.mjs';
import { judge, withMiss, en, winPercent } from '../wasm/vendor/lichessneo/coach.bundle.mjs';

const search = (first, kind, value, rest = [], depth = 10, second = undefined) => ({
  bestmove: first, score: { kind, value }, depth, pv: [first, ...rest], ...(second ? { second } : {}),
});
const comparison = (best, played = best) => ({ best, played });
const position = (searchResult) => ({ search: searchResult });

const opening = parseGame('1. e4 e5 2. Nf3');
const whiteSearch = search('e2e4', 'cp', 80, ['e7e5'], 10,
  { depth: 10, score: { kind: 'cp', value: 0 }, pv: ['d2d4', 'd7d5'] });
let review = neoFromComparison(opening, 0, comparison(whiteSearch));
assert.equal(review.before.cp, 80);
assert.equal(review.after.cp, 80);
assert.equal(review.before.whiteWinChance, winPercent(80));
assert.equal(review.before.secondLineWinChance, 50);
assert.deepEqual(review.before.line, ['e2e4', 'e7e5']);
assert.deepEqual(review.after.line, ['e7e5'], 'one-ply replies are useful to Neo');
assert.equal(review.verdict.color, 'white');
assert.equal(review.verdict.uci, 'e2e4');
assert.equal(review.verdict.previousPosition.ply, 0);
assert.equal(review.uncertain, false);
const firstComment = coachComment(review, 'ru', 4);
assert.ok(firstComment.parts.length);
assert.equal(coachComment(review, 'ru', 4), firstComment, 'comments are cached per language/coach');
assert.ok(coachComment(review, 'en', 4).parts.length);
assert.equal(coachComment({ ...review, uncertain: true }, 'ru', 4), null);

const missingSecond = value => neoFromComparison(opening, 0, comparison({ ...whiteSearch, second: value })).before.secondLineWinChance;
assert.equal(missingSecond({ ...whiteSearch.second, depth: 9 }), null);
assert.equal(missingSecond({ ...whiteSearch.second, pv: ['e2e4'] }), null);
assert.equal(missingSecond({ ...whiteSearch.second, pv: ['e2e5'] }), null, 'illegal second PV is ignored');
assert.equal(missingSecond({ ...whiteSearch.second, score: { kind: 'cp', value: 100 } }), null, 'second line cannot outscore the best');
assert.equal(missingSecond({ ...whiteSearch.second, score: { kind: 'mate', value: 0 } }), null);

const blackSearch = search('e7e5', 'cp', 80, ['g1f3'], 10,
  { depth: 10, score: { kind: 'cp', value: 0 }, pv: ['c7c5', 'g1f3'] });
review = neoFromComparison(opening, 1, comparison(blackSearch));
assert.equal(review.before.cp, -80);
assert.equal(review.after.cp, -80);
assert.equal(review.before.secondLineWinChance, 50);
assert.equal(review.verdict.color, 'black');
assert.equal(review.verdict.previousPosition.uci, 'e2e4');
assert.equal(neoFromComparison(opening, 1, comparison({ ...blackSearch,
  second: { ...blackSearch.second, score: { kind: 'cp', value: 100 } } })).before.secondLineWinChance, null);

// Forced moves are searched from BEFORE the move. For a winning mover the
// winner has used one mating move; for the losing mover the distance is kept.
for (const [index, first, reply, uciMate, expected] of [
  [0, 'e2e4', 'e7e5', 3, 2], [0, 'e2e4', 'e7e5', -3, -3],
  [1, 'e7e5', 'g1f3', 3, -2], [1, 'e7e5', 'g1f3', -3, 3],
]) {
  const line = search(first, 'mate', uciMate, [reply]);
  const actual = neoFromComparison(opening, index, comparison(line));
  assert.equal(actual.after.mate, expected, `mate conversion for ${first}/${uciMate}`);
}
assert.throws(() => neoFromComparison(opening, 0, comparison(search('e2e4', 'mate', 1, ['e7e5']))), /не согласуется/);
assert.throws(() => neoFromComparison(opening, 0, comparison(search('e2e4', 'mate', 0))), /проверенного/);
assert.throws(() => neoFromComparison(opening, 0, comparison(search('e2e5', 'cp', 0))), /проверенного/);
assert.throws(() => neoFromComparison(opening, 0, comparison({ ...whiteSearch, bestmove: 'd2d4' })), /проверенного/);
assert.throws(() => neoFromComparison(opening, 0, comparison({ ...whiteSearch, depth: 0 })), /проверенного/);
assert.throws(() => neoFromPositions(opening, 0, position(whiteSearch), position(search('e7e4', 'cp', 0))), /проверенного/);

const fool = parseGame('1. f3 e5 2. g4 Qh4#');
const beforeG4 = search('d2d4', 'cp', -30, ['b8c6']);
const g4 = search('g2g4', 'mate', -1, ['d8h4']);
const blunder = neoFromComparison(fool, 2, comparison(beforeG4, g4));
assert.equal(blunder.after.mate, -1);
assert.deepEqual(blunder.after.line, ['d8h4']);
assert.equal(blunder.verdict.moveClass, 'blunder');
assert.match(coachComment(blunder, 'ru', 4).parts.map(p => p.text).join(' '), /мат|Qh4/iu);
const blackMate = search('d8h4', 'mate', 1);
review = neoFromComparison(fool, 3, comparison(blackMate), blunder.verdict);
assert.equal(review.after.mate, 0);
assert.equal(review.after.whiteWinChance, 0, 'mate zero identifies Black as winner');
assert.equal(review.verdict.previousMove, blunder.verdict);
assert.match(coachComment(review, 'en', 4).parts.map(p => p.text).join(' '), /mate/i);
assert.throws(() => neoFromComparison(fool, 3, comparison(blackMate, { ...blackMate, bestmove: 'e8e7' })), /проверенного/,
  'terminal outcomes must not bypass validation of the forced search');

const scholar = parseGame('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#');
const whiteMate = search('h5f7', 'mate', 1);
review = neoFromPositions(scholar, 6, position(whiteMate), null);
assert.equal(review.after.mate, 0);
assert.equal(review.after.whiteWinChance, 100, 'mate zero identifies White as winner');
assert.equal(review.verdict.position.ply, 7);

for (const [pgn, index, move] of [
  ['[FEN "7k/5K2/8/6Q1/8/8/8/8 w - - 0 1"]\n\n1. Qg6', 0, 'g5g6'],
  ['[FEN "7k/8/8/8/8/8/6n1/K6B w - - 0 1"]\n\n1. Bxg2', 0, 'h1g2'],
  ['[FEN "7k/8/8/8/8/8/8/KR6 w - - 149 75"]\n\n75. Rb2', 0, 'b1b2'],
  ['1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. Nf3 Nf6 6. Ng1 Ng8 7. Nf3 Nf6 8. Ng1 Ng8', 15, 'f6g8'],
]) {
  const game = parseGame(pgn), before = position(search(move, 'cp', 0));
  const done = neoFromPositions(game, index, before, null);
  assert.equal(done.after.cp, 0);
  assert.equal(done.after.whiteWinChance, 50, 'automatic draw is exact without a post-move search');
}
const fenGame = parseGame('[FEN "7k/8/8/8/8/8/7p/K7 b - - 0 42"]\n\n42... h1=Q+');
review = neoFromComparison(fenGame, 0, comparison(search('h2h1q', 'cp', 100)));
assert.equal(review.verdict.position.ply, 84);
assert.equal(review.verdict.position.san, 'h1=Q+');

const badMove = parseGame('1. d4');
const best = search('e2e4', 'cp', 0, ['e7e5']);
const betterThanBest = search('d2d4', 'cp', 50, ['d7d5']);
assert.equal(neoFromComparison(badMove, 0, comparison(best, betterThanBest)).uncertain, true);
assert.equal(neoFromPositions(badMove, 0, position(search('d2d4', 'cp', 0)),
  position(search('d7d5', 'cp', -200))).uncertain, true, 'wildly divergent best-move scores are uncertain');
assert.equal(neoFromComparison(badMove, 0, comparison(best, search('d2d4', 'mate', 3, ['d7d5']))).uncertain, true);

// Keep the Russian adapter's public pools aligned with upstream English.
for (const name of ['facts', 'trajectory']) {
  assert.deepEqual(Object.keys(ru[name]).sort(), Object.keys(en[name]).sort(), `${name} keys`);
  for (const key of Object.keys(en[name])) assert.equal(typeof ru[name][key], typeof en[name][key], `${name}.${key}`);
}
assert.deepEqual(Object.keys(ru.remarks('white')).sort(), Object.keys(en.remarks('white')).sort());
for (const key of Object.keys(en.classLabels)) assert.ok(RU_LABELS[key]);
for (const key of Object.keys(en.ui.themes)) assert.ok(RU_THEMES[key]);

// Diverse recorded positions check that the real upstream judge and both
// text pools can actually run. They are fixtures, not SF11 measurements.
const files = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const fixtures = files('./fixtures/neo-legacy-games.json');
let total = 0;
for (const game of fixtures) {
  const records = game.records.map(r => ({ ...('mate' in r ? { mate: r.mate } : { cp: r.cp }),
    whiteWinChance: r.wp, secondLineWinChance: r.wp2 ?? null, best: r.best ?? null }));
  let previousMove = null;
  for (let i = 1; i < game.nodes.length; i++) {
    const verdict = withMiss(judge({ previousPosition: game.nodes[i - 1], position: game.nodes[i],
      before: records[i - 1], after: records[i], previousMove, book: false, chess960: false }));
    previousMove = verdict;
    for (const lang of ['ru', 'en']) {
      const comment = coachComment({ verdict, uncertain: false, cache: new Map() }, lang, 4);
      const text = comment.parts.map(part => part.text).join(' ');
      assert.ok(text.length, `${game.name} ply ${i} ${lang}`);
      assert.doesNotMatch(text, /undefined|\bNaN\b|\[object Object\]/);
    }
    total++;
  }
}
assert.ok(total >= 500);
const demo = files('./fixtures/neo-opera.json');
let previousMove = null, verdicts = [];
for (let i = 1; i < demo.nodes.length; i++) {
  const verdict = withMiss(judge({ previousPosition: demo.nodes[i - 1], position: demo.nodes[i],
    before: demo.records[i - 1], after: demo.records[i], previousMove, book: false, chess960: false }));
  previousMove = verdict; verdicts.push(verdict);
  for (const lang of ['ru', 'en']) for (const coach of [1, 4, 8, 26])
    assert.ok(coachComment({ verdict, uncertain: false, cache: new Map() }, lang, coach).parts.length);
}
assert.equal(verdicts.length, 33);
assert.ok(verdicts.some(v => v.moveClass === 'brilliant'));
assert.ok(playerAccuracy(verdicts, 'white') > 0);
assert.ok(classCounts(verdicts).white.best > 0);
console.log(`Neo adapter: MultiPV, mate/draw history, uncertainty, translations and ${total + verdicts.length} fixture moves passed`);
