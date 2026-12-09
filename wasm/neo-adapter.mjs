// Bridge our validated chess.js/Stockfish searches to LichessNeo's actual
// judge, tactical findings and language templates. No Lichess API is used.
import { chessAt, formatVariation, isAutomaticGameOver, toWhite } from './analysis.mjs';
import { judge, withMiss, findings, themesOf, explanation, freshTold, winPercent,
  en, classMood, CLASS_COLORS, playerAccuracy, classCounts } from './vendor/lichessneo/coach.bundle.mjs';
import { ru, RU_LABELS, RU_THEMES, RU_CLASS_SENTENCES, RU_MATE_SENTENCE } from './neo-ru.mjs';

export { classMood, CLASS_COLORS, playerAccuracy, classCounts, RU_LABELS, RU_THEMES };
export const LABELS_EN = en.classLabels;
export const THEMES_EN = en.ui.themes;

// The sentence over the coach's comment, as Neo writes it: "{m} is best".
// The move's piece stands as a figurine, the way Neo shows it.
const FIGURINES = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };

function sanWithFigurines(san) {
  return san.split(/([KQRBN])/).map((text, index) =>
    index % 2 === 1 && FIGURINES[text] ? FIGURINES[text] : text).join('');
}

/**
 * The verdict's sentence, with the move's name in it. A mate that is also the
 * best move is announced as mate, as Neo does.
 */
export function verdictSentence(moveClass, san, language = 'ru') {
  const sentences = language === 'en' ? en.classSentences : RU_CLASS_SENTENCES;
  const mateSentence = language === 'en' ? en.mateSentence : RU_MATE_SENTENCE;
  const template = moveClass === 'best' && san?.endsWith('#') ? mateSentence : sentences[moveClass];
  if (!template) return '';
  const at = template.indexOf('{m}');
  if (at < 0) return template;
  return template.slice(0, at) + sanWithFigurines(san) + template.slice(at + 3);
}

const NO_THREATS = { before: null, after: null };
const whiteChance = score => score.kind === 'mate'
  ? (score.value > 0 ? 100 : score.value < 0 ? 0 : 50) : winPercent(score.value);
// A mate-0 score describes an already terminal position, never a searched
// legal root. Its winner must come from the board, not the sign of zero.
const validSearchScore = score => score && ['cp', 'mate'].includes(score.kind)
  && Number.isSafeInteger(score.value) && !(score.kind === 'mate' && score.value === 0);
const validSearch = search => search && validSearchScore(search.score) && Array.isArray(search.pv)
  && Number.isSafeInteger(search.depth) && search.depth >= 1;

function record(score, best, line, secondChance = null) {
  const result = { whiteWinChance: whiteChance(score), secondLineWinChance: secondChance,
    best: best || null, ...(line?.length ? { line: line.slice(0, 12) } : {}) };
  return score.kind === 'mate' ? { mate: score.value, ...result } : { cp: score.value, ...result };
}

// A terminal draw or checkmate is known without sending a go command. In a
// mate-0 record the winner is conveyed by whiteWinChance, not the sign of 0.
function terminalRecord(chess, game, ply) {
  if (!isAutomaticGameOver(chess, game.positionKeys.slice(0, ply + 1))) return null;
  if (chess.isCheckmate()) return { mate: 0, whiteWinChance: chess.turn() === 'w' ? 0 : 100,
    secondLineWinChance: null, best: null };
  return { cp: 0, whiteWinChance: 50, secondLineWinChance: null, best: null };
}

function beforeRecord(game, index, search) {
  const move = game.moves[index];
  if (!move || !validSearch(search) || !search.bestmove
      || search.bestmove !== search.pv[0] || !formatVariation(game, index, search.pv))
    throw new Error('Нет проверенного лучшего варианта до хода.');
  let secondChance = null;
  const second = search.second, bestWhite = toWhite(search.score, move.color);
  if (validSearch(second) && second.depth === search.depth && second.pv[0] !== search.bestmove
      && formatVariation(game, index, second.pv)) {
    const candidate = whiteChance(toWhite(second.score, move.color)), best = whiteChance(bestWhite);
    // A "second" line that scores better for the mover is not a comparable
    // MultiPV snapshot. Ignore it rather than manufacture a great move.
    if (move.color === 'w' ? candidate <= best + 1e-9 : candidate >= best - 1e-9) secondChance = candidate;
  }
  return record(bestWhite, search.bestmove, search.pv, secondChance);
}

function afterRecordFromPosition(game, index, positionResult) {
  const chess = chessAt(game, index + 1);
  const terminal = terminalRecord(chess, game, index + 1);
  if (terminal) return terminal;
  const search = positionResult?.search;
  if (!validSearch(search) || search.bestmove !== search.pv[0]
      || !formatVariation(game, index + 1, search.pv))
    throw new Error('Нет проверенного продолжения после хода.');
  return record(toWhite(search.score, chess.turn()), search.bestmove, search.pv);
}

function afterRecordFromForced(game, index, search) {
  const move = game.moves[index], chess = chessAt(game, index + 1);
  if (!validSearch(search) || search.bestmove !== move.lan
      || search.pv[0] !== move.lan || !formatVariation(game, index, search.pv))
    throw new Error('Нет проверенного варианта сыгранного хода.');
  const terminal = terminalRecord(chess, game, index + 1);
  if (terminal) return terminal;
  let score = toWhite(search.score, move.color);
  // The forced search starts BEFORE the move, whereas Neo expects its score
  // AFTER it. A winning mover has used one of its mating moves. The loser's
  // move does not consume one of the winner's. A nonterminal mate-in-one by
  // the mover is inconsistent and must not be presented as fact.
  if (score.kind === 'mate' && score.value * (move.color === 'w' ? 1 : -1) > 0) {
    if (Math.abs(score.value) <= 1) throw new Error('Матовая оценка не согласуется с позицией после хода.');
    score = { kind: 'mate', value: score.value - Math.sign(score.value) };
  }
  const reply = search.pv.slice(1);
  return record(score, reply[0], reply);
}

function isInconsistent(before, after, move) {
  const sign = move.color === 'w' ? 1 : -1;
  if ('cp' in before && 'cp' in after) {
    const difference = (after.cp - before.cp) * sign;
    // The independent position searches can fluctuate even for the chosen
    // best move; do not show a dramatically different score as settled fact.
    return before.best === move.lan ? Math.abs(difference) > 100 : difference > 15;
  }
  const chanceDifference = (after.whiteWinChance - before.whiteWinChance) * sign;
  // A move cannot improve on the best search in a consistent comparison. A
  // best move whose mate/non-mate scores conflict strongly is also unstable.
  return before.best === move.lan ? Math.abs(chanceDifference) > 10 : chanceDifference > 2;
}

function judged(game, index, before, after, previousMove) {
  const move = game.moves[index], prev = game.moves[index - 1];
  const ply = (move.number - 1) * 2 + (move.color === 'w' ? 1 : 2);
  const previousPosition = { ply: ply - 1, fen: chessAt(game, index).fen(),
    ...(prev ? { san: prev.san, uci: prev.lan } : {}) };
  const position = { ply, fen: chessAt(game, index + 1).fen(), san: move.san, uci: move.lan };
  const verdict = withMiss(judge({ previousPosition, position, before, after,
    previousMove: previousMove || null, book: false, chess960: false }));
  return { verdict, before, after, uncertain: isInconsistent(before, after, move), cache: new Map() };
}

/** Compare two searches from before the move (the manual/line review). */
export function neoFromComparison(game, index, result, previousMove = null) {
  return judged(game, index, beforeRecord(game, index, result.best),
    afterRecordFromForced(game, index, result.played), previousMove);
}

/** Compare independently analysed adjacent positions (the free board). */
export function neoFromPositions(game, index, before, after, previousMove = null) {
  return judged(game, index, beforeRecord(game, index, before.search),
    afterRecordFromPosition(game, index, after), previousMove);
}

/** Renderable coach content. Tokens are deliberately returned as data, not HTML. */
export function coachComment(review, language = 'ru', coach = 4) {
  if (!review || review.uncertain) return null;
  const key = `${language}:${coach}`;
  if (review.cache.has(key)) return review.cache.get(key);
  const selectedLanguage = language === 'en' ? en : ru;
  const context = { gameId: 'stockfish-tactical', coach, language: selectedLanguage };
  const details = { opening: '', threats: NO_THREATS, turning: false, recent: new Set() };
  const found = findings(review.verdict, selectedLanguage, NO_THREATS, freshTold());
  const parts = explanation(review.verdict, context, details).filter(part => part.text);
  const result = { parts, themes: themesOf(found),
    drawing: (found.fact?.drawing || found.followUp?.drawing)?.marks || [],
    mood: classMood(review.verdict.moveClass) || 'neutral' };
  review.cache.set(key, result);
  return result;
}

// A safe, readable equivalent for the downloadable plain-text report. The
// actual panel renders the same tokens as DOM nodes and interactive chips.
const PLAIN_GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PLAIN_PIECES = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
};
const PLAIN_PIECE_NAMES = {
  wk: 'белый король', wq: 'белый ферзь', wr: 'белая ладья', wb: 'белый слон', wn: 'белый конь', wp: 'белая пешка',
  bk: 'чёрный король', bq: 'чёрный ферзь', br: 'чёрная ладья', bb: 'чёрный слон', bn: 'чёрный конь', bp: 'чёрная пешка',
};
export function plainCoachText(text) {
  return text.replace(/\[\[(\w):([^\]]+)\]\]/g, (_, kind, value) => {
    if (kind === 'p') {
      const name = PLAIN_PIECE_NAMES[value];
      return name ? `${PLAIN_PIECES[value] || ''} (${name})` : value;
    }
    if (kind === 's') return value;
    if (kind === 'o') {
      const [piece, square] = value.split(':');
      return `${PLAIN_PIECES[piece] || ''}${square || ''}`;
    }
    if (kind === 'm') {
      const [color, san] = value.split(':');
      const move = (san || color).split('@')[0];
      return move;
    }
    if (kind === 'n') {
      const parts = value.split(':');
      const number = parts.shift();
      const color = parts.shift();
      const san = parts.join(':').split('@')[0];
      return `${number} ${san}`.trim();
    }
    return value;
  });
}

/** The same coach text as one plain paragraph, without the render tokens. */
export function plainCoachComment(review, language = 'ru', coach = 4) {
  const comment = coachComment(review, language, coach);
  if (!comment) return null;
  return comment.parts.map(part => plainCoachText(part.text)).filter(Boolean).join(' ');
}
