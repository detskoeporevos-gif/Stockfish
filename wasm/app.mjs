import { Chessground } from './vendor/chessground/chessground.min.js';
import { MAX_PLIES, parseGame, parsePosition, scoreText, advantageText, toWhite, formatVariation,
  isAutomaticGameOver, positionCommand } from './analysis.mjs';
import { createTree, emptyGame, pathTo, lineThrough, gameForLine, positionForNode,
  legalMoves, playMove, playVariation, pgnForLine } from './game-tree.mjs';
import { EngineClient, analyzeMove, Cancelled } from './engine-client.mjs';
import { plainCoachComment, RU_LABELS, CLASS_COLORS } from './neo-adapter.mjs';
import { refreshNeo } from './neo-tree.mjs';
import { ReviewPanel, moveClassSymbol } from './neo-ui.mjs';
import { loadOpenings } from './neo-openings.mjs';

const SAMPLE = `[Event "Учебный пример"]
[White "Белые"]
[Black "Чёрные"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
const $ = id => document.getElementById(id);
// The engine is never asked to hurry: a shorter search gives unstable
// evaluations and makes the coach's verdict unreliable.
const MINIMUM_SEARCH_TIME = 1500;
const el = Object.fromEntries(['board', 'board-column', 'position-title', 'turn-label', 'white-player', 'black-player',
  'move-counter', 'first', 'previous', 'next', 'last', 'flip', 'move-form', 'move-input', 'new-game', 'download-pgn',
  'pgn', 'pgn-file', 'pgn-hint', 'sample', 'load', 'time', 'threads', 'profile', 'profile-file',
  'profile-message', 'download-settings', 'settings-summary', 'analyze-position', 'analyze-all', 'analyze-one',
  'stop', 'status', 'progress-track', 'progress-bar', 'move-list', 'results-note', 'download', 'insight-content',
  'eval-bar', 'eval-white', 'eval-label', 'engine-score', 'engine-depth', 'engine-line', 'engine-line-label',
  'engine-pv-score', 'engine-heading', 'auto-analysis', 'settings-toggle', 'fen-display', 'line-pgn',
  'promotion-dialog', 'promotion-cancel'].map(id => [id, $(id)]));
const state = { tree: null, selected: null, recommendationFor: null, source: '', orientation: 'white', resultConfig: '', resultDescription: '',
  customIni: null, customIniName: '', exportedIni: null, readingFile: false, pendingPromotion: null,
  autoEnabled: true, engine: null, engineKey: '', engineTree: null, engineExport: null,
  active: null, pending: null, draining: false, live: null, shownArrow: null, retry: null, retryResult: null,
  boardNode: null, boardTree: null, boardOrientation: '', boardLocked: null, forceBoardReset: false };

const ground = Chessground(el.board, {
  coordinates: true,
  coordinatesOnSquares: false,
  disableContextMenu: true,
  blockTouchScroll: true,
  animation: { enabled: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 180 },
  movable: { free: false, rookCastle: false, events: { after: onBoardMove } },
  premovable: { enabled: false },
  drawable: { enabled: true, onChange: shapes => {
    if (state.selected) state.selected.shapes = shapes.map(shape => ({ ...shape }));
  } },
});

const reviewPanel = new ReviewPanel({
  state: () => state,
  redraw: () => renderAll(),
  select: item => setSelected(item),
  next: () => setSelected(state.selected.children[0]),
  best: showBest,
  retry: startRetry,
  hint: retryHint,
  cancelRetry,
  chip: playCoachChip,
  explain: () => $('insight-panel').scrollIntoView({ block: 'start', behavior: 'smooth' }),
  openGame: game => openRemoteGame(game),
});

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function status(message, error = false) {
  el.status.textContent = message;
  el.status.classList.toggle('error', error);
}
function headerValue(key, fallback) {
  const name = state.tree && state.tree.headers[key];
  return name && name !== '?' ? name : fallback;
}
function moveLabel(move) { return `${move.number}${move.color === 'w' ? '.' : '...'} ${move.san}`; }
function scoreFromRecord(value) {
  return value ? ('mate' in value ? { kind: 'mate', value: value.mate } : { kind: 'cp', value: value.cp }) : null;
}
function compactScore(score) {
  if (!score) return '—';
  if (score.kind === 'mate') return score.value === 0 ? '#' : `${score.value < 0 ? '−' : ''}#${Math.abs(score.value)}`;
  return `${score.value >= 0 ? '+' : '−'}${(Math.abs(score.value) / 100).toFixed(2)}`;
}
function gaugeScore(score) {
  if (!score || score.kind === 'mate') return compactScore(score);
  const pawns = Math.abs(score.value) / 100;
  return `${score.value < 0 ? '−' : '+'}${pawns >= 10 ? Math.round(pawns) : pawns.toFixed(1)}`;
}
function qualityClass(title) {
  if (['Серьёзная ошибка', 'Допущен мат'].includes(title)) return 'bad';
  if (['Ошибка', 'Неточность', 'Матовая возможность'].includes(title)) return 'warning';
  if (['Оценка нестабильна', 'Сравнение матовых оценок'].includes(title)) return 'unstable';
  return '';
}
function qualityMark(title) {
  return ({ 'Лучший найденный ход': '✓', 'Близко к лучшему': '✓', 'Неточность': '?!', 'Ошибка': '?',
    'Серьёзная ошибка': '??', 'Матовая возможность': '?', 'Допущен мат': '??',
    'Оценка нестабильна': '≈', 'Сравнение матовых оценок': '≈', 'Мат в обоих вариантах': '#' })[title] || '•';
}

// Every arrow must start in the displayed position. A comparison result is
// rooted *before* its move: use it only at the parent, or show its validated
// reply after the played move. Never draw that prior best move over the child.
function engineView(current, position) {
  if (state.retry && state.retry.base === current)
    return { score: null, depth: null, line: 'Найдите ход самостоятельно.', lineLabel: 'ПОПРОБУЙТЕ САМИ', origin: 'Задача тренера', arrow: null };
  if (isAutomaticGameOver(position.chess, position.game.positionKeys)) {
    const reason = position.chess.isCheckmate() ? 'Мат. Партия окончена.' : 'Партия окончена вничью.';
    return { score: null, depth: null, line: reason, lineLabel: 'ПАРТИЯ ОКОНЧЕНА', origin: 'Позиция завершена', arrow: null };
  }
  const preferred = state.recommendationFor?.parent === current && state.recommendationFor.result
    ? state.recommendationFor : null;
  const live = state.live?.tree === state.tree && state.live.node === current ? state.live : null;
  if (!preferred && (live || current.positionResult)) {
    const result = live || current.positionResult;
    return { score: result.white, depth: result.search.depth, line: result.line,
      lineLabel: 'ЛУЧШИЙ НАЙДЕННЫЙ ВАРИАНТ', origin: live ? 'Текущий расчёт' : 'Расчёт текущей позиции', arrow: result.search.bestmove };
  }
  // During a fresh automatic search do not substitute a result rooted in a
  // different position, even for a moment. Cached results for this exact node
  // may be displayed until the first new validated info arrives.
  const searchingPosition = [state.pending, state.active].some(task =>
    task && !task.cancelled && task.mode === 'auto' && task.tree === state.tree && task.node === current);
  if (!preferred && searchingPosition) return { score: null, depth: null, line: 'Расчёт текущей позиции…',
    lineLabel: 'ЛУЧШИЙ НАЙДЕННЫЙ ВАРИАНТ', origin: 'Локальный анализ', arrow: null };
  const evaluatedChild = preferred || current.children.find(child => child.result);
  if (evaluatedChild) {
    const result = evaluatedChild.result;
    return { score: result.bestWhite, depth: result.best.depth, line: result.bestLine,
      lineLabel: `ПОИСК ПЕРЕД ${moveLabel(evaluatedChild.move).toUpperCase()}`,
      origin: 'Расчёт перед следующим ходом', arrow: result.best.bestmove };
  }
  if (current.result) {
    const result = current.result, reply = result.played.pv.slice(1);
    const line = reply.length ? formatVariation(position.game, position.line.length, reply) : null;
    // The forced search is rooted before the move. The adapter adjusts a
    // winning mate's distance for the position shown after it; a raw mate
    // score from the earlier root would be off by one.
    const after = scoreFromRecord(current.neo?.after)
      || (result.playedWhite.kind === 'cp' ? result.playedWhite : null);
    return { score: after, depth: result.played.depth,
      line: line || 'Продолжение после хода не найдено.', lineLabel: 'ВОЗМОЖНОЕ ПРОДОЛЖЕНИЕ',
      origin: 'Оценка сыгранного хода', arrow: line ? reply[0] : null };
  }
  return { score: null, depth: null, line: state.autoEnabled ? 'Ожидание анализа…' : 'Включите автоанализ или запустите расчёт.',
    lineLabel: 'ЛУЧШИЙ НАЙДЕННЫЙ ВАРИАНТ', origin: state.autoEnabled ? 'Локальный анализ' : 'Автоанализ выключен', arrow: null };
}
function renderEngine(view) {
  const score = view.score;
  el['engine-score'].textContent = compactScore(score);
  el['engine-pv-score'].textContent = compactScore(score);
  el['engine-depth'].textContent = score ? `Глубина ${view.depth} · ${view.origin}` : view.origin;
  el['engine-depth'].title = el['engine-depth'].textContent;
  el['engine-line-label'].textContent = view.lineLabel;
  el['engine-line'].textContent = view.line;
  state.shownArrow = view.arrow || null;
  el['engine-line'].disabled = !state.shownArrow || state.readingFile || !!state.pendingPromotion;
  el['engine-line'].title = state.shownArrow ? 'Сыграть первый ход варианта' : view.line;
  let whitePart = .5;
  if (score) {
    whitePart = score.kind === 'mate' ? (score.value > 0 ? 1 : score.value < 0 ? 0 : .5)
      : 1 / (1 + Math.exp(-Math.max(-2000, Math.min(2000, score.value)) / 200));
  }
  el['eval-white'].style.height = `${(whitePart * 100).toFixed(1)}%`;
  el['eval-label'].textContent = gaugeScore(score);
  el['eval-bar'].classList.toggle('black-advantage', !!score && score.value < 0);
  el['eval-bar'].setAttribute('aria-label', score ? `Оценка со стороны белых: ${scoreText(score)}. ${view.origin}.` : 'Оценка пока недоступна');
  el['eval-bar'].title = score ? `${scoreText(score)} · оценка за белых` : 'Оценка появится после анализа';
}
function arrowShapes(view) {
  const engine = view.arrow && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(view.arrow)
    ? [{ orig: view.arrow.slice(0, 2), dest: view.arrow.slice(2, 4), brush: 'paleBlue' }] : [];
  return state.retry ? engine : [...engine, ...reviewPanel.drawings(state.selected?.neo)];
}
function renderBoard(position, view) {
  const current = state.selected, chess = position.chess, locked = state.readingFile;
  const automaticEnd = isAutomaticGameOver(chess, position.game.positionKeys);
  const destinations = new Map();
  if (!locked && !state.pendingPromotion && !automaticEnd && current.ply < MAX_PLIES) {
    for (const move of chess.moves({ verbose: true })) {
      const targets = destinations.get(move.from) || [];
      if (!targets.includes(move.to)) targets.push(move.to);
      destinations.set(move.from, targets);
    }
  }
  const turnColor = chess.turn() === 'w' ? 'white' : 'black';
  const boardLocked = locked || !!state.pendingPromotion;
  const boardChanged = state.boardNode !== current || state.boardTree !== state.tree
    || state.boardOrientation !== state.orientation || state.boardLocked !== boardLocked || state.forceBoardReset;
  if (boardChanged) {
    ground.selectSquare(null);
    ground.set({
      fen: chess.fen(), orientation: state.orientation, turnColor,
      check: chess.isCheck(), lastMove: current.move ? [current.move.from, current.move.to] : undefined,
      movable: { color: destinations.size ? turnColor : undefined, dests: destinations },
      drawable: { shapes: current.shapes, autoShapes: arrowShapes(view) },
    });
    state.boardNode = current; state.boardTree = state.tree; state.boardOrientation = state.orientation;
    state.boardLocked = boardLocked; state.forceBoardReset = false;
  } else ground.set({ drawable: { autoShapes: arrowShapes(view) } });
  el['board-column'].classList.toggle('flipped', state.orientation === 'black');
  el['board-column'].classList.toggle('has-player-names', ['White', 'Black'].some(key => {
    const name = state.tree.headers[key]; return name && name !== '?';
  }));
  el['fen-display'].value = chess.fen();
  el.board.setAttribute('aria-label', `Позиция ${current.move ? `после ${moveLabel(current.move)}` : 'в начале партии'}. FEN: ${chess.fen()}`);
  el['position-title'].textContent = current.move ? `После ${moveLabel(current.move)}` : 'Начальная позиция';
  let turn = chess.turn() === 'w' ? 'Ход белых' : 'Ход чёрных';
  if (chess.isCheckmate()) turn = `Мат · победили ${chess.turn() === 'w' ? 'чёрные' : 'белые'}`;
  else if (chess.isStalemate()) turn = 'Пат · ничья';
  else if (automaticEnd) turn = 'Партия завершена · ничья';
  else {
    if (chess.isCheck()) turn += ' · шах';
    if (current.ply >= MAX_PLIES) turn += ' · предел 400 полуходов';
  }
  el['turn-label'].textContent = turn;
  el['white-player'].textContent = headerValue('White', 'Белые');
  el['black-player'].textContent = headerValue('Black', 'Чёрные');
  el['white-player'].title = el['white-player'].textContent;
  el['black-player'].title = el['black-player'].textContent;
  el['analyze-position'].disabled = locked || automaticEnd || !!state.retry;
  el['analyze-one'].disabled = locked || !current.move || !!state.retry;
  el['analyze-all'].disabled = locked || lineThrough(current).length === 0 || !!state.retry;
  el['move-input'].disabled = locked;
  el['move-form'].querySelector('button').disabled = locked;
}
function setSelected(current, recommendationFor = null) {
  if (!state.tree || !current || state.pendingPromotion || state.readingFile) return;
  const changed = current !== state.selected;
  if (state.retry && current !== state.retry.base) state.retry = null;
  if (changed) state.retryResult = null;
  state.selected = current;
  state.recommendationFor = recommendationFor;
  if (changed) { state.live = null; scheduleAuto(); }
  renderAll();
  const selected = el['move-list'].querySelector('.move-row.selected');
  if (selected) {
    const top = selected.offsetTop - el['move-list'].offsetTop;
    if (top < el['move-list'].scrollTop) el['move-list'].scrollTop = top;
    else if (top + selected.offsetHeight > el['move-list'].scrollTop + el['move-list'].clientHeight)
      el['move-list'].scrollTop = top + selected.offsetHeight - el['move-list'].clientHeight;
  }
}
function renderLine(first, depth = 0) {
  const line = node('div', 'move-line');
  let current = first, firstInLine = true;
  while (current) {
    const move = current.move, result = current.result, review = current.neo;
    const neoClass = review ? review.verdict.moveClass : null;
    const label = neoClass ? RU_LABELS[neoClass] : result?.comparison.title;
    const button = node('button', `move-row${current === state.selected ? ' selected' : ''}`);
    button.type = 'button';
    button.dataset.color = move.color;
    button.setAttribute('aria-pressed', String(current === state.selected));
    button.setAttribute('aria-label', `${moveLabel(move)}${label ? ` — ${label}` : ''}`);
    button.title = label ? `${moveLabel(move)} · ${label}` : moveLabel(move);
    if (move.color === 'w' || firstInLine)
      button.append(node('span', 'move-number', `${move.number}${move.color === 'w' ? '.' : '...'} `));
    button.append(node('span', 'move-san', move.san));
    if (neoClass) {
      const badge = node('span', 'move-quality', moveClassSymbol(review));
      badge.style.color = CLASS_COLORS[neoClass]; button.append(badge);
    } else if (result) button.append(node('span', `move-quality ${qualityClass(result.comparison.title)}`, qualityMark(result.comparison.title)));
    // Capture the node rather than the loop variable, which advances below.
    const currentForButton = current;
    button.addEventListener('click', () => setSelected(currentForButton));
    line.append(button);
    if (current.parent.children[0] === current) {
      for (const sibling of current.parent.children.slice(1)) {
        // Cap visual indentation; a deeply nested tree must still fit on mobile.
        const branch = node('div', `move-branch${depth >= 4 ? ' deep-branch' : ''}`);
        branch.append(node('span', 'branch-label', 'Вариант'), renderLine(sibling, depth + 1));
        line.append(branch);
      }
    }
    current = current.children[0];
    firstInLine = false;
  }
  return line;
}
function renderMoves() {
  const oldScroll = el['move-list'].scrollTop, tree = state.tree, current = state.selected;
  if (tree.root.children.length) el['move-list'].replaceChildren(renderLine(tree.root.children[0]));
  else el['move-list'].replaceChildren(node('p', 'move-list-empty', 'Сделайте первый ход на доске или загрузите PGN.'));
  el['move-list'].scrollTop = oldScroll;
  const line = lineThrough(current);
  const pgn = pgnForLine(tree, line);
  if (el['line-pgn'].value !== pgn) el['line-pgn'].value = pgn;
  el['move-counter'].textContent = `${current.ply} / ${line.length}`;
  el.first.disabled = el.previous.disabled = !current.parent;
  el.next.disabled = el.last.disabled = !current.children.length;
  const moves = tree.nodes.filter(item => item.result).length;
  const positions = tree.nodes.filter(item => item.positionResult).length;
  el.download.disabled = state.readingFile || !(moves || positions) || el.pgn.value !== state.source;
  el['download-pgn'].disabled = state.readingFile || !line.length || el.pgn.value !== state.source;
  if (moves || positions) {
    const counts = [moves ? `ходов: ${moves}` : '', positions ? `позиций: ${positions}` : ''].filter(Boolean).join(' · ');
    el['results-note'].textContent = `${counts} · ${state.resultDescription}`;
  } else el['results-note'].textContent = 'Выберите ход или сделайте свой на доске.';
}
function addScoreCard(label, score, depth) {
  const card = node('div', 'score-card');
  card.append(node('span', '', label), node('strong', '', scoreText(score)), node('small', '', `глубина ${depth} · оценка за белых`));
  return card;
}
function renderInsight() {
  const current = state.selected, result = current.result;
  if (!result) {
    if (current.neo) {
      const review = current.neo;
      const top = node('div', 'result-top');
      top.append(node('strong', '', moveLabel(current.move)), node('span', 'quality', RU_LABELS[review.verdict.moveClass]));
      const scores = node('div', 'score-grid');
      scores.append(addScoreCard('До хода', scoreFromRecord(review.before), current.parent?.positionResult?.search.depth ?? '—'),
        addScoreCard('После хода', scoreFromRecord(review.after), current.positionResult?.search.depth ?? '—'));
      const showBefore = node('button', 'insight-link', '← Показать позицию до хода и стрелку рекомендации');
      showBefore.type = 'button'; showBefore.addEventListener('click', () => setSelected(current.parent, current));
      el['insight-content'].replaceChildren(top, scores,
        node('p', '', 'Сравнены отдельные поиски до и после хода. Для подробного сравнения вариантов нажмите «Разбор хода». Оценки и объяснения приблизительны.'), showBefore);
      return;
    }
    const empty = node('div', 'empty-insight');
    empty.append(node('strong', '', current.move ? 'Здесь появится разбор' : 'Выберите ход'));
    empty.append(node('p', '', current.move ? 'Запустите разбор хода или линии, чтобы сравнить сыгранное с рекомендацией.' : 'Выберите ход в списке или сделайте свой на доске.'));
    el['insight-content'].replaceChildren(empty);
    return;
  }
  const move = current.move, top = node('div', 'result-top');
  const title = current.neo ? RU_LABELS[current.neo.verdict.moveClass] : result.comparison.title;
  const quality = node('span', `quality ${qualityClass(result.comparison.title)}`, title);
  if (current.neo) quality.style.color = CLASS_COLORS[current.neo.verdict.moveClass];
  top.append(node('strong', '', moveLabel(move)), quality);
  const scores = node('div', 'score-grid');
  scores.append(addScoreCard('Лучший найденный вариант', result.bestWhite, result.best.depth), addScoreCard('Сыгранный ход', result.playedWhite, result.played.depth));
  const children = [top, node('p', 'advantage', advantageText(result.playedWhite)), node('p', '', result.comparison.detail), scores,
    node('div', 'detail-heading', 'Рекомендация и возможное продолжение'), node('div', 'variation', result.bestLine)];
  if (result.best.bestmove !== move.lan) {
    children.push(node('div', 'detail-heading', 'Возможное продолжение после хода в партии'));
    children.push(node('div', 'variation', result.playedLine));
  }
  const showBefore = node('button', 'insight-link', '← Показать позицию до хода и стрелку рекомендации');
  showBefore.type = 'button';
  showBefore.addEventListener('click', () => setSelected(current.parent, current));
  children.push(showBefore, node('div', 'detail-heading', 'Что видно на доске и в варианте'));
  const facts = node('ul', 'facts');
  for (const fact of result.facts) facts.append(node('li', '', fact));
  children.push(facts, node('p', '', 'Эти факты не обязательно являются причиной оценки. Оба варианта рассчитаны из позиции до хода; результат приблизителен.'));
  el['insight-content'].replaceChildren(...children);
}
function renderAll() {
  if (!state.tree || !state.selected) return;
  const position = positionForNode(state.tree, state.selected), view = engineView(state.selected, position);
  renderBoard(position, view); renderEngine(view); renderMoves(); renderInsight(); reviewPanel.render(state);
}
// Engine info can arrive while a piece is selected or dragged. Updating only
// the auto-arrow and the engine panel must not reset Chessground's selection.
function renderLiveEngine() {
  if (!state.tree || !state.selected) return;
  const position = positionForNode(state.tree, state.selected), view = engineView(state.selected, position);
  renderEngine(view);
  ground.set({ drawable: { autoShapes: arrowShapes(view) } });
}
function resetTree(game, source) {
  submitTask(null);
  state.tree = createTree(game); state.selected = state.tree.root; state.recommendationFor = null; state.source = source;
  state.resultConfig = ''; state.resultDescription = ''; state.live = null; state.retry = null; state.retryResult = null;
  el['progress-track'].hidden = true;
  renderAll();
}
function loadGame() {
  try {
    const text = el.pgn.value.trim();
    // A standalone FEN starts with slash-separated ranks, unlike a PGN.
    const isFen = text.split(/\s+/, 1)[0].includes('/');
    const game = isFen ? parsePosition(text) : parseGame(el.pgn.value);
    resetTree(game, el.pgn.value);
    el['pgn-hint'].textContent = isFen ? 'Позиция FEN загружена' : `Загружено: ${game.moves.length} полуходов · основной вариант`;
    status(isFen ? 'Позиция готова к анализу.' : 'Партия готова к анализу');
    scheduleAuto();
    return true;
  } catch (error) {
    status(error.message || String(error), true);
    return false;
  }
}
/**
 * A game that came from Lichess or Chess.com is put on the board and
 * analysed like any other game.
 */
function openRemoteGame(game) {
  if (!game?.pgn) {
    status('У этой партии нет записи, она не может быть разобрана.', true);
    return;
  }
  el.pgn.value = game.pgn;
  if (!loadGame()) return;
  status(`Партия загружена: ${game.white} — ${game.black}.`);
  el['insight-panel']?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function updateControls() {
  const locked = state.readingFile;  for (const id of ['pgn', 'pgn-file', 'sample', 'load', 'new-game', 'time', 'threads', 'profile', 'profile-file']) el[id].disabled = locked;
  el['download-settings'].disabled = locked || !state.exportedIni;
  const tasks = [state.pending, state.active].filter(task => task && !task.cancelled);
  el.stop.hidden = !tasks.some(task => task.mode !== 'auto');
  el['engine-heading'].classList.toggle('computing', tasks.length > 0);
  renderAll();
}
function clearResults() {
  if (!state.tree) return;
  for (const item of state.tree.nodes) { item.result = null; item.positionResult = null; item.neo = null; }
}
function closeEngine() {
  if (state.engine) state.engine.close();
  state.engine = null; state.engineKey = ''; state.engineTree = null; state.engineExport = null;
}

// Only the newest requested position/task is retained. An old UCI search is
// stopped and must report bestmove (or time out) before the next `position/go`.
// Navigation and board input never wait for the worker. Every continuation and
// result is guarded by the task identity as well as its tree and node.
function submitTask(next) {
  if (state.pending) state.pending.cancelled = true;
  state.pending = next;
  if (state.active && !state.active.cancelled) {
    state.active.cancelled = true;
    if (state.engine && state.engine.searching) state.engine.stop();
  }
  state.live = null;
  updateControls();
  if (next && !state.draining) void drainTasks();
}
function checkTask(task) {
  if (task.cancelled || task.tree !== state.tree || task.node !== state.selected) throw new Cancelled();
}
function makeTask(mode, current, position = positionForNode(state.tree, current)) {
  if (mode === 'move' && !current.move) throw new Error('Выберите ход в списке партии.');
  if ((mode === 'position' || mode === 'auto') && isAutomaticGameOver(position.chess, position.game.positionKeys))
    throw new Error('Партия в этой позиции уже завершена.');
  const line = mode === 'line' ? lineThrough(current) : pathTo(current);
  const targets = mode === 'line' ? line : mode === 'move' ? [current] : [];
  if (mode === 'line' && !targets.length) throw new Error('Сначала сделайте ход или загрузите партию.');
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined')
    throw new Error('Не включена изоляция COOP/COEP. Запустите приложение через serve_wasm.py, а не через file://.');
  const milliseconds = Math.max(MINIMUM_SEARCH_TIME, Number(el.time.value));
  const threads = Number(el.threads.value), profile = el.profile.value;
  if (profile === 'custom' && state.customIni === null) throw new Error('Сначала загрузите файл профиля .ini.');
  const iniText = profile === 'custom' ? state.customIni : null;
  const engineKey = JSON.stringify({ threads, profile, iniText });
  const config = JSON.stringify({ milliseconds, threads, profile, iniText });
  const profileName = profile === 'classic' ? 'обычный Stockfish 11'
    : profile === 'agrofish' ? 'Agrofish'
    : profile === 'custom' ? 'свой профиль' : 'заводской профиль';
  const description = `${profileName}, ${(milliseconds / 1000).toLocaleString('ru-RU')} с/вариант, ${threads} пот.`;
  if (state.resultConfig !== config) clearResults();
  state.resultConfig = config; state.resultDescription = description;
  return { mode, tree: state.tree, node: current, position, line, targets,
    game: gameForLine(state.tree, line), milliseconds, threads, profile, iniText, engineKey,
    cancelled: false, failed: false, lastLiveAt: 0, liveDepth: 0 };
}
function scheduleAuto() {
  if (!state.tree || !state.selected || state.readingFile || !state.autoEnabled || state.retry) {
    submitTask(null);
    return;
  }
  const position = positionForNode(state.tree, state.selected);
  if (isAutomaticGameOver(position.chess, position.game.positionKeys)) {
    submitTask(null);
    // A final mate/draw has a known score and needs no search. It can be
    // judged if the preceding position was already analysed; never invent it.
    const current = state.selected;
    if (current.move) refreshNeo(state.tree, current);
    status('Партия завершена. В этой позиции поиск не запускается.');
    renderAll();
    return;
  }
  try {
    const task = makeTask('auto', state.selected, position);
    el['progress-track'].hidden = true;
    submitTask(task);
    status('Анализируем текущую позицию…');
  } catch (error) {
    submitTask(null);
    status(error.message || String(error), true);
  }
}
async function ensureEngine(task) {
  if (!state.engine || state.engine.closed || state.engineKey !== task.engineKey) {
    closeEngine();
    const engine = new EngineClient();
    state.engine = engine;
    try {
      await engine.initialize({ profile: task.profile, threads: task.threads, hash: 16, iniText: task.iniText });
      state.engineKey = task.engineKey;
      state.engineTree = task.tree;
      state.engineExport = await engine.exportSettings();
    } catch (error) {
      if (state.engine === engine) closeEngine();
      throw error;
    }
  } else if (state.engineTree !== task.tree) {
    const engine = state.engine;
    await engine.newGame();
    if (state.engine === engine) state.engineTree = task.tree;
  }
  checkTask(task);
  state.exportedIni = state.engineExport;
  el['download-settings'].disabled = state.readingFile || !state.exportedIni;
  return state.engine;
}
function liveInfo(task, search) {
  if (task.cancelled || state.active !== task || task.tree !== state.tree || task.node !== state.selected) return;
  const now = performance.now();
  if (search.depth < task.liveDepth || (state.live && now - task.lastLiveAt < 80)) return;
  const position = task.position;
  const line = formatVariation(position.game, position.line.length, search.pv);
  if (!line) return; // Never show an illegal or truncated PV as a valid result.
  task.lastLiveAt = now; task.liveDepth = search.depth;
  state.live = { task, tree: task.tree, node: task.node, search, line, white: toWhite(search.score, position.chess.turn()) };
  renderLiveEngine();
}
async function executeTask(task) {
  const engine = await ensureEngine(task);
  checkTask(task);
  if (task.mode === 'auto' || task.mode === 'position') {
    const position = task.position;
    status('Анализируем текущую позицию…');
    const search = await engine.search(positionCommand(position.game, position.line.length), task.milliseconds, null,
      info => liveInfo(task, info), 2);
    checkTask(task);
    const line = formatVariation(position.game, position.line.length, search.pv);
    if (!line) throw new Error('Движок вернул нелегальное продолжение. Увеличьте время расчёта.');
    task.node.positionResult = { search, line, white: toWhite(search.score, position.chess.turn()) };
    state.live = null;
    refreshNeo(task.tree, task.node);
    // The live coach needs both adjacent positions. Reuse the exact parent
    // cache or calculate it after the visible position, with the same task
    // identity/stop barrier. Do not attach late output to a new selection.
    if (task.mode === 'auto' && task.node.move && !task.node.result && !task.node.parent.positionResult) {
      const parent = task.node.parent, index = position.line.length - 1;
      status('Анализируем позицию до хода для тренера…');
      renderAll();
      const before = await engine.search(positionCommand(position.game, index), task.milliseconds, null, null, 2);
      checkTask(task);
      const beforeLine = formatVariation(position.game, index, before.pv);
      if (!beforeLine) throw new Error('Движок вернул нелегальный вариант до хода.');
      parent.positionResult = { search: before, line: beforeLine, white: toWhite(before.score, task.node.move.color) };
      refreshNeo(task.tree, parent);
    }
    if (task.mode === 'position') el['progress-bar'].style.width = '100%';
    status('Готово: позиция проанализирована.');
    renderAll();
  } else {
    let completed = 0;
    for (const item of task.targets) {
      checkTask(task);
      status(`Анализируем ${moveLabel(item.move)} · ${completed} / ${task.targets.length}`);
      const result = await analyzeMove(engine, task.game, item.ply - 1, task.milliseconds, () => task.cancelled);
      checkTask(task);
      item.result = result;
      refreshNeo(task.tree, item);
      completed++;
      el['progress-bar'].style.width = `${100 * completed / task.targets.length}%`;
      renderAll();
    }
    status(`Готово: ${completed} из ${task.targets.length}. Выберите ход для подробностей.`);
  }
}
async function drainTasks() {
  if (state.draining) return;
  state.draining = true;
  try {
    while (state.pending) {
      const task = state.pending;
      state.pending = null; state.active = task;
      updateControls();
      try {
        await executeTask(task);
      } catch (error) {
        task.failed = true;
        if (state.engine && (state.engine.closed || (!task.cancelled && !(error instanceof Cancelled)))) closeEngine();
        if (!task.cancelled && !(error instanceof Cancelled)) status(error.message || String(error), true);
      } finally {
        if (state.live?.task === task) state.live = null;
        state.active = null;
        updateControls();
      }
      // Manual comparison suspends auto analysis. Resume on the same position
      // afterwards; a new user action always replaces the queued task instead.
      if (!task.cancelled && !task.failed && task.mode !== 'auto' && state.autoEnabled
          && task.tree === state.tree && task.node === state.selected && !state.pending) scheduleAuto();
    }
  } finally {
    state.draining = false;
    if (!state.autoEnabled && !state.pending) closeEngine();
    updateControls();
  }
}
function runAnalysis(mode) {
  if (state.readingFile || state.pendingPromotion || !state.tree) return;
  try {
    const task = makeTask(mode, state.selected);
    for (const item of task.targets) item.result = null;
    if (mode === 'position') task.node.positionResult = null;
    // Later verdicts may refer to the old result through previousMove, or to
    // the removed position as their "before" score. Refresh every branch.
    refreshNeo(task.tree, task.targets[0] || task.node);
    el['progress-track'].hidden = false; el['progress-bar'].style.width = '0%';
    submitTask(task);
    status('Запускаем локальный движок…');
  } catch (error) {
    status(error.message || String(error), true);
  }
}
function downloadText(text, filename, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function pathLabel(item) {
  const path = pathTo(item);
  return path.length ? path.map(n => moveLabel(n.move)).join(' ') : 'начальная позиция';
}
function downloadReport() {
  const lines = [
    'Stockfish 11 Tactical — локальный разбор',
    `${headerValue('White', 'Белые')} — ${headerValue('Black', 'Чёрные')}`,
    state.resultDescription,
    'Оценки приведены со стороны белых. Оба варианта рассчитаны до хода. Результаты приблизительны.',
    'При FEN история до начальной позиции неизвестна. Признаки не обязательно объясняют оценку.', '',
  ];
  for (const item of state.tree.nodes) {
    if (item.positionResult) {
      const result = item.positionResult;
      lines.push(`Позиция: ${pathLabel(item)}`, `Оценка: ${scoreText(result.white)} (глубина ${result.search.depth}).`,
        `Лучший найденный вариант: ${result.line}`, '');
    }
    const result = item.result;
    if (!result) continue;
    const review = item.neo;
    const title = review ? RU_LABELS[review.verdict.moveClass] : result.comparison.title;
    lines.push(`Линия: ${pathLabel(item)}`, `${moveLabel(item.move)} — ${title}`,
      `Оценка сыгранного хода: ${scoreText(result.playedWhite)} (глубина ${result.played.depth}). ${advantageText(result.playedWhite)}`,
      `Оценка лучшего варианта: ${scoreText(result.bestWhite)} (глубина ${result.best.depth}).`, result.comparison.detail,
      `Лучший найденный вариант: ${result.bestLine}`);
    if (result.best.bestmove !== item.move.lan) lines.push(`Вариант после сыгранного хода: ${result.playedLine}`);
    for (const fact of result.facts) lines.push(`• ${fact}`);
    if (review) {
      lines.push(`Рекомендация: ${review.verdict.bestSan || '—'}`);
      const comment = plainCoachComment(review);
      if (comment) lines.push(`Комментарий тренера: ${comment}`);
    }
    lines.push('');
  }
  downloadText(lines.join('\n'), 'stockfish-analiz.txt');
}
function showBest() {
  const current = state.selected;
  if (current?.parent && current.neo?.verdict.best) setSelected(current.parent, current);
}
function startRetry() {
  const target = state.selected, verdict = target?.neo?.verdict;
  if (!target?.parent || !verdict?.best || !['inaccuracy', 'mistake', 'miss', 'blunder'].includes(verdict.moveClass)) return;
  state.retry = { target, base: target.parent, best: verdict.best, hints: 0, feedback: '' };
  state.retryResult = null;
  state.selected = target.parent; state.recommendationFor = null; state.live = null;
  submitTask(null);
  status('Попробуйте найти ход, выбранный движком.');
  renderAll();
}
function retryHint() {
  if (!state.retry) return;
  state.retry.hints++;
  const from = state.retry.best.slice(0, 2), to = state.retry.best.slice(2, 4);
  state.retry.feedback = state.retry.hints === 1 ? `Подсказка: начните с фигуры на ${from}.` : `Подсказка: попробуйте ход с ${from} на ${to}.`;
  renderAll();
}
function cancelRetry() {
  const target = state.retry?.target;
  if (!target) return;
  state.retry = null; setSelected(target);
}
function playCoachChip(current, base, moves) {
  if (state.readingFile || state.pendingPromotion || state.retry || current !== state.selected) return;
  const start = base === 'b' ? current.parent : current;
  if (!start || !moves.length || moves.length > 12) return;
  try {
    const end = playVariation(state.tree, start, moves);
    setSelected(end);
    status('Показан вариант тренера; исходная линия сохранена.');
  } catch (error) { status(error.message || 'Не удалось показать вариант.', true); }
}
function commitMove(parent, input) {
  try {
    if (state.readingFile || parent !== state.selected) { renderAll(); return; }
    let solvedRetry = false;
    if (state.retry && parent === state.retry.base) {
      const chess = positionForNode(state.tree, parent).chess;
      const attempted = chess.move(input);
      if (!attempted || attempted.lan !== state.retry.best) {
        state.retry.feedback = 'Пока не тот ход, который выбрал движок. Попробуйте ещё раз или попросите подсказку.';
        state.forceBoardReset = true; status('Попробуйте ещё раз.'); renderAll(); return;
      }
      solvedRetry = true; state.retry = null;
    }
    const count = state.tree.nodes.length, next = playMove(state.tree, parent, input);
    state.selected = next;
    state.recommendationFor = null;
    state.live = null;
    state.retryResult = solvedRetry ? { node: next, text: `Верно! ${moveLabel(next.move)} — ход движка. Исходная линия сохранена.` } : null;
    status(solvedRetry ? state.retryResult.text
      : state.tree.nodes.length === count ? `Переход: ${moveLabel(next.move)}.` : `Добавлен ход ${moveLabel(next.move)}. Исходная линия сохранена.`);
    scheduleAuto();
    if (solvedRetry) status(state.retryResult.text);
    renderAll();
  } catch (error) {
    state.forceBoardReset = true;
    status(error.message || String(error), true);
    renderAll();
  }
}
function onBoardMove(from, to) {
  // Chessground has already moved the piece visually; restore it if a move or
  // promotion is rejected, without disturbing normal live engine updates.
  state.forceBoardReset = true;
  if (state.readingFile || state.pendingPromotion) { renderAll(); return; }
  const parent = state.selected;
  const candidates = legalMoves(state.tree, parent).filter(move => move.from === from && move.to === to);
  if (!candidates.length) { status('Недопустимый ход в этой позиции.', true); renderAll(); return; }
  if (candidates.some(move => move.promotion)) {
    state.pendingPromotion = { parent, from, to };
    const color = candidates[0].color === 'w' ? 'white' : 'black';
    el['promotion-dialog'].querySelectorAll('piece').forEach(piece => {
      piece.classList.remove('white', 'black'); piece.classList.add(color);
    });
    el['promotion-dialog'].showModal();
    return;
  }
  commitMove(parent, { from, to });
}
function finishPromotion(promotion) {
  const pending = state.pendingPromotion;
  if (!pending) return;
  state.pendingPromotion = null;
  el['promotion-dialog'].close();
  if (promotion) commitMove(pending.parent, { from: pending.from, to: pending.to, promotion });
  else renderAll();
}

el.sample.addEventListener('click', () => { el.pgn.value = SAMPLE; loadGame(); });
el.load.addEventListener('click', loadGame);
el['new-game'].addEventListener('click', () => {
  if (state.readingFile) return;
  el.pgn.value = ''; resetTree(emptyGame(), '');
  el['pgn-hint'].textContent = 'Основной вариант · обычные шахматы';
  status('Новая партия. Сделайте ход на доске.');
  scheduleAuto();
});
el.pgn.addEventListener('input', () => {
  if (el.pgn.value !== state.source) { el['pgn-hint'].textContent = 'Текст изменён — откройте партию или позицию.'; status('Текст изменён.'); }
  else { el['pgn-hint'].textContent = 'Основной вариант · обычные шахматы'; status('Партия готова к анализу'); }
  renderMoves();
});
el['pgn-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  state.readingFile = true; submitTask(null); status('Читаем файл PGN…');
  try {
    if (file.size > 2_000_000) throw new Error('Файл слишком большой.');
    el.pgn.value = await file.text(); loadGame();
  } catch (error) { status(error.message || 'Не удалось прочитать файл.', true); }
  finally { event.target.value = ''; state.readingFile = false; scheduleAuto(); updateControls(); }
});
function invalidateSettingsDownload() {
  state.exportedIni = null; el['download-settings'].disabled = true;
}
function updateSettingsSummary() {
  el['settings-summary'].textContent = `${(Number(el.time.value) / 1000).toLocaleString('ru-RU')} с на вариант · ${el.threads.selectedOptions[0].textContent}`;
}
// The engine choice and its limits are kept between visits, so the analysis
// does not silently restart with different numbers than the last time.
const ENGINE_SETTINGS_KEY = 'sf-engine-settings';
function storeEngineSettings() {
  try {
    localStorage.setItem(ENGINE_SETTINGS_KEY, JSON.stringify({
      profile: el.profile.value, time: el.time.value, threads: el.threads.value,
    }));
  } catch (_) { /* storage may be disabled */ }
}
function restoreEngineSettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(ENGINE_SETTINGS_KEY) || 'null'); } catch (_) { saved = null; }
  if (!saved || typeof saved !== 'object') return;
  if (typeof saved.profile === 'string' && [...el.profile.options].some(o => o.value === saved.profile))
    el.profile.value = saved.profile;
  if (typeof saved.time === 'string' && [...el.time.options].some(o => o.value === saved.time))
    el.time.value = saved.time;
  if (typeof saved.threads === 'string' && [...el.threads.options].some(o => o.value === saved.threads))
    el.threads.value = saved.threads;
}
function settingsChanged() {
  // A retry's answer came from the old configuration and must not survive it.
  if (state.retry) { state.selected = state.retry.target; state.retry = null; }
  state.retryResult = null;
  clearResults(); state.resultConfig = ''; state.resultDescription = ''; state.live = null;
  scheduleAuto();
  renderAll();
}
el['profile-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  state.readingFile = true; submitTask(null); status('Читаем профиль…');
  let changed = false;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('Профиль слишком большой: максимум 2 МиБ.');
    state.customIni = await file.text(); state.customIniName = file.name;
    el.profile.value = 'custom'; changed = true;
    el['profile-message'].textContent = `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`;
    invalidateSettingsDownload();
    status('Профиль готов к загрузке в движок.');
  } catch (error) { status(error.message || 'Не удалось прочитать профиль.', true); }
  finally {
    event.target.value = ''; state.readingFile = false;
    if (changed) settingsChanged(); else scheduleAuto();
    updateControls();
  }
});
function profileMessage() {
  if (el.profile.value === 'custom')
    return state.customIni === null ? 'Сначала загрузите файл .ini.'
      : `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`;
  if (el.profile.value === 'agrofish')
    return 'Agrofish: наш агрессивный стиль — активные фигуры, пространство и инициатива ценятся выше безопасности. Без SuperDepth и поиска жертв.';
  if (el.profile.value === 'classic')
    return 'Обычный Stockfish 11: без SuperDepth, тактического дебюта и поиска жертв. Оценки не совпадают с оригиналом — изменены сам поиск и оценка форка.';
  return 'Заводские настройки форка, включая тактические изменения.';
}
el.profile.addEventListener('change', () => {
  invalidateSettingsDownload(); storeEngineSettings();
  el['profile-message'].textContent = profileMessage();
  settingsChanged();
});
el.time.addEventListener('change', () => { storeEngineSettings(); updateSettingsSummary(); settingsChanged(); });
el.threads.addEventListener('change', () => { invalidateSettingsDownload(); storeEngineSettings(); updateSettingsSummary(); settingsChanged(); });
el['download-settings'].addEventListener('click', () => {
  if (state.exportedIni) downloadText(state.exportedIni, 'stockfish-setting.ini');
});
el.first.addEventListener('click', () => setSelected(state.tree.root));
el.previous.addEventListener('click', () => setSelected(state.selected.parent));
el.next.addEventListener('click', () => setSelected(state.selected.children[0]));
el.last.addEventListener('click', () => { const line = lineThrough(state.selected); setSelected(line.at(-1) || state.tree.root); });
function flipBoard() { state.orientation = state.orientation === 'white' ? 'black' : 'white'; renderAll(); }
el.flip.addEventListener('click', flipBoard);
el['settings-toggle'].addEventListener('click', () => {
  const details = $('settings-details');
  details.open = !details.open;
  if (details.open) details.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});
el['auto-analysis'].addEventListener('change', () => {
  state.autoEnabled = el['auto-analysis'].checked;
  if (state.autoEnabled) scheduleAuto();
  else {
    submitTask(null);
    el['progress-track'].hidden = true;
    status('Автоанализ выключен.');
    // If startup/configuration is still pending, abort it promptly too.
    if (state.engine && !state.engine.searching) closeEngine();
    updateControls();
  }
});
el['engine-line'].addEventListener('click', () => {
  const move = state.shownArrow;
  if (move && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))
    commitMove(state.selected, { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
});
el['analyze-position'].addEventListener('click', () => runAnalysis('position'));
el['analyze-all'].addEventListener('click', () => runAnalysis('line'));
el['analyze-one'].addEventListener('click', () => runAnalysis('move'));
el.stop.addEventListener('click', () => {
  submitTask(null);
  el['progress-track'].hidden = true;
  if (state.autoEnabled) scheduleAuto();
  else status('Остановлено.');
});
el.download.addEventListener('click', downloadReport);
el['download-pgn'].addEventListener('click', () => downloadText(pgnForLine(state.tree, lineThrough(state.selected)), 'stockfish-line.pgn', 'application/x-chess-pgn'));
el['move-form'].addEventListener('submit', event => {
  event.preventDefault();
  if (state.readingFile || state.pendingPromotion) return;
  const text = el['move-input'].value.trim();
  if (!text) return;
  const coordinate = text.toLowerCase().match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (coordinate && !coordinate[3]) onBoardMove(coordinate[1], coordinate[2]);
  else if (coordinate) commitMove(state.selected, { from: coordinate[1], to: coordinate[2], promotion: coordinate[3] });
  else commitMove(state.selected, text);
  el['move-input'].value = '';
});
el['promotion-dialog'].querySelectorAll('[data-promotion]').forEach(button => button.addEventListener('click', () => finishPromotion(button.dataset.promotion)));
el['promotion-cancel'].addEventListener('click', () => finishPromotion(null));
el['promotion-dialog'].addEventListener('cancel', event => { event.preventDefault(); finishPromotion(null); });
let lastWheelAt = 0;
el.board.addEventListener('wheel', event => {
  if (event.ctrlKey || event.altKey || event.metaKey || !event.deltaY || state.pendingPromotion || state.readingFile) return;
  const target = event.deltaY > 0 ? state.selected.children[0] : state.selected.parent;
  if (!target) return;
  event.preventDefault();
  const now = performance.now();
  if (now - lastWheelAt < 160) return;
  lastWheelAt = now; setSelected(target);
}, { passive: false });
document.addEventListener('keydown', event => {
  if (state.pendingPromotion || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
      || event.target.isContentEditable || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); setSelected(state.selected.parent); }
  else if (event.key === 'ArrowRight') { event.preventDefault(); setSelected(state.selected.children[0]); }
  else if (event.key === 'Home') { event.preventDefault(); setSelected(state.tree.root); }
  else if (event.key === 'End') { event.preventDefault(); const line = lineThrough(state.selected); setSelected(line.at(-1) || state.tree.root); }
  else if (event.key.toLowerCase() === 'f') { event.preventDefault(); flipBoard(); }
  else if (event.key.toLowerCase() === 'l') {
    event.preventDefault(); el['auto-analysis'].checked = !el['auto-analysis'].checked;
    el['auto-analysis'].dispatchEvent(new Event('change', { bubbles: true }));
  }
});
window.addEventListener('pagehide', () => { submitTask(null); closeEngine(); reviewPanel.destroyMascot(); });
window.addEventListener('pageshow', event => { if (event.persisted) { void reviewPanel.syncMascot(); scheduleAuto(); } });
el.pgn.value = '';
restoreEngineSettings();
updateSettingsSummary();
el['profile-message'].textContent = profileMessage();
resetTree(emptyGame(), '');
scheduleAuto();
// The opening theory is read once, in the background: the panels that use it
// redraw when the data arrive, and a failure only leaves those panels empty.
loadOpenings(() => {
  if (state.tree && state.selected) renderAll();
});
