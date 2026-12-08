import { parseGame, chessAt, scoreText, advantageText } from './analysis.mjs';
import { EngineClient, analyzeMove, Cancelled } from './engine-client.mjs';

const SAMPLE = `[Event "Учебный пример"]
[White "Белые"]
[Black "Чёрные"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
const $ = id => document.getElementById(id);
const el = Object.fromEntries(['board', 'position-title', 'white-player', 'black-player', 'move-counter',
  'first', 'previous', 'next', 'last', 'pgn', 'pgn-file', 'pgn-hint', 'sample', 'load', 'time',
  'threads', 'profile', 'profile-file', 'profile-message', 'download-settings', 'analyze-all', 'analyze-one',
  'stop', 'status', 'progress-track', 'progress-bar', 'move-list', 'results-note', 'download', 'insight-content'].map(id => [id, $(id)]));
const state = { game: null, source: '', selected: 0, results: [], resultConfig: '', resultDescription: '',
  customIni: null, customIniName: '', exportedIni: null, busy: false, cancelled: false, engine: null };
const glyphs = { w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }, b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } };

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
  const name = state.game && state.game.headers[key];
  return name && name !== '?' ? name : fallback;
}
function moveLabel(move) { return `${move.number}${move.color === 'w' ? '.' : '...'} ${move.san}`; }
function setSelected(index) {
  if (!state.game) return;
  state.selected = Math.max(-1, Math.min(index, state.game.moves.length - 1));
  renderBoard(); renderMoves(); renderInsight();
}
function renderBoard() {
  const game = state.game;
  if (!game) return;
  const chess = chessAt(game, state.selected + 1), current = game.moves[state.selected];
  const squares = [];
  chess.board().forEach((row, r) => row.forEach((piece, c) => {
    const name = `${String.fromCharCode(97 + c)}${8 - r}`, light = (r + c) % 2 === 0;
    const square = node('div', `square ${light ? 'light' : 'dark'}`);
    square.setAttribute('aria-hidden', 'true');
    if (current && (name === current.from || name === current.to)) square.classList.add(light ? 'last-light' : 'last-dark');
    if (c === 0) square.append(node('span', 'coord rank', String(8 - r)));
    if (r === 7) square.append(node('span', 'coord file', String.fromCharCode(97 + c)));
    if (piece) square.append(node('span', `piece ${piece.color === 'w' ? 'white-piece' : 'black-piece'}`, glyphs[piece.color][piece.type]));
    squares.push(square);
  }));
  el.board.replaceChildren(...squares);
  el.board.setAttribute('aria-label', `Позиция ${current ? `после ${moveLabel(current)}` : 'в начале партии'}. FEN: ${chess.fen()}`);
  el['position-title'].textContent = current ? `После ${moveLabel(current)}` : 'Начальная позиция';
  el['white-player'].textContent = headerValue('White', 'Белые');
  el['black-player'].textContent = headerValue('Black', 'Чёрные');
  el['white-player'].title = el['white-player'].textContent;
  el['black-player'].title = el['black-player'].textContent;
  el['move-counter'].textContent = `${state.selected + 1} / ${game.moves.length}`;
  el.first.disabled = el.previous.disabled = state.selected < 0;
  el.last.disabled = el.next.disabled = state.selected >= game.moves.length - 1;
}
function qualityClass(title) {
  if (['Серьёзная ошибка', 'Допущен мат'].includes(title)) return 'bad';
  if (['Ошибка', 'Неточность', 'Матовая возможность'].includes(title)) return 'warning';
  if (['Оценка нестабильна', 'Сравнение матовых оценок'].includes(title)) return 'unstable';
  return '';
}
function compactScore(score) {
  return score.kind === 'mate' ? (score.value > 0 ? `M+${score.value}` : `M${score.value}`) : scoreText(score);
}
function renderMoves() {
  if (!state.game) return;
  const oldScroll = el['move-list'].scrollTop;
  const rows = state.game.moves.map((move, index) => {
    const result = state.results[index];
    const row = node('button', `move-row${index === state.selected ? ' selected' : ''}`);
    row.type = 'button';
    row.setAttribute('aria-pressed', String(index === state.selected));
    row.append(node('span', 'move-name', moveLabel(move)));
    row.append(node('span', 'move-quality', result ? result.comparison.title : 'ожидает анализа'));
    const score = node('span', 'move-score', result ? compactScore(result.playedWhite) : '—');
    if (result) score.title = `${scoreText(result.playedWhite)}; оценка со стороны белых`;
    row.append(score);
    row.addEventListener('click', () => setSelected(index));
    return row;
  });
  el['move-list'].replaceChildren(...rows);
  el['move-list'].scrollTop = oldScroll;
  const count = state.results.filter(Boolean).length;
  el.download.disabled = !count || el.pgn.value !== state.source;
  el['results-note'].textContent = count ? `${count} из ${state.game.moves.length} ходов · ${state.resultDescription} · оценка со стороны белых` : 'Выберите ход, чтобы увидеть позицию.';
}
function addScoreCard(label, score, depth) {
  const card = node('div', 'score-card');
  card.append(node('span', '', label), node('strong', '', scoreText(score)), node('small', '', `глубина ${depth} · оценка за белых`));
  return card;
}
function renderInsight() {
  const index = state.selected, game = state.game;
  if (!game || index < 0 || !state.results[index]) {
    const empty = node('div', 'empty-insight');
    empty.append(node('strong', '', index < 0 ? 'Выберите ход' : 'Здесь появится разбор'));
    empty.append(node('p', '', index < 0 ? 'Перейдите к ходу в списке партии.' : 'Запустите анализ партии или выбранного хода, чтобы увидеть сравнение и объяснение.'));
    el['insight-content'].replaceChildren(empty);
    return;
  }
  const move = game.moves[index], result = state.results[index];
  const top = node('div', 'result-top');
  top.append(node('strong', '', moveLabel(move)), node('span', `quality ${qualityClass(result.comparison.title)}`, result.comparison.title));
  const advantage = node('p', 'advantage', advantageText(result.playedWhite));
  const explanation = node('p', '', result.comparison.detail);
  const scores = node('div', 'score-grid');
  scores.append(addScoreCard('Лучший найденный вариант', result.bestWhite, result.best.depth), addScoreCard('Сыгранный ход', result.playedWhite, result.played.depth));
  const bestTitle = node('div', 'detail-heading', 'Рекомендация и возможное продолжение');
  const bestLine = node('div', 'variation', result.bestLine);
  const children = [top, advantage, explanation, scores, bestTitle, bestLine];
  if (result.best.bestmove !== move.lan) {
    children.push(node('div', 'detail-heading', 'Возможное продолжение после хода в партии'));
    children.push(node('div', 'variation', result.playedLine));
  }
  children.push(node('div', 'detail-heading', 'Что видно на доске и в варианте'));
  const facts = node('ul', 'facts');
  for (const fact of result.facts) facts.append(node('li', '', fact));
  children.push(facts, node('p', '', 'Эти факты не обязательно являются причиной оценки. Оба варианта рассчитаны из позиции до хода; результат приблизителен.'));
  el['insight-content'].replaceChildren(...children);
}
function renderAll() { renderBoard(); renderMoves(); renderInsight(); }
function loadGame() {
  try {
    const game = parseGame(el.pgn.value);
    state.game = game; state.source = el.pgn.value; state.selected = 0;
    state.results = new Array(game.moves.length).fill(null); state.resultConfig = ''; state.resultDescription = '';
    el['pgn-hint'].textContent = `Загружено: ${game.moves.length} полуходов · основной вариант`;
    el['progress-track'].hidden = true;
    status('Партия готова к анализу');
    renderAll();
    return true;
  } catch (error) {
    status(error.message || String(error), true);
    return false;
  }
}
function setBusy(busy) {
  state.busy = busy;
  for (const id of ['pgn', 'pgn-file', 'sample', 'load', 'time', 'threads', 'profile', 'profile-file', 'analyze-all', 'analyze-one']) el[id].disabled = busy;
  el['download-settings'].disabled = busy || !state.exportedIni;
  el.stop.hidden = !busy;
}
async function runAnalysis(onlySelected) {
  if (state.busy) return;
  if ((!state.game || el.pgn.value !== state.source) && !loadGame()) return;
  if (onlySelected && state.selected < 0) { status('Выберите ход в списке партии.', true); return; }
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    status('Не включена изоляция COOP/COEP. Запустите приложение через tools/serve_wasm.py, а не через file://.', true);
    return;
  }
  const milliseconds = Number(el.time.value), threads = Number(el.threads.value), profile = el.profile.value;
  if (profile === 'custom' && state.customIni === null) { status('Сначала загрузите файл профиля .ini.', true); return; }
  const profileName = profile === 'hyper' ? 'Гипер-Таль' : profile === 'custom' ? 'свой профиль' : 'заводской профиль';
  const description = `${profileName}, ${(milliseconds / 1000).toLocaleString('ru-RU')} с/вариант, ${threads} пот.`;
  const config = JSON.stringify({ milliseconds, threads, profile, customIni: profile === 'custom' ? state.customIni : null });
  if (state.resultConfig !== config) state.results = new Array(state.game.moves.length).fill(null);
  state.resultConfig = config; state.resultDescription = description;
  const indexes = onlySelected ? [state.selected] : state.game.moves.map((_, i) => i);
  for (const index of indexes) state.results[index] = null;
  state.cancelled = false; state.exportedIni = null;
  setBusy(true); renderMoves(); renderInsight();
  el['progress-track'].hidden = false; el['progress-bar'].style.width = '0%';
  status('Запускаем локальный движок…');
  let completed = 0;
  try {
    state.engine = new EngineClient();
    await state.engine.initialize({ profile, threads, hash: 16, iniText: state.customIni });
    if (state.cancelled) throw new Cancelled();
    state.exportedIni = await state.engine.exportSettings();
    if (state.cancelled) throw new Cancelled();
    for (const index of indexes) {
      status(`Анализируем ${moveLabel(state.game.moves[index])} · ${completed} / ${indexes.length}`);
      const result = await analyzeMove(state.engine, state.game, index, milliseconds, () => state.cancelled);
      state.results[index] = result; completed++;
      el['progress-bar'].style.width = `${100 * completed / indexes.length}%`;
      renderMoves();
      if (index === state.selected) renderInsight();
    }
    status(`Готово: ${completed} из ${indexes.length}. Выберите ход для подробностей.`);
  } catch (error) {
    if (state.cancelled || error instanceof Cancelled) status(`Остановлено. Готово ${completed} из ${indexes.length}.`);
    else status(error && error.message ? error.message : String(error), true);
  } finally {
    if (state.engine) state.engine.close();
    state.engine = null;
    setBusy(false); renderMoves();
  }
}
function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadReport() {
  const game = state.game;
  if (!game) return;
  const lines = [
    'Stockfish 11 Tactical — локальный разбор',
    `${headerValue('White', 'Белые')} — ${headerValue('Black', 'Чёрные')}`,
    state.resultDescription,
    'Оценки приведены со стороны белых. Оба варианта рассчитаны до хода. Результаты приблизительны.',
    'При FEN история до начальной позиции неизвестна. Признаки не обязательно объясняют оценку.', '',
  ];
  game.moves.forEach((move, index) => {
    const result = state.results[index];
    if (!result) return;
    lines.push(`${moveLabel(move)} — ${result.comparison.title}`,
      `Оценка сыгранного хода: ${scoreText(result.playedWhite)} (глубина ${result.played.depth}). ${advantageText(result.playedWhite)}`,
      `Оценка лучшего варианта: ${scoreText(result.bestWhite)} (глубина ${result.best.depth}).`, result.comparison.detail,
      `Лучший найденный вариант: ${result.bestLine}`);
    if (result.best.bestmove !== move.lan) lines.push(`Вариант после сыгранного хода: ${result.playedLine}`);
    for (const fact of result.facts) lines.push(`• ${fact}`);
    lines.push('');
  });
  downloadText(lines.join('\n'), 'stockfish-analiz.txt');
}

el.sample.addEventListener('click', () => { el.pgn.value = SAMPLE; loadGame(); });
el.load.addEventListener('click', loadGame);
el.pgn.addEventListener('input', () => {
  if (el.pgn.value !== state.source) { el['pgn-hint'].textContent = 'PGN изменён — откройте партию или запустите анализ.'; status('PGN изменён.'); }
  else { el['pgn-hint'].textContent = 'Основной вариант · обычные шахматы'; status('Партия готова к анализу'); }
  renderMoves();
});
el['pgn-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('Файл слишком большой.');
    el.pgn.value = await file.text(); loadGame();
  } catch (error) { status(error.message || 'Не удалось прочитать файл.', true); }
  event.target.value = '';
});
function invalidateSettingsDownload() {
  state.exportedIni = null; el['download-settings'].disabled = true;
}
el['profile-file'].addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('Профиль слишком большой: максимум 2 МиБ.');
    state.customIni = await file.text(); state.customIniName = file.name;
    el.profile.value = 'custom';
    el['profile-message'].textContent = `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`;
    invalidateSettingsDownload();
    status('Профиль готов к загрузке в движок.');
  } catch (error) { status(error.message || 'Не удалось прочитать профиль.', true); }
  event.target.value = '';
});
el.profile.addEventListener('change', () => {
  invalidateSettingsDownload();
  el['profile-message'].textContent = el.profile.value === 'custom'
    ? (state.customIni === null ? 'Сначала загрузите файл .ini.' : `Выбран файл: ${state.customIniName}. Он проверяется движком при запуске анализа.`)
    : 'Каждый сыгранный ход сравнивается с лучшим найденным. На каждый вариант отводится указанное время.';
});
el.threads.addEventListener('change', invalidateSettingsDownload);
el['download-settings'].addEventListener('click', () => {
  if (state.exportedIni) downloadText(state.exportedIni, 'stockfish-setting.ini');
});
el.first.addEventListener('click', () => setSelected(-1));
el.previous.addEventListener('click', () => setSelected(state.selected - 1));
el.next.addEventListener('click', () => setSelected(state.selected + 1));
el.last.addEventListener('click', () => setSelected(state.game.moves.length - 1));
el['analyze-all'].addEventListener('click', () => runAnalysis(false));
el['analyze-one'].addEventListener('click', () => runAnalysis(true));
el.stop.addEventListener('click', () => {
  state.cancelled = true;
  status('Останавливаем анализ…');
  if (state.engine && state.engine.searching) state.engine.stop();
  else if (state.engine) state.engine.close();
});
el.download.addEventListener('click', downloadReport);
document.addEventListener('keydown', event => {
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(event.target.tagName) || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft') { event.preventDefault(); setSelected(state.selected - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); setSelected(state.selected + 1); }
});
el.pgn.value = SAMPLE;
loadGame();
