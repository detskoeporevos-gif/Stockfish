// A small analysis tree: importing a PGN creates the first line, while moves
// played on the board can add alternatives without modifying that line.
import { Chess } from './vendor/chess.mjs';
import { MAX_PLIES, chessAt, isAutomaticGameOver, normalizeMove, repetitionKey } from './analysis.mjs';

export const MAX_TREE_NODES = 3000;

function makeNode(parent, move, key) {
  return { parent, move, key, ply: parent ? parent.ply + 1 : 0,
    children: [], result: null, positionResult: null, shapes: [] };
}

export function emptyGame() {
  const chess = new Chess();
  return { headers: {}, initialFen: chess.fen(), moves: [], positionKeys: [repetitionKey(chess)] };
}

export function createTree(game) {
  const root = makeNode(null, null, game.positionKeys[0]);
  const tree = { headers: game.headers, initialFen: game.initialFen, root, nodes: [root] };
  let parent = root;
  game.moves.forEach((move, index) => {
    const child = makeNode(parent, move, game.positionKeys[index + 1]);
    parent.children.push(child);
    tree.nodes.push(child);
    parent = child;
  });
  return tree;
}

// Nodes on the path are returned without the root, in playing order.
export function pathTo(node) {
  const path = [];
  while (node && node.parent) { path.push(node); node = node.parent; }
  return path.reverse();
}

// Preserve the selected variation, then follow its first continuation to the
// end. At a fork, navigating forward from the parent takes the first child.
export function lineThrough(node) {
  const line = pathTo(node);
  while (node.children.length) { node = node.children[0]; line.push(node); }
  return line;
}

export function gameForLine(tree, line) {
  return { headers: tree.headers, initialFen: tree.initialFen,
    moves: line.map(node => node.move),
    positionKeys: [tree.root.key, ...line.map(node => node.key)] };
}

export function positionForNode(tree, node) {
  const line = pathTo(node), game = gameForLine(tree, line);
  return { line, game, chess: chessAt(game, line.length) };
}

export function legalMoves(tree, node) {
  if (node.ply >= MAX_PLIES) return [];
  const { game, chess } = positionForNode(tree, node);
  if (isAutomaticGameOver(chess, game.positionKeys)) return [];
  return chess.moves({ verbose: true });
}

export function playMove(tree, parent, input) {
  if (parent.ply >= MAX_PLIES) throw new Error(`Максимальная длина линии — ${MAX_PLIES} полуходов.`);
  const { game, chess } = positionForNode(tree, parent);
  if (isAutomaticGameOver(chess, game.positionKeys)) throw new Error('Партия в этой позиции уже завершена.');
  let move;
  try { move = chess.move(input); }
  catch (_) { throw new Error('Недопустимый ход в этой позиции.'); }
  if (!move) throw new Error('Недопустимый ход в этой позиции.');
  const existing = parent.children.find(child => child.move.lan === move.lan);
  if (existing) return existing;
  if (tree.nodes.length >= MAX_TREE_NODES) throw new Error(`Слишком много ходов и вариантов: максимум ${MAX_TREE_NODES - 1}.`);
  const child = makeNode(parent, normalizeMove(move), repetitionKey(chess));
  parent.children.push(child);
  tree.nodes.push(child);
  return child;
}

export function pgnForLine(tree, line) {
  const game = gameForLine(tree, line), chess = chessAt(game, line.length);
  // Preserve the standard descriptive tags, but not a result that might no
  // longer apply to an explored variation. chess.js supplies a non-start FEN.
  for (const key of ['Event', 'Site', 'Date', 'Round', 'White', 'Black']) {
    if (typeof tree.headers[key] === 'string') chess.setHeader(key, tree.headers[key]);
  }
  chess.setHeader('Result', '*');
  return chess.pgn({ maxWidth: 80 }) + '\n';
}
