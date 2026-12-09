// A player's game in six scores, for the summary's radar, and the phases a
// game goes through. Adapted from LichessNeo's judge/profile.ts and
// rating/phases.ts (MIT, © 2026 Théophile Wallez): the scores read only the
// judged moves and the positions they were played from, so they port over
// unchanged in meaning. The divisions follow Lichess's own (scalachess's
// Divider): the middlegame starts once pieces are traded or developed, or the
// two camps mix; the endgame once six pieces or fewer are left, kings and
// pawns aside.
import { Chess } from './vendor/chess.mjs';

/** The axes of the radar, in the order they are drawn. */
export const PROFILE_AXES = [
  'opening',
  'middlegame',
  'endgame',
  'tactics',
  'defense',
  'conversion',
];

export const RU_AXIS_LABELS = {
  opening: 'Дебют', middlegame: 'Середина партии', endgame: 'Эндшпиль',
  tactics: 'Тактика', defense: 'Защита', conversion: 'Реализация',
};

export const EN_AXIS_LABELS = {
  opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame',
  tactics: 'Tactics', defense: 'Defense', conversion: 'Conversion',
};

export const RU_PHASE_LABELS = {
  opening: 'Дебют', tactics: 'Тактика', strategy: 'Стратегия', endgame: 'Эндшпиль',
};

export const EN_PHASE_LABELS = {
  opening: 'Opening', tactics: 'Tactics', strategy: 'Strategy', endgame: 'Endgame',
};

/** Under this share of winning chances the mover defends; over 100 minus it, they convert. */
const WORSE_OFF = 35;

const FOUND = new Set(['brilliant', 'great']);

const isKing = role => role === 'k';
const isPawn = role => role === 'p';

/** The board of a FEN, as a map of square to { color, role }. */
function boardOf(fen) {
  const board = new Map();
  let chess;
  try { chess = new Chess(fen); } catch { return board; }
  for (const row of chess.board())
    for (const piece of row)
      if (piece) board.set(piece.square, { color: piece.color, role: piece.type });
  return board;
}

/** The pieces that are neither king nor pawn. */
const majorsAndMinors = board => [...board.values()]
  .filter(piece => !isKing(piece.role) && !isPawn(piece.role)).length;

/** Whether a side's back rank is thin, so the game has opened. */
function backRankSparse(board) {
  let white = 0, black = 0;
  for (const [square, piece] of board) {
    if (piece.color === 'w' && square[1] === '1') white++;
    else if (piece.color === 'b' && square[1] === '8') black++;
  }
  return white < 4 || black < 4;
}

const REGION = [[0, 0], [1, 0], [0, 1], [1, 1]];

/**
 * A 2×2 region's score by its white and black pieces, and its rank (1 to 7).
 * The rank weights how far the region's pieces have pushed forward, so the
 * fight matters more in the centre and towards the enemy's back rank.
 */
const REGION_SCORES = [
  [
    none => 0,
    y => 1 + y,
    y => (y < 6 ? 2 + (6 - y) : 0),
    y => (y < 7 ? 3 + (7 - y) : 0),
    y => (y < 7 ? 3 + (7 - y) : 0),
  ],
  [y => 1 + (8 - y), y => 5 + Math.abs(4 - y), y => 4 + (7 - y), y => 5 + (7 - y)],
  [y => y > 2 ? 2 + (y - 2) : 0, y => 4 + (y - 1), () => 7],
  [y => y > 1 ? 3 + (y - 1) : 0, y => 5 + (y - 1)],
  [y => y > 1 ? 3 + (y - 1) : 0],
];

function regionScore(board, file, rank) {
  let white = 0, black = 0;
  for (const [dx, dy] of REGION) {
    const square = `${String.fromCharCode(97 + file + dx)}${rank + dy + 1}`;
    const piece = board.get(square);
    if (piece?.color === 'w') white++;
    else if (piece) black++;
  }
  return REGION_SCORES[white]?.[black]?.(rank + 1) ?? 0;
}

/** How mixed the two camps are over the board; a high score means the fight is joined. */
function mixedness(board) {
  let total = 0;
  for (let rank = 0; rank < 7; rank++)
    for (let file = 0; file < 7; file++) total += regionScore(board, file, rank);
  return total;
}

/** Where the middlegame and the endgame start in a game's positions. */
export function dividePhases(fens) {
  const boards = fens.map(boardOf);
  const middle = boards.findIndex(board =>
    majorsAndMinors(board) <= 10 || backRankSparse(board) || mixedness(board) > 150);
  const end = middle < 0 ? -1 : boards.findIndex(board => majorsAndMinors(board) <= 6);
  return { middle: middle >= 0 && end >= 0 && middle >= end ? -1 : middle, end };
}

/**
 * The phase a move was played in, from the position before it. Lichess's own
 * phases, with the tactics phase between the opening and the strategy.
 */
export function phaseOf(division, index) {
  if (division.end >= 0 && index >= division.end) return 'endgame';
  if (division.middle >= 0 && index >= division.middle) return 'strategy';
  return 'opening';
}

const accuracyOf = (moves, color) => {
  const accuracies = moves.filter(move => move.color === color).map(move => move.accuracy);
  if (!accuracies.length) return null;
  const mean = accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length;
  const harmonic = accuracies.length
    / accuracies.reduce((sum, value) => sum + 1 / Math.max(value, 1), 0);
  return (mean + harmonic) / 2;
};

/** The share of the tactical chances a side took: brilliant and great against misses. */
function chancesFound(moves) {
  const found = moves.filter(move => FOUND.has(move.moveClass)).length;
  const missed = moves.filter(move => move.moveClass === 'miss').length;
  return found + missed === 0 ? null : (100 * found) / (found + missed);
}

/** Each axis's score for a side, over the game's judged moves in order. */
export function playerProfile(moves, color) {
  const division = dividePhases(moves.map(move => move.previousPosition?.fen).filter(Boolean));
  const index = move => move.ply - 1;
  const inEndgame = move => division.end >= 0 && index(move) >= division.end;
  const inOpening = move => !inEndgame(move) && (division.middle < 0 || index(move) < division.middle);
  const own = moves.filter(move => move.color === color);
  const chances = move => {
    const chance = move.before?.whiteWinChance;
    if (typeof chance !== 'number') return 50;
    return move.color === 'w' ? chance : 100 - chance;
  };
  return {
    opening: accuracyOf(own.filter(inOpening), color),
    middlegame: accuracyOf(own.filter(move => !inOpening(move) && !inEndgame(move)), color),
    endgame: accuracyOf(own.filter(inEndgame), color),
    tactics: chancesFound(own),
    defense: accuracyOf(own.filter(move => chances(move) < WORSE_OFF), color),
    conversion: accuracyOf(own.filter(move => chances(move) > 100 - WORSE_OFF), color),
  };
}

/** The phases of a game, with the moves of each phase, for the summary. */
export function phaseBreakdown(moves) {
  const division = dividePhases(moves.map(move => move.previousPosition?.fen).filter(Boolean));
  const phases = [];
  let current = null;
  for (const move of moves) {
    const phase = phaseOf(division, move.ply - 1);
    if (!current || current.phase !== phase) {
      current = { phase, moves: [], accuracy: [] };
      phases.push(current);
    }
    current.moves.push(move);
    if (typeof move.accuracy === 'number') current.accuracy.push(move.accuracy);
  }
  for (const phase of phases) {
    const accuracies = phase.accuracy;
    phase.accuracy = accuracies.length
      ? accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length
      : null;
  }
  return phases;
}
