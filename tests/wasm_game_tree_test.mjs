import assert from 'node:assert/strict';
import { parseGame, positionCommand } from '../wasm/analysis.mjs';
import { MAX_TREE_NODES, createTree, emptyGame, pathTo, lineThrough, gameForLine, positionForNode,
  legalMoves, playMove, playVariation, pgnForLine } from '../wasm/game-tree.mjs';

const original = parseGame('[White "Alice"]\n[Black "Bob"]\n\n1. e4 e5 2. Nf3 Nc6');
const tree = createTree(original);
const [e4, e5, nf3, nc6] = lineThrough(tree.root);
assert.equal(playMove(tree, tree.root, { from: 'e2', to: 'e4' }), e4, 'existing line must be reused');
assert.equal(playMove(tree, e4, 'e5'), e5);
const c5 = playMove(tree, e4, { from: 'c7', to: 'c5' });
const branchNf3 = playMove(tree, c5, 'Nf3');
assert.deepEqual(pathTo(branchNf3).map(n => n.move.san), ['e4', 'c5', 'Nf3']);
assert.deepEqual(lineThrough(e5).map(n => n.move.san), ['e4', 'e5', 'Nf3', 'Nc6']);
assert.deepEqual(lineThrough(c5).map(n => n.move.san), ['e4', 'c5', 'Nf3']);
assert.equal(e4.children[0], e5, 'alternative must not replace the imported game');
assert.equal(e4.children[1], c5);
assert.equal(nf3.children[0], nc6);
assert.match(positionCommand(gameForLine(tree, pathTo(branchNf3)), 3), / moves e2e4 c7c5 g1f3$/);
assert.equal(positionForNode(tree, branchNf3).chess.fen(), branchNf3.move.after);
assert.throws(() => playMove(tree, e4, 'e4'), /Недопустимый ход/);
assert.ok(legalMoves(tree, e4).some(m => m.lan === 'c7c5'));
assert.deepEqual(parseGame(pgnForLine(tree, pathTo(branchNf3))).moves.map(m => m.san), ['e4', 'c5', 'Nf3']);
assert.match(pgnForLine(tree, pathTo(branchNf3)), /\[Result "\*"\]/);
assert.match(pgnForLine(tree, pathTo(branchNf3)), /\[White "Alice"\]/);

// A clickable coach line reuses existing branches and is all-or-nothing,
// including when an automatic ending or the tree limit is reached midway.
const existingCount = tree.nodes.length;
assert.equal(playVariation(tree, tree.root, ['e2e4', 'c7c5', 'g1f3']), branchNf3);
assert.equal(tree.nodes.length, existingCount);
assert.throws(() => playVariation(tree, tree.root, ['d2d4', 'e7e5', 'd4d6']), /Недопустимый ход/);
assert.equal(tree.nodes.length, existingCount);
assert.equal(tree.root.children.some(child => child.move.lan === 'd2d4'), false);
assert.throws(() => playVariation(tree, tree.root, ['f2f3', 'e7e5', 'g2g4', 'd8h4', 'g1f3']), /завершена/);
assert.equal(tree.nodes.length, existingCount);
assert.equal(tree.root.children.some(child => child.move.lan === 'f2f3'), false);
const almostFull = createTree(emptyGame());
almostFull.nodes.length = MAX_TREE_NODES - 1;
assert.throws(() => playVariation(almostFull, almostFull.root, ['e2e4', 'e7e5']), /Слишком много/);
assert.equal(almostFull.nodes.length, MAX_TREE_NODES - 1);
assert.equal(almostFull.root.children.length, 0);
assert.throws(() => playVariation(tree, tree.root, ['e2e4', 'bad']), /Недопустимый/);
assert.throws(() => playVariation(tree, tree.root, []), /пустой/);

const empty = createTree(emptyGame());
assert.equal(empty.root.ply, 0);
assert.equal(legalMoves(empty, empty.root).length, 20);
assert.equal(playMove(empty, empty.root, 'd4').move.san, 'd4');
assert.throws(() => playMove(empty, { ply: 400 }, 'e4'), /400/);

const blackFen = createTree(parseGame('[FEN "7k/8/8/8/8/8/7p/K7 b - - 0 42"]\n\n42... h1=Q+'));
const underpromotion = playMove(blackFen, blackFen.root, { from: 'h2', to: 'h1', promotion: 'n' });
assert.equal(underpromotion.move.san, 'h1=N');
assert.equal(underpromotion.move.number, 42);
assert.equal(underpromotion.move.lan, 'h2h1n');
assert.equal(playVariation(blackFen, blackFen.root, ['h2h1n']), underpromotion);
const roundTrip = parseGame(pgnForLine(blackFen, pathTo(underpromotion)));
assert.equal(roundTrip.initialFen, blackFen.initialFen);
assert.equal(roundTrip.moves[0].lan, 'h2h1n');

const epTree = createTree(parseGame('1. e4 a6 2. e5 d5 3. exd6'));
const ep = lineThrough(epTree.root).at(-1);
assert.equal(ep.move.flags.includes('e'), true);
assert.equal(positionForNode(epTree, ep).chess.get('d5'), undefined);
const castleTree = createTree(parseGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O'));
const castle = lineThrough(castleTree.root).at(-1);
assert.equal(positionForNode(castleTree, castle).chess.get('f1').type, 'r');

const mate = createTree(parseGame('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#'));
const mated = lineThrough(mate.root).at(-1);
assert.equal(legalMoves(mate, mated).length, 0);
assert.throws(() => playMove(mate, mated, 'Kd8'), /завершена/);
const threefold = createTree(parseGame('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8'));
const third = lineThrough(threefold.root).at(-1);
assert.ok(legalMoves(threefold, third).length > 0, 'threefold repetition is claimable, not automatic');
const fivefold = createTree(parseGame('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. Nf3 Nf6 6. Ng1 Ng8 7. Nf3 Nf6 8. Ng1 Ng8'));
assert.equal(legalMoves(fivefold, lineThrough(fivefold.root).at(-1)).length, 0);
const fifty = createTree(parseGame('[FEN "7k/8/8/8/8/8/8/KR6 w - - 99 50"]\n\n50. Rb2'));
assert.ok(legalMoves(fifty, lineThrough(fifty.root).at(-1)).length > 0, '50-move draw is claimable');
const seventyFive = createTree(parseGame('[FEN "7k/8/8/8/8/8/8/KR6 w - - 149 75"]\n\n75. Rb2'));
assert.equal(legalMoves(seventyFive, lineThrough(seventyFive.root).at(-1)).length, 0);
console.log('WASM analysis tree: legal branches, atomic variations, history, promotion, PGN and terminal positions passed');
