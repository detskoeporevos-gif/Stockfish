import { Chessground } from './vendor/chessground/chessground.min.js';
import { MAX_PLIES, parseGame, parsePosition, scoreText, advantageText, toWhite, formatVariation,
  isAutomaticGameOver, positionCommand } from './analysis.mjs';
import { createTree, emptyGame, pathTo, lineThrough, gameForLine, positionForNode,
  legalMoves, playMove, pgnForLine } from './game-tree.mjs';
import { EngineClient, analyzeMove, Cancelled } from './engine-client.mjs';

const SAMPLE = `[Event "Учебный пример"]
[White "Белые"]
[Black "Чёрные"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
const $ = id => document.getElementById(id);
const el = Object.fromEntries(['board', 'board-column', 'position-title', 'turn-label', 'white-player', 'black-player',
  'move-counter', 'first', 'previous', 'next', 'last', 'flip', 'move-form', 'move-input', 'new-game', 'download-pgn',
  'pgn', 'pgn-file', 'pgn-hint', 'sample', 'load', 'time', 'threads', 'profile', 'profile-file',
  'profile-message', 'download-settings', 'settings-summary', 'analyze-position', 'analyze-all', 'analyze-one',
  'stop', 'status', 'progress-track', 'progress-bar', 'move-list', 'results-note', 'download', 'insight-content',
  'eval-bar', 'eval-white', 'eval-label', 'engine-score', 'engine-depth', 'engine-line', 'engine-line-label',
  'promotion-dialog', 'promotion-cancel'].map(id => [id, $(id)]));
const state = { tree: null, selected: null, recommendationFor: null, source: '', orientation: 'white', resultConfig: '', resultDescription: '',
  customIni: null, customIniName: '', exportedIni: null, busy: false, readingFile: false, cancelled: false, engine: null, pendingPromotion: null };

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
  const preferred = state.recommendationFor?.parent === current && state.recommendationFor.result
    ? state.recommendationFor : null;
  if (!preferred && current.positionResult) {
    const result = current.positionResult;
    return { score: result.white, depth: result.search.depth, line: result.line,
      lineLabel: 'ЛУЧШИЙ НАЙДЕННЫЙ ВАРИАНТ', origin: 'Расчёт текущей позиции', arrow: result.search.bestmove };
  }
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
    return { score: result.playedWhite, depth: result.played.depth,
      line: line || 'Продолжение после хода не найдено.', lineLabel: 'ВОЗМОЖНОЕ ПРОДОЛЖЕНИЕ',
      origin: 'Оценка сыгранного хода', arrow: line ? reply[0] : null };
  }
  return { score: null, depth: null, line: 'Запустите анализ позиции, чтобы увидеть вариант.',
    lineLabel: 'ЛУЧШИЙ НАЙДЕННЫЙ ВАРИАНТ', origin: 'Локальный анализ · не запущен', arrow: null };
}
function renderEngine(view) {
  const score = view.score;
  el['engine-score'].textContent = compactScore(score);
  el['engine-depth'].textContent = score ? `${view.origin} · глубина ${view.depth}` : view.origin;
  el['engine-line-label'].textContent = view.lineLabel;
  el['engine-line'].textContent = view.line;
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
function renderBoard(position, view) {
  const current = state.selected, chess = position.chess, locked = state.busy || state.readingFile;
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
  const arrow = view.arrow && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(view.arrow)
    ? [{ orig: view.arrow.slice(0, 2), dest: view.arrow.slice(2, 4), brush: 'paleBlue' }] : [];
  ground.selectSquare(null);
  ground.set({
    fen: chess.fen(), orientation: state.orientation, turnColor,
    check: chess.isCheck(), lastMove: current.move ? [current.move.from, current.move.to] : undefined,
    movable: { color: destinations.size ? turnColor : undefined, dests: destinations },
    drawable: { shapes: current.shapes, autoShapes: arrow },
  });
  el['board-column'].classList.toggle('flipped', state.orientation === 'black');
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
  el['analyze-position'].disabled = locked || automaticEnd;
  el['analyze-one'].disabled = locked || !current.move;
  el['analyze-all'].disabled = locked || lineThrough(current).length === 0;
  el['move-input'].disabled = locked;
  el['move-form'].querySelector('button').disabled = locked;
}
function setSelected(current, recommendationFor = null) {
  if (!state.tree || !current || state.pendingPromotion) return;
  state.selected = current;
  state.recommendationFor = recommendationFor;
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
    const move = current.move, result = current.result;
    const button = node('button', `move-row${current === state.selected ? ' selected' : ''}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(current === state.selected));
    button.setAttribute('aria-label', `${moveLabel(move)}${result ? ` — ${result.comparison.title}` : ''}`);
    button.title = result ? `${moveLabel(move)} · ${result.comparison.title} · ${scoreText(result.playedWhite)} за белых` : moveLabel(move);
    if (move.color === 'w' || firstInLine)
      button.append(node('span', 'move-number', `${move.number}${move.color === 'w' ? '.' : '...'} `));
    button.append(node('span', 'move-san', move.san));
    if (result) button.append(node('span', `move-quality ${qualityClass(result.comparison.title)}`, qualityMark(result.comparison.title)));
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
    const empty = node('div', 'empty-insight');
    empty.append(node('strong', '', current.move ? 'Здесь появится разбор' : 'Выберите ход'));
    empty.append(node('p', '', current.move ? 'Запустите разбор хода или линии, чтобы сравнить сыгранное с рекомендацией.' : 'Выберите ход в списке или сделайте свой на доске.'));
    el['insight-content'].replaceChildren(empty);
    return;
  }
  const move = current.move, top = node('div', 'result-top');
  top.append(node('strong', '', moveLabel(move)), node('span', `quality ${qualityClass(result.comparison.title)}`, result.comparison.title));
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
  renderBoard(position, view); renderEngine(view); renderMoves(); renderInsight();
}
function resetTree(game, source) {
  state.tree = createTree(game); state.selected = state.tree.root; state.recommendationFor = null; state.source = source;
  state.resultConfig = ''; state.resultDescription = '';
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
    return true;
  } catch (error) {
    status(error.message || String(error), true);
    return false;
  }
}
function updateControls() {
  const locked = state.busy || state.readingFile;
  for (const id of ['pgn', 'pgn-file', 'sample', 'load', 'new-game', 'time', 'threads', 'profile', 'profile-file']) el[id].disabled = locked;
  el['download-settings'].disabled = locked || !state.exportedIni;
  el.stop.hidden = !state.busy;
  renderAll();
}
function setBusy(busy) { state.busy = busy; updateControls(); }
function clearResults() {
  for (const item of state.tree.nodes) { item.result = null; item.positionResult = null; }
}
async function runAnalysis(mode) {
  if (state.busy || state.readingFile) return;
  if ((!state.tree || el.pgn.value !== state.source) && !loadGame()) return;
  const current = state.selected;
  if (mode === 'move' && !current.move) { status('Выберите ход в списке партии.', true); return; }
  const selectedPosition = positionForNode(state.tree, current);
  if (mode === 'position' && isAutomaticGameOver(selectedPosition.chess, selectedPosition.game.positionKeys)) {
    status('Партия в этой позиции уже завершена.', true); return;
  }
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    status('Не включена изоляция COOP/COEP. Запустите приложение через serve_wasm.py, а не через file://.', true);
    return;
  }
  const milliseconds = Number(el.time.value), threads = Number(el.threads.value), profile = el.profile.value;
  if (profile === 'custom' && state.customIni === null) { status('Сначала загрузите файл профиля .ini.', true); return; }
  const profileName = profile === 'hyper' ? 'Гипер-Таль' : profile === 'custom' ? 'свой профиль' : 'заводской профиль';
  const description = `${profileName}, ${(milliseconds / 1000).toLocaleString('ru-RU')} с/вариант, ${threads} пот.`;
  const config = JSON.stringify({ milliseconds, threads, profile, customIni: profile === 'custom' ? state.customIni : null });
  if (state.resultConfig !== config) clearResults();
  state.resultConfig = config; state.resultDescription = description;
  const line = mode === 'line' ? lineThrough(current) : pathTo(current);
  const game = gameForLine(state.tree, line);
  const targets = mode === 'line' ? line : mode === 'move' ? [current] : [];
  if (mode === 'line' && !targets.length) { status('Сначала сделайте ход или загрузите партию.', true); renderAll(); return; }
  for (const item of targets) item.result = null;
  if (mode === 'position') current.positionResult = null;
  state.cancelled = false; state.exportedIni = null;
  setBusy(true);
  el['progress-track'].hidden = false; el['progress-bar'].style.width = '0%';
  status('Запускаем локальный движок…');
  let completed = 0;
  try {
    state.engine = new EngineClient();
    await state.engine.initialize({ profile, threads, hash: 16, iniText: state.customIni });
    if (state.cancelled) throw new Cancelled();
    state.exportedIni = await state.engine.exportSettings();
    if (state.cancelled) throw new Cancelled();
    if (mode === 'position') {
      status('Анализируем текущую позицию…');
      const search = await state.engine.search(positionCommand(selectedPosition.game, selectedPosition.line.length), milliseconds);
      if (state.cancelled) throw new Cancelled();
      const variation = formatVariation(selectedPosition.game, selectedPosition.line.length, search.pv);
      if (!variation) throw new Error('Движок вернул нелегальное продолжение. Увеличьте время расчёта.');
      current.positionResult = { search, line: variation, white: toWhite(search.score, selectedPosition.chess.turn()) };
      completed = 1;
    } else {
      for (const item of targets) {
        const index = item.ply - 1;
        status(`Анализируем ${moveLabel(item.move)} · ${completed} / ${targets.length}`);
        item.result = await analyzeMove(state.engine, game, index, milliseconds, () => state.cancelled);
        completed++;
        el['progress-bar'].style.width = `${100 * completed / targets.length}%`;
        renderAll();
      }
    }
    el['progress-bar'].style.width = '100%';
    status(mode === 'position' ? 'Готово: позиция проанализирована.' : `Готово: ${completed} из ${targets.length}. Выберите ход для подробностей.`);
  } catch (error) {
    if (state.cancelled || error instanceof Cancelled) status(`Остановлено. Готово ${completed} из ${mode === 'position' ? 1 : targets.length}.`);
    else status(error && error.message ? error.message : String(error), true);
  } finally {
    if (state.engine) state.engine.close();
    state.engine = null;
    setBusy(false);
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
    lines.push(`Линия: ${pathLabel(item)}`, `${moveLabel(item.move)} — ${result.comparison.title}`,
      `Оценка сыгранного хода: ${scoreText(result.playedWhite)} (глубина ${result.played.depth}). ${advantageText(result.playedWhite)}`,
      `Оценка лучшего варианта: ${scoreText(result.bestWhite)} (глубина ${result.best.depth}).`, result.comparison.detail,
      `Лучший найденный вариант: ${result.bestLine}`);
    if (result.best.bestmove !== item.move.lan) lines.push(`Вариант после сыгранного хода: ${result.playedLine}`);
    for (const fact of result.facts) lines.push(`• ${fact}`);
    lines.push('');
  }
  downloadText(lines.join('\n'), 'stockfish-analiz.txt');
}
function commitMove(parent, input) {
  try {
    if (state.busy || state.readingFile || parent !== state.selected) { renderAll(); return; }
    const count = state.tree.nodes.length, next = playMove(state.tree, parent, input);
    state.selected = next;
    state.recommendationFor = null;
    status(state.tree.nodes.length === count ? `Переход: ${moveLabel(next.move)}.` : `Добавлен ход ${moveLabel(next.move)}. Исходная линия сохранена.`);
    renderAll();
  } catch (error) {
    status(error.message || String(error), true);
    renderAll();
  }
}
function onBoardMove(from, to) {
  if (state.busy || state.readingFile || state.pendingPromotion) { renderAll(); return; }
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
  if (state.busy || state.readingFile) return;
  el.pgn.value = ''; resetTree(emptyGame(), '');
  el['pgn-hint'].textContent = 'Основной вариант · обычные шахматы';
  status('Новая партия. Сделайте ход на доске.');
});
el.pgn.addEventListener('input', () => {
  if (el.pgn.value !== state.source) { el['pgn-hint'].textContent = 'Текст изменён — откройте партию или позицию.'; status('Текст изменён.'); }
  else { el['pgn-hint'].textContent = 'Основной вариант · обычные шахматы'; status('Партия готова к анализу'); }
  renderMoves();
});
el['pgn-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  state.readingFile = true; updateControls(); status('Читаем файл PGN…');
  try {
    if (file.size > 2_000_000) throw new Error('Файл слишком большой.');
    el.pgn.value = await file.text(); loadGame();
  } catch (error) { status(error.message || 'Не удалось прочитать файл.', true); }
  finally { event.target.value = ''; state.readingFile = false; updateControls(); }
});
function invalidateSettingsDownload() {
  state.exportedIni = null; el['download-settings'].disabled = true;
}
function updateSettingsSummary() {
  el['settings-summary'].textContent = `${(Number(el.time.value) / 1000).toLocaleString('ru-RU')} с на вариант · ${el.threads.selectedOptions[0].textContent}`;
}
el['profile-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  state.readingFile = true; updateControls(); status('Читаем профиль…');
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('Профиль слишком большой: максимум 2 МиБ.');
    state.customIni = await file.text(); state.customIniName = file.name;
    el.profile.value = 'custom';
    el['profile-message'].textContent = `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`;
    invalidateSettingsDownload();
    status('Профиль готов к загрузке в движок.');
  } catch (error) { status(error.message || 'Не удалось прочитать профиль.', true); }
  finally { event.target.value = ''; state.readingFile = false; updateControls(); }
});
el.profile.addEventListener('change', () => {
  invalidateSettingsDownload();
  el['profile-message'].textContent = el.profile.value === 'custom'
    ? (state.customIni === null ? 'Сначала загрузите файл .ini.' : `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`)
    : 'Для сравнения каждого хода отдельно рассчитываются лучший и сыгранный варианты.';
});
el.time.addEventListener('change', updateSettingsSummary);
el.threads.addEventListener('change', () => { invalidateSettingsDownload(); updateSettingsSummary(); });
el['download-settings'].addEventListener('click', () => {
  if (state.exportedIni) downloadText(state.exportedIni, 'stockfish-setting.ini');
});
el.first.addEventListener('click', () => setSelected(state.tree.root));
el.previous.addEventListener('click', () => setSelected(state.selected.parent));
el.next.addEventListener('click', () => setSelected(state.selected.children[0]));
el.last.addEventListener('click', () => { const line = lineThrough(state.selected); setSelected(line.at(-1) || state.tree.root); });
function flipBoard() { state.orientation = state.orientation === 'white' ? 'black' : 'white'; renderAll(); }
el.flip.addEventListener('click', flipBoard);
el['analyze-position'].addEventListener('click', () => runAnalysis('position'));
el['analyze-all'].addEventListener('click', () => runAnalysis('line'));
el['analyze-one'].addEventListener('click', () => runAnalysis('move'));
el.stop.addEventListener('click', () => {
  state.cancelled = true;
  status('Останавливаем анализ…');
  if (state.engine && state.engine.searching) state.engine.stop();
  else if (state.engine) state.engine.close();
});
el.download.addEventListener('click', downloadReport);
el['download-pgn'].addEventListener('click', () => downloadText(pgnForLine(state.tree, lineThrough(state.selected)), 'stockfish-line.pgn', 'application/x-chess-pgn'));
el['move-form'].addEventListener('submit', event => {
  event.preventDefault();
  if (state.busy || state.readingFile || state.pendingPromotion) return;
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
document.addEventListener('keydown', event => {
  if (state.pendingPromotion || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
      || event.target.isContentEditable || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); setSelected(state.selected.parent); }
  else if (event.key === 'ArrowRight') { event.preventDefault(); setSelected(state.selected.children[0]); }
  else if (event.key === 'Home') { event.preventDefault(); setSelected(state.tree.root); }
  else if (event.key === 'End') { event.preventDefault(); const line = lineThrough(state.selected); setSelected(line.at(-1) || state.tree.root); }
  else if (event.key.toLowerCase() === 'f') { event.preventDefault(); flipBoard(); }
});
el.pgn.value = SAMPLE;
loadGame();
