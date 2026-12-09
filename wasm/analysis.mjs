// Chess facts and conservative, template-based explanations. No external API.
import { Chess } from './vendor/chess.mjs';

export const MAX_PLIES = 400;
const MAX_PGN_CHARS = 1_000_000;
const PIECE_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const PIECES = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const PIECE_GENITIVE = { p: 'пешек', n: 'коней', b: 'слонов', r: 'ладей', q: 'ферзей' };
const CENTER = new Set(['d4', 'e4', 'd5', 'e5']);

function opposite(color) { return color === 'w' ? 'b' : 'w'; }
function side(color) { return color === 'w' ? 'белые' : 'чёрные'; }
function opponentGenitive(color) { return color === 'w' ? 'чёрных' : 'белых'; }

// Prevent non-chess variants and invalid custom positions from reaching the C++
// move generator. This checks useful necessary conditions, not reachability
// from the normal starting position or the history before a custom FEN.
function validateStart(fen) {
  if (fen.length > 256) throw new Error('Слишком длинная FEN: максимум 256 символов.');
  const fields = fen.trim().split(/\s+/);
  // Keep counters representable by the engine even for hostile input.
  if (fields.length !== 6 || !/^\d+$/.test(fields[4]) || !/^\d+$/.test(fields[5])
      || Number(fields[4]) > 10000 || Number(fields[5]) > 10000)
    throw new Error('Начальная FEN должна содержать шесть полей и разумные счётчики ходов.');
  const chess = new Chess(fen);
  const has = (square, color, type) => {
    const piece = chess.get(square);
    return piece && piece.color === color && piece.type === type;
  };
  // The engine assumes a rook really exists for every castling right.
  for (const [right, color, king, rook] of [
    ['K', 'w', 'e1', 'h1'], ['Q', 'w', 'e1', 'a1'],
    ['k', 'b', 'e8', 'h8'], ['q', 'b', 'e8', 'a8'],
  ]) {
    if (fields[2].includes(right) && !(has(king, color, 'k') && has(rook, color, 'r')))
      throw new Error('В FEN указана невозможная рокировка: король или ладья отсутствуют.');
  }
  if (fields[3] !== '-') {
    const file = fields[3][0], whiteToMove = fields[1] === 'w';
    const pawnSquare = file + (whiteToMove ? '5' : '4');
    const startSquare = file + (whiteToMove ? '7' : '2');
    if (chess.get(fields[3]) || chess.get(startSquare)
        || !has(pawnSquare, whiteToMove ? 'b' : 'w', 'p'))
      throw new Error('В FEN указано невозможное взятие на проходе.');
  }
  const pieces = { w: 0, b: 0 }, pawns = { w: 0, b: 0 }, kings = {};
  for (const rank of chess.board()) for (const piece of rank) {
    if (!piece) continue;
    pieces[piece.color]++;
    if (piece.type === 'p') pawns[piece.color]++;
    if (piece.type === 'k') kings[piece.color] = piece.square;
  }
  if (pieces.w > 16 || pieces.b > 16 || pawns.w > 8 || pawns.b > 8)
    throw new Error('В начальной позиции слишком много фигур или пешек.');
  const previous = opposite(chess.turn());
  if (chess.isAttacked(kings[previous], chess.turn()))
    throw new Error('В начальной позиции король стороны, только что ходившей, находится под шахом.');
  return chess;
}

// A standalone FEN is useful for analysis before any move has been played.
// Apply the same engine-safety checks used for a PGN starting position.
export function parsePosition(fen) {
  if (typeof fen !== 'string' || !fen.trim()) throw new Error('Вставьте позицию в формате FEN.');
  let chess;
  try { chess = validateStart(fen); }
  catch (error) { throw new Error(`Не удалось прочитать FEN: ${error.message}`); }
  return { headers: {}, initialFen: chess.fen(), moves: [], positionKeys: [repetitionKey(chess)] };
}

export function parseGame(pgn) {
  if (typeof pgn !== 'string' || !pgn.trim()) throw new Error('Вставьте текст партии в формате PGN.');
  if (pgn.length > MAX_PGN_CHARS) throw new Error('PGN слишком большой: максимум 1 миллион символов.');
  // Validate a custom starting position before the PGN parser generates moves;
  // in particular, a bogus castling right must never reach Stockfish.
  const fenTag = pgn.match(/^\s*\[fen\s+"([^"\r\n]+)"\s*\]/im);
  if (fenTag) validateStart(fenTag[1]);
  const chess = new Chess();
  try { chess.loadPgn(pgn); }
  catch (error) { throw new Error(`Не удалось прочитать PGN или найден недопустимый ход: ${error.message}`); }
  const headers = chess.getHeaders();
  const variantEntry = Object.entries(headers).find(([key]) => key.toLowerCase() === 'variant');
  const variant = variantEntry && variantEntry[1];
  if (variant && !['standard', 'chess', 'normal'].includes(variant.toLowerCase().trim()))
    throw new Error('Поддерживаются только обычные шахматы, не Chess960 и другие варианты.');
  const moves = chess.history({ verbose: true });
  if (!moves.length) throw new Error('В PGN нет ходов для анализа.');
  if (moves.length > MAX_PLIES) throw new Error(`Максимальная длина партии — ${MAX_PLIES} полуходов.`);
  const initialFen = moves[0].before;
  const replay = validateStart(initialFen);
  const normalized = [], positionKeys = [repetitionKey(replay)];
  for (const original of moves) {
    if (isAutomaticGameOver(replay, positionKeys))
      throw new Error('PGN содержит ходы после окончания партии.');
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(original.lan || ''))
      throw new Error('PGN содержит недопустимый или пустой ход.');
    let move;
    try { move = replay.move({ from: original.from, to: original.to, promotion: original.promotion }); }
    catch (_) { throw new Error(`Недопустимый ход: ${original.san}`); }
    if (!move) throw new Error(`Недопустимый ход: ${original.san}`);
    normalized.push(normalizeMove(move));
    positionKeys.push(repetitionKey(replay));
  }
  return { headers, initialFen, moves: normalized, positionKeys };
}

export function normalizeMove(move) {
  return {
    color: move.color, from: move.from, to: move.to, piece: move.piece,
    captured: move.captured, promotion: move.promotion, flags: move.flags,
    san: move.san, lan: move.lan, before: move.before, after: move.after,
    number: Number(move.before.split(' ')[5]),
  };
}

// Repetition depends on legal en-passant availability, side and castling,
// not the move counters. chess.js's fen() omits a pinned en-passant capture.
export function repetitionKey(chess) { return chess.fen().split(' ').slice(0, 4).join(' '); }

// Threefold/50 moves can be claimed but are not automatic. Keep this shared
// between PGN validation and interactive variations so neither silently stops
// a still-playable game or sends moves after a forced ending to Stockfish.
export function isAutomaticGameOver(chess, positionKeys) {
  const currentKey = positionKeys[positionKeys.length - 1];
  const repetitions = positionKeys.filter(key => key === currentKey).length;
  return chess.isCheckmate() || chess.isStalemate() || chess.isInsufficientMaterial()
    || repetitions >= 5 || Number(chess.fen().split(' ')[4]) >= 150;
}

// Replay from the actual initial position to retain repetition history. A FEN
// alone contains the 50-move counter but not prior occurrences of a position.
export function chessAt(game, plyCount) {
  const chess = new Chess(game.initialFen);
  for (let i = 0; i < plyCount; i++) {
    const move = game.moves[i];
    chess.move({ from: move.from, to: move.to, promotion: move.promotion });
  }
  return chess;
}

export function positionCommand(game, plyCount) {
  const moves = game.moves.slice(0, plyCount).map(move => move.lan);
  return `position fen ${game.initialFen}${moves.length ? ` moves ${moves.join(' ')}` : ''}`;
}

// Return only exact, single-PV search reports; aspiration-window bounds are not
// comparable scores. Final selection must also match the emitted bestmove.
export function parseUciInfo(line, allLines = false) {
  const words = line.trim().split(/\s+/);
  if (words[0] !== 'info' || words.includes('lowerbound') || words.includes('upperbound')) return null;
  const get = key => { const i = words.indexOf(key); return i >= 0 ? words[i + 1] : undefined; };
  const scoreIndex = words.indexOf('score'), pvIndex = words.indexOf('pv');
  const multipv = Number(get('multipv') || 1);
  if (scoreIndex < 0 || pvIndex < 0 || !Number.isInteger(multipv) || multipv < 1 || (!allLines && multipv !== 1)) return null;
  const kind = words[scoreIndex + 1], value = Number(words[scoreIndex + 2]);
  const depth = Number(get('depth'));
  const pv = words.slice(pvIndex + 1);
  if (!['cp', 'mate'].includes(kind) || !Number.isSafeInteger(value) || !Number.isSafeInteger(depth)
      || depth < 1 || !pv.length || pv.some(move => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) return null;
  const info = { score: { kind, value }, depth, pv, nodes: Number(get('nodes')) || 0, time: Number(get('time')) || 0 };
  return allLines ? { ...info, multipv } : info;
}

export function toWhite(score, color) {
  const value = score.value * (color === 'w' ? 1 : -1);
  return { kind: score.kind, value: value === 0 ? 0 : value };
}

export function scoreText(score) {
  if (!score) return 'нет оценки';
  if (score.kind === 'mate') {
    if (score.value === 0) return 'мат';
    const n = Math.abs(score.value), last = n % 10, lastTwo = n % 100;
    const noun = lastTwo >= 11 && lastTwo <= 14 ? 'ходов' : last === 1 ? 'ход' : last >= 2 && last <= 4 ? 'хода' : 'ходов';
    return `мат для ${score.value > 0 ? 'белых' : 'чёрных'} через ${n} ${noun}`;
  }
  const value = score.value / 100;
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
}

export function advantageText(whiteScore) {
  if (!whiteScore) return 'Оценка недоступна.';
  if (whiteScore.kind === 'mate') return `Движок показывает ${scoreText(whiteScore)}.`;
  const amount = Math.abs(whiteScore.value);
  if (amount < 25) return 'Оценка близка к равной.';
  const who = whiteScore.value > 0 ? 'белых' : 'чёрных';
  if (amount < 75) return `Небольшой перевес у ${who}.`;
  if (amount < 200) return `По оценке движка преимущество у ${who}.`;
  return `По оценке движка большой перевес у ${who}.`;
}

// Validate every move of an engine PV, including those not displayed. Do not
// present a truncated illegal line as though it were a valid continuation.
export function formatVariation(game, plyCount, uciMoves, limit = 10) {
  const chess = chessAt(game, plyCount), san = [];
  for (let i = 0; i < uciMoves.length; i++) {
    const uci = uciMoves[i];
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
    const number = chess.fen().split(' ')[5], color = chess.turn();
    let move;
    try { move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); }
    catch (_) { return null; }
    if (!move) return null;
    if (i < limit) san.push(`${color === 'w' ? `${number}. ` : i === 0 ? `${number}... ` : ''}${move.san}`);
  }
  return san.join(' ') + (uciMoves.length > limit ? ' …' : '');
}

function material(chess) {
  const counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const rank of chess.board()) for (const piece of rank)
    if (piece && piece.type !== 'k') counts[piece.color][piece.type]++;
  let points = 0;
  const extra = { w: [], b: [] };
  for (const type of Object.keys(PIECE_POINTS)) {
    const delta = counts.w[type] - counts.b[type];
    points += delta * PIECE_POINTS[type];
    if (delta) extra[delta > 0 ? 'w' : 'b'].push(`${PIECE_GENITIVE[type]} +${Math.abs(delta)}`);
  }
  if (!extra.w.length && !extra.b.length) return 'Материал равен по составу.';
  const detail = ['w', 'b'].filter(color => extra[color].length).map(color => `${side(color)}: ${extra[color].join(', ')}`).join('; ');
  const balance = points === 0 ? 'баланс 0' : `${side(points > 0 ? 'w' : 'b')} +${Math.abs(points)}`;
  return `Материал: ${detail}. Условный баланс ${balance} (пешка 1, лёгкая фигура 3, ладья 5, ферзь 9); это не оценка движка.`;
}

function isPassedPawn(chess, square, color) {
  const file = square.charCodeAt(0) - 97, rank = Number(square[1]);
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color === color) continue;
    const f = p.square.charCodeAt(0) - 97, r = Number(p.square[1]);
    if (Math.abs(file - f) <= 1 && (color === 'w' ? r > rank : r < rank)) return false;
  }
  return true;
}

function openRookFile(chess, square) {
  return !chess.board().some(row => row.some(p => p && p.type === 'p' && p.square[0] === square[0]));
}

export function positionFacts(game, index) {
  const move = game.moves[index], before = chessAt(game, index), after = chessAt(game, index + 1);
  const facts = [];
  if (move.captured) {
    const name = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя' }[move.captured];
    facts.push(`${side(move.color) === 'белые' ? 'Белые' : 'Чёрные'} взяли ${name}${move.flags.includes('e') ? ' на проходе' : ` на ${move.to}`}.`);
  }
  if (move.promotion) facts.push(`Пешка превратилась в фигуру: ${PIECES[move.promotion]}.`);
  if (move.flags.includes('k') || move.flags.includes('q')) facts.push('Сделана рокировка.');
  if (after.isCheckmate()) facts.push(`Мат: победили ${side(move.color)}.`);
  else if (after.isStalemate()) facts.push('Пат: партия заканчивается вничью.');
  else if (after.isCheck()) facts.push(`После хода королю ${opponentGenitive(move.color)} объявлен шах.`);
  if (!after.isCheckmate() && !after.isStalemate()) {
    const key = game.positionKeys[index + 1];
    const repetitions = game.positionKeys.slice(0, index + 2).filter(item => item === key).length;
    const halfmoves = Number(after.fen().split(' ')[4]);
    if (after.isInsufficientMaterial()) facts.push('Недостаточно материала для мата: ничья.');
    else if (repetitions >= 5) facts.push('Пятикратное повторение позиции: ничья автоматически.');
    else if (halfmoves >= 150) facts.push('75 ходов без взятия и хода пешкой: ничья автоматически.');
    else {
      if (repetitions >= 3) facts.push('Позиция повторилась не менее трёх раз: ничью можно заявить; она не объявляется автоматически.');
      if (halfmoves >= 100) facts.push('Прошло 50 ходов без взятия и хода пешкой: ничью можно заявить.');
    }
  }
  if (CENTER.has(move.to)) facts.push(`Фигура заняла центральное поле ${move.to}.`);
  if (move.piece === 'p' && !move.promotion && isPassedPawn(after, move.to, move.color)
      && !isPassedPawn(before, move.from, move.color))
    facts.push(`Пешка на ${move.to} стала проходной: впереди нет пешек соперника на её и соседних вертикалях.`);
  if (move.piece === 'r' && openRookFile(after, move.to))
    facts.push(`Ладья на ${move.to} стоит на открытой вертикали: на ней нет пешек.`);
  const targets = [];
  for (const row of after.board()) for (const piece of row) {
    if (piece && piece.color !== move.color && piece.type !== 'k'
        && after.attackers(piece.square, move.color).includes(move.to)) targets.push(piece);
  }
  if (targets.length) {
    const list = targets.slice(0, 2).map(p => `${PIECES[p.type]} ${p.square}`).join(', ');
    facts.push(`Фигура на ${move.to} держит под ударом: ${list}${targets.length > 2 ? ' и другие фигуры' : ''}. Законность и выгоду взятия нужно проверять расчётом.`);
  }
  if (after.attackers(move.to, opposite(move.color)).length && move.piece !== 'k')
    facts.push(`Поле ${move.to} находится под ударом соперника; само по себе это не означает потери фигуры.`);
  facts.push(material(after));
  return facts;
}

// Describe an immediate reply only when it is explicitly present in the
// already-validated PV. This is a possible line, not a forced prediction.
export function continuationFact(game, index, pv) {
  if (pv.length < 2) return null;
  const chess = chessAt(game, index);
  const play = uci => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  try {
    play(pv[0]);
    const number = chess.fen().split(' ')[5], color = chess.turn(), reply = play(pv[1]);
    if (!reply) return null;
    const label = `${number}${color === 'w' ? '.' : '...'} ${reply.san}`;
    if (chess.isCheckmate()) return `В найденном продолжении ${label} ставит мат.`;
    if (reply.captured) {
      const name = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя' }[reply.captured];
      return `В найденном продолжении соперник может взять ${name} ходом ${label}${reply.flags.includes('e') ? ' на проходе' : ` на ${reply.to}`}${chess.isCheck() ? ' с шахом' : ''}.`;
    }
    if (chess.isCheck()) return `В найденном продолжении соперник может ответить шахом: ${label}.`;
  } catch (_) { return null; }
  return null;
}

export function compareSearches(best, played, playedMove) {
  if (playedMove === best.bestmove) return { title: 'Лучший найденный ход', detail: 'Сыгранный ход совпал с рекомендацией движка.' };
  const a = best.score, b = played.score;
  if (a.kind === 'cp' && b.kind === 'cp') {
    const delta = a.value - b.value;
    if (delta < -15) return { title: 'Оценка нестабильна', detail: 'При отдельной проверке сыгранный ход оценён выше первоначального лучшего. Увеличьте время расчёта.' };
    const loss = Math.max(0, delta), units = (loss / 100).toFixed(2);
    const title = loss < 20 ? 'Близко к лучшему' : loss < 60 ? 'Неточность' : loss < 150 ? 'Ошибка' : 'Серьёзная ошибка';
    return { title, detail: `Разница с лучшим найденным вариантом — примерно ${units} пешки. Классификация условная и зависит от времени поиска.` };
  }
  if (a.kind === 'mate' && a.value > 0 && !(b.kind === 'mate' && b.value > 0))
    return { title: 'Матовая возможность', detail: 'В рекомендуемом варианте движок нашёл мат; при проверке сыгранного хода такого мата не нашёл. Это ограниченный расчёт, а не доказательство отсутствия мата.' };
  if (b.kind === 'mate' && b.value < 0 && !(a.kind === 'mate' && a.value < 0))
    return { title: 'Допущен мат', detail: 'В продолжении после сыгранного хода движок нашёл мат соперника. Проверьте показанный вариант.' };
  if ((a.kind === 'mate' && b.kind === 'mate' && Math.sign(a.value) === Math.sign(b.value)))
    return { title: 'Мат в обоих вариантах', detail: 'Движок показывает мат в обоих продолжениях; расстояние до мата может отличаться.' };
  return { title: 'Сравнение матовых оценок', detail: 'Оценки с матом нельзя надёжно перевести в обычную разницу пешек. Сравните показанные варианты и увеличьте время.' };
}
