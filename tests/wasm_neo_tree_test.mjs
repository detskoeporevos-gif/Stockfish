// Out-of-order search results must never leave stale previousMove links,
// position comparisons or missed-punishment verdicts on any variation.
import assert from 'node:assert/strict';
import { parseGame } from '../wasm/analysis.mjs';
import { createTree, lineThrough, playMove } from '../wasm/game-tree.mjs';
import { refreshNeo } from '../wasm/neo-tree.mjs';

const search = (first, value, rest = []) => ({ bestmove: first, score: { kind: 'cp', value }, depth: 10, pv: [first, ...rest] });
const result = (best, played) => ({ best, played });
const game = parseGame('[FEN "7k/8/8/8/3n4/8/5K1P/R7 w - - 0 30"]\n\n30. Ke1 Kg8 31. Kd1');
const tree = createTree(game);
const [badWhite, missedBlack, whiteReply] = lineThrough(tree.root);
const blackBranch = playMove(tree, badWhite, 'Nc2+');
const goodWhite = search('f2g3', 1000, ['h8g8']);
const playedWhite = search('f2e1', -500, ['d4c2', 'e1d2', 'c2a1']);
const bestBlack = search('d4c2', 500, ['e1d2', 'c2a1']);
const playedBlack = search('h8g8', 0, ['e1d1']);
const whiteReplySearch = search('e1d1', 0);

missedBlack.result = result(bestBlack, playedBlack);
whiteReply.result = result(whiteReplySearch, whiteReplySearch);
blackBranch.result = result(bestBlack, bestBlack);
refreshNeo(tree, missedBlack);
assert.notEqual(missedBlack.neo.verdict.moveClass, 'miss', 'without an analysed previous move it is not a miss');
assert.equal(missedBlack.neo.verdict.previousMove, null);
assert.equal(whiteReply.neo.verdict.previousMove, missedBlack.neo.verdict);
const oldChildVerdict = whiteReply.neo.verdict;

// The parent's result arrives later. Rebuild both branches and all previously
// linked descendants, even if the move result itself did not change.
badWhite.result = result(goodWhite, playedWhite);
refreshNeo(tree, badWhite);
assert.equal(badWhite.neo.verdict.moveClass, 'blunder');
assert.equal(missedBlack.neo.verdict.moveClass, 'miss');
assert.equal(missedBlack.neo.verdict.previousMove, badWhite.neo.verdict);
assert.equal(whiteReply.neo.verdict.previousMove, missedBlack.neo.verdict);
assert.notEqual(whiteReply.neo.verdict, oldChildVerdict);
assert.equal(blackBranch.neo.verdict.previousMove, badWhite.neo.verdict, 'sibling variation gets the same parent verdict');

badWhite.result = null;
refreshNeo(tree, badWhite);
assert.equal(badWhite.neo, null);
assert.notEqual(missedBlack.neo.verdict.moveClass, 'miss');
assert.equal(missedBlack.neo.verdict.previousMove, null);
assert.equal(whiteReply.neo.verdict.previousMove, missedBlack.neo.verdict);
assert.equal(blackBranch.neo.verdict.previousMove, null);

// An unstable parent must not be used to claim its opponent missed a punishment.
badWhite.result = result(search('f2g3', 0), search('f2e1', 100));
refreshNeo(tree, badWhite);
assert.equal(badWhite.neo.uncertain, true);
assert.equal(missedBlack.neo.verdict.previousMove, null);
assert.notEqual(missedBlack.neo.verdict.moveClass, 'miss');

// Position results can arrive in any order; replacing/removing the parent
// invalidates/rebuilds adjacent verdicts while manual child comparisons win.
badWhite.result = null;
badWhite.positionResult = { search: bestBlack };
refreshNeo(tree, badWhite);
assert.equal(badWhite.neo, null);
tree.root.positionResult = { search: goodWhite };
refreshNeo(tree, tree.root);
assert.equal(badWhite.neo.before.cp, 1000);
assert.equal(badWhite.neo.after.cp, -500);
assert.equal(missedBlack.neo.verdict.previousMove, badWhite.neo.verdict);
assert.equal(missedBlack.neo.verdict.moveClass, 'miss');
const old = badWhite.neo;
tree.root.positionResult = { search: search('f2g3', 300, ['h8g8']) };
refreshNeo(tree, tree.root);
assert.equal(badWhite.neo.before.cp, 300);
assert.notEqual(badWhite.neo, old);
assert.equal(missedBlack.neo.verdict.previousMove, badWhite.neo.verdict);
assert.equal(blackBranch.neo.verdict.previousMove, badWhite.neo.verdict);
tree.root.positionResult = null;
refreshNeo(tree, tree.root);
assert.equal(badWhite.neo, null);
assert.equal(missedBlack.neo.verdict.previousMove, null);
assert.equal(blackBranch.neo.verdict.previousMove, null);

// Removing several results at once, with an intermediate node that has no
// verdict of its own, must not leave a stale verdict further down the line.
const chainTree = createTree(parseGame('[FEN "7k/8/8/8/3n4/8/5K1P/R7 w - - 0 30"]\n\n30. Ke1 Kg8 31. Kd1'));
const chain = lineThrough(chainTree.root);
for (const [index, item] of chain.entries())
  item.result = result(search(item.move.lan, 900 - index * 100), search(item.move.lan, 900 - index * 100));
refreshNeo(chainTree, chain[0]);
assert.equal(chain[0].neo.verdict.moveClass, 'best');
assert.ok(chain[2].neo, 'the later move also has a verdict');
const middleVerdict = chain[1].neo.verdict;
// The middle node loses its result: it has no verdict any more, but its
// child keeps one, and the grandchild must not keep the stale link.
chain[1].result = null;
chain[2].result = null;
refreshNeo(chainTree, chain[1]);
assert.equal(chain[1].neo, null);
assert.equal(chain[2].neo, null, 'a child of a node without a result has no verdict');
assert.notEqual(chain[0].neo.verdict, middleVerdict, 'the parent verdict is rebuilt');

// The same, with the removal starting at the root: the intermediate node
// without a verdict must not stop the refresh from reaching the rest.
chain[0].result = null;
chain[1].result = result(search(chain[1].move.lan, 500), search(chain[1].move.lan, 500));
chain[2].result = result(search(chain[2].move.lan, 400), search(chain[2].move.lan, 400));
refreshNeo(chainTree, chainTree.root);
assert.equal(chain[0].neo, null);
assert.ok(chain[1].neo);
assert.ok(chain[2].neo);
assert.equal(chain[2].neo.verdict.previousMove, chain[1].neo.verdict);

// Known terminal boards are reviewed without inventing a search after mate.
const mateTree = createTree(parseGame('1. f3 e5 2. g4 Qh4#'));
const final = lineThrough(mateTree.root).at(-1), parent = final.parent;
parent.positionResult = { search: { ...search('d8h4', 0), score: { kind: 'mate', value: 1 } } };
refreshNeo(mateTree, parent);
assert.equal(final.neo.after.mate, 0);
assert.equal(final.neo.after.whiteWinChance, 0);
parent.positionResult = null;
refreshNeo(mateTree, parent);
assert.equal(final.neo, null);

console.log('Neo tree: out-of-order results, uncertainty, missed punishment, branches and invalidation passed');
