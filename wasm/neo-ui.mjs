// The review panel and mascot live beside, not inside, Lichess. The chess tree
// and UCI scheduler remain owned by app.mjs; this module only reads their state.
import { lineThrough, positionForNode } from './game-tree.mjs';
import { coachComment, CLASS_COLORS, playerAccuracy, classCounts, RU_LABELS, RU_THEMES,
  LABELS_EN, THEMES_EN, verdictSentence } from './neo-adapter.mjs';
import { playerProfile, phaseBreakdown, PROFILE_AXES, RU_AXIS_LABELS, EN_AXIS_LABELS,
  RU_PHASE_LABELS, EN_PHASE_LABELS } from './neo-profile.mjs';
import { radarSvg } from './neo-radar.mjs';
import { loadOpenings, theoryAt, openingText, openingTextFor, openingMistakes, parseShapes,
  commentTokens, chapterName, practiceEntries } from './neo-openings.mjs';
import { playSound, soundForVerdict } from './neo-sound.mjs';
import { searchGames, loadPinned, pinNickname, unpinNickname, lastNickname,
  rememberNickname, describeGame } from './li-games.mjs';
import { Chess } from './vendor/chess.mjs';
import { winPercent } from './vendor/lichessneo/coach.bundle.mjs';

const $ = id => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const square = value => /^[a-h][1-8]$/.test(value || '');
const SYMBOL = { brilliant: '!!', great: '!', book: '▤', best: '★', excellent: '✓', good: '✓', inaccuracy: '?!', mistake: '?', miss: '○', blunder: '??' };
const MOMENT = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);
const GLYPHS = { wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙', bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟' };
const COACHES = [
  [1, 'Пион'], [2, 'Фенек'], [3, 'Дино'], [4, 'Аксолотль'], [5, 'Лягушка'], [6, 'Пчёлка'], [7, 'Осьминог'],
  [8, 'Робот'], [9, 'Гриб'], [10, 'Улитка'], [11, 'Призрак'], [12, 'Кактус'], [13, 'Тост'], [14, 'Ладья'],
  // Neo keeps coach 15 (the knight) hidden while it is being reworked.
  [16, 'Слон'], [17, 'Король'], [18, 'Ферзь'], [19, 'Кролик'], [20, 'Кот'], [21, 'Дракон'],
  [22, 'Яйцо'], [23, 'Газировка'], [24, 'Облако'], [25, 'Слайм'], [26, 'Звёздочка'],
];
const SETS = new Set(['classic', 'mochi', 'mellow', 'poppy', 'bop', 'pebble', 'loop', 'fold', 'bitty']);
const BOARDS = new Set(['violet', 'wood', 'forest', 'slate', 'marble', 'portoro', 'terrazzo',
  'burl', 'olmo', 'palisander', 'zellige', 'felt', 'leather', 'cork', 'blueprint']);
// The panel's tabs, in the order they are shown and cycled.
const TABS = ['summary', 'review', 'openings', 'practice', 'explorer', 'games', 'moves'];
const getStored = (key, fallback) => { try { return localStorage.getItem(`sf-neo-${key}`) ?? fallback; } catch (_) { return fallback; } };
const putStored = (key, value) => { try { localStorage.setItem(`sf-neo-${key}`, String(value)); } catch (_) { /* storage may be disabled */ } };

export function moveClassLabel(review, language = 'ru') {
  return (language === 'en' ? LABELS_EN : RU_LABELS)[review?.verdict.moveClass] || '';
}
export function moveClassSymbol(review) { return SYMBOL[review?.verdict.moveClass] || '•'; }

const chanceOf = score => !score ? null : score.kind === 'cp' ? winPercent(score.value)
  : score.value > 0 ? 100 : score.value < 0 ? 0 : null;
const scoreText = record => {
  if (!record) return '—';
  if ('mate' in record) return record.mate === 0 ? '#' : `${record.mate < 0 ? '−' : ''}#${Math.abs(record.mate)}`;
  return `${record.cp < 0 ? '−' : '+'}${(Math.abs(record.cp) / 100).toFixed(2)}`;
};
const moveLabel = move => `${move.number}${move.color === 'w' ? '.' : '…'} ${move.san}`;

function addGlyph(parent, code, spoken = false) {
  const glyph = make('span', `coach-piece${code[0] === 'b' ? ' black' : ''}`, GLYPHS[code] || '');
  if (spoken && GLYPHS[code]) {
    const names = { k: 'король', q: 'ферзь', r: 'ладья', b: 'слон', n: 'конь', p: 'пешка' };
    glyph.setAttribute('role', 'img');
    glyph.setAttribute('aria-label', `${code[0] === 'b' ? 'чёрные' : 'белые'}: ${names[code[1]]}`);
  } else glyph.setAttribute('aria-hidden', 'true');
  parent.append(glyph);
}

// Neo's comments use typed tokens, not HTML. Build DOM nodes instead of
// injecting source text: PGN tags and notation never become executable markup.
function appendToken(parent, kind, value, onChip) {
  if (kind === 'p') { addGlyph(parent, value); return; }
  if (kind === 's') { parent.append(make('b', 'coach-square', value)); return; }
  if (kind === 'o') {
    const [p, sq] = value.split(':'); addGlyph(parent, p, true); parent.append(make('b', 'coach-square', sq || '')); return;
  }
  let token = value;
  if (kind === 'n') {
    const split = value.indexOf(':');
    if (split < 0) { parent.append(document.createTextNode(value)); return; }
    parent.append(document.createTextNode(`${value.slice(0, split)} `)); token = value.slice(split + 1);
  }
  if (kind !== 'm' && kind !== 'n') { parent.append(document.createTextNode(value)); return; }
  const [raw, play] = token.split('@'), colon = raw.indexOf(':');
  const san = colon >= 0 ? raw.slice(colon + 1) : raw;
  const playable = /^([ab]):([a-h][1-8][a-h][1-8][qrbn]?(?:,[a-h][1-8][a-h][1-8][qrbn]?)*)$/.exec(play || '');
  const chip = make(playable ? 'button' : 'span', 'coach-chip', san);
  if (playable) { chip.type = 'button'; chip.title = 'Показать этот вариант на доске'; chip.addEventListener('click', () => onChip(playable[1], playable[2].split(','))); }
  parent.append(chip);
}
function appendComment(parent, text, onChip) {
  let index = 0;
  for (const match of text.matchAll(/\[\[(\w):(.+?)\]\]/g)) {
    parent.append(document.createTextNode(text.slice(index, match.index)));
    appendToken(parent, match[1], match[2], onChip);
    index = match.index + match[0].length;
  }
  parent.append(document.createTextNode(text.slice(index)));
}

/**
 * The engine's own moves, written as squares, in the notation a reader
 * knows: "e2e4" becomes "e4". A move that cannot be played is left as it is.
 */
export function uciToSan(fen, moves) {
  let chess;
  try { chess = new Chess(fen || undefined); } catch { return [...moves]; }
  const sans = [];
  for (const uci of moves) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) { sans.push(uci); continue; }
    const from = uci.slice(0, 2), to = uci.slice(2, 4), promotion = uci[4];
    let move = null;
    for (const candidate of chess.moves({ square: from, verbose: true })) {
      if (candidate.to !== to) continue;
      if ((candidate.promotion || 'q') !== (promotion || 'q')) continue;
      move = candidate; break;
    }
    if (!move) { sans.push(uci); continue; }
    const played = chess.move(move);
    sans.push(played.san);
  }
  return sans;
}

/**
 * The move a reader sees, in the notation the engine works with: "Nf3"
 * becomes "g1f3". The position tells which knight it is.
 */
export function sanToUci(fen, san) {
  let chess;
  try { chess = new Chess(fen || undefined); } catch { return null; }
  const clean = String(san).replace(/[+#!?]/g, '');
  for (const candidate of chess.moves({ verbose: true })) {
    if (candidate.san === clean) return candidate.lan;
  }
  return null;
}

const svg = (name, attrs) => {  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attrs)) e.setAttribute(key, String(value));
  return e;
};

export class ReviewPanel {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.tab = 'review'; this.view = null; this.mountSerial = 0; this.mounting = false;
    this.lastSpeech = ''; this.talkingTimer = 0;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.coach = Number(getStored('coach', '4'));
    if (!COACHES.some(([id]) => id === this.coach)) this.coach = 4;
    this.language = getStored('language', 'ru') === 'en' ? 'en' : 'ru';
    this.motion = getStored('motion', '1') !== '0';
    this.draw = getStored('draw', '1') !== '0';
    this.sound = getStored('sound', '0') === '1';
    this.board = getStored('board', 'violet'); if (!BOARDS.has(this.board)) this.board = 'violet';
    this.pieces = getStored('pieces', 'classic'); if (!SETS.has(this.pieces)) this.pieces = 'classic';
    this.theme = getStored('theme', 'dark') === 'light' ? 'light' : 'dark';
    for (const [id, name] of COACHES) { const option = make('option', '', name); option.value = id; $('coach-pick').append(option); }
    $('coach-pick').value = String(this.coach); $('coach-language').value = this.language;
    $('coach-motion').checked = this.motion; $('coach-drawings').checked = this.draw;
    $('coach-sound').checked = this.sound;
    $('board-theme').value = this.board; $('piece-theme').value = this.pieces;
    $('ui-theme').value = this.theme;
    // The explorer asks a server on this machine; the address is kept.
    $('explorer-url').value = getStored('explorer-url', location.origin);
    this.updateAppearance(); this.showStill();
    $('coach-pick').addEventListener('change', event => {
      this.coach = Number(event.target.value); putStored('coach', this.coach); this.showStill();
      this.view?.setCoach(this.coach); this.lastSpeech = ''; this.callbacks.redraw();
    });
    $('coach-language').addEventListener('change', event => {
      this.language = event.target.value === 'en' ? 'en' : 'ru'; putStored('language', this.language);
      this.lastSpeech = ''; this.callbacks.redraw();
    });
    $('coach-motion').addEventListener('change', event => {
      this.motion = event.target.checked; putStored('motion', this.motion ? '1' : '0'); this.syncMascot();
    });
    $('coach-drawings').addEventListener('change', event => {
      this.draw = event.target.checked; putStored('draw', this.draw ? '1' : '0'); this.callbacks.redraw();
    });
    $('coach-sound').addEventListener('change', event => {
      this.sound = event.target.checked; putStored('sound', this.sound ? '1' : '0');
      if (this.sound) playSound('tick', { volume: 0.6 });
    });
    $('board-theme').addEventListener('change', event => {
      if (!BOARDS.has(event.target.value)) return; this.board = event.target.value; putStored('board', this.board); this.updateAppearance();
    });
    $('piece-theme').addEventListener('change', event => {
      if (!SETS.has(event.target.value)) return; this.pieces = event.target.value; putStored('pieces', this.pieces); this.updateAppearance();
    });
    $('ui-theme').addEventListener('change', event => {
      this.theme = event.target.value === 'light' ? 'light' : 'dark'; putStored('theme', this.theme); this.updateAppearance();
    });
    for (const name of TABS) {
      $(`tab-${name}`).addEventListener('click', () => this.setTab(name));
      $(`tab-${name}`).addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const next = (TABS.indexOf(name) + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
        this.setTab(TABS[next]); $(`tab-${TABS[next]}`).focus();
      });
    }
    $('coach-avatar').addEventListener('click', () => this.view?.poke());
    $('explorer-go').addEventListener('click', () => {
      putStored('explorer-url', ($('explorer-url').value || '').trim());
      void this.askExplorer();
    });
    $('explorer-url').addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault(); void this.askExplorer();
    });
    // The games of a player: by nickname, with the pinned ones at hand.
    $('games-nick').value = lastNickname();
    $('games-search-go').addEventListener('click', () => void this.searchGames());
    $('games-nick').addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault(); void this.searchGames();
    });
    $('games-site').addEventListener('change', () => this.renderPinned());
    $('games-pin').addEventListener('click', () => {
      const nickname = ($('games-nick').value || '').trim();
      const site = $('games-site').value;
      try {
        pinNickname(nickname, site);
        this.renderPinned();
        $('games-note').textContent = `Ник ${nickname} закреплён.`;
      } catch (error) {
        $('games-note').textContent = error.message;
      }
    });
    this.renderPinned();
    $('coach-explain').addEventListener('click', () => callbacks.explain());
    $('coach-best').addEventListener('click', () => callbacks.best());
    $('coach-retry').addEventListener('click', () => callbacks.retry());
    $('coach-next').addEventListener('click', () => callbacks.next());
    $('retry-hint').addEventListener('click', () => callbacks.hint());
    $('retry-cancel').addEventListener('click', () => callbacks.cancelRetry());
    $('review-graph').addEventListener('click', event => {
      const state = callbacks.state(); if (!state.tree) return;
      const path = [state.tree.root, ...lineThrough(state.selected)], box = event.currentTarget.getBoundingClientRect();
      if (!box.width) return;
      const index = Math.max(0, Math.min(path.length - 1, Math.round((event.clientX - box.left) / box.width * (path.length - 1))));
      callbacks.select(path[index]);
    });
    $('review-graph').addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const state = callbacks.state(); if (!state.tree || !state.selected) return;
      event.preventDefault(); event.stopPropagation();
      const path = [state.tree.root, ...lineThrough(state.selected)], index = path.indexOf(state.selected);
      const target = event.key === 'Home' ? 0 : event.key === 'End' ? path.length - 1
        : Math.max(0, Math.min(path.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
      callbacks.select(path[target]);
    });
    this.reduced.addEventListener?.('change', () => this.syncMascot());
    this.setTab('review', false);
    // The still is visible immediately; the heavy, local Three.js chunk is
    // loaded only for an animated coach and discarded safely if switched off.
    this.syncMascot();
  }

  updateAppearance() {
    const root = document.documentElement; root.dataset.boardTheme = this.board; root.dataset.pieceTheme = this.pieces;
    root.dataset.uiTheme = this.theme;
    if (this.pieces !== 'classic') {
      for (const color of ['w', 'b']) for (const role of ['P', 'N', 'B', 'R', 'Q', 'K'])
        root.style.setProperty(`--neo-${color}${role}`, `url("vendor/lichessneo/img/pieces/${this.pieces}/${color}${role}.webp")`);
    }
  }
  showStill() { $('coach-avatar').style.setProperty('--coach-still', `url("vendor/lichessneo/img/coaches/mascot-${this.coach}.webp")`); }
  destroyMascot() {
    this.mountSerial++; this.mounting = false; clearTimeout(this.talkingTimer);
    this.view?.destroy(); this.view = null; $('coach-avatar').classList.remove('is-live');
  }
  async syncMascot() {
    if (!this.motion || this.reduced.matches) { this.destroyMascot(); return; }
    if (this.view || this.mounting) return;
    const serial = ++this.mountSerial; this.mounting = true;
    try {
      const { mountMascot } = await import('./vendor/lichessneo/mascot.bundle.mjs');
      if (serial !== this.mountSerial || !this.motion || this.reduced.matches) return;
      this.view = mountMascot($('coach-avatar'), { greets: true, onDrawn: () => {
        if (serial !== this.mountSerial) return;
        $('coach-avatar').classList.add('is-live'); this.view?.setMood(this.mood || 'neutral');
      } });
      this.view?.setCoach(this.coach); this.view?.setMood(this.mood || 'neutral');
    } catch (error) { console.warn('3D-тренер недоступен, показана картинка:', error); }
    finally { if (serial === this.mountSerial) this.mounting = false; }
  }
  setTab(name, redraw = true) {
    this.tab = name;
    for (const tab of TABS) {
      const active = name === tab; $(`tab-${tab}`).setAttribute('aria-selected', String(active));
      $(`tab-${tab}`).tabIndex = active ? 0 : -1;
    }
    $('review-summary').hidden = name !== 'summary';
    $('review-content').hidden = name !== 'review';
    $('openings-panel').hidden = name !== 'openings';
    $('practice-panel').hidden = name !== 'practice';
    $('explorer-panel').hidden = name !== 'explorer';
    $('games-panel').hidden = name !== 'games';
    $('moves-panel').hidden = name === 'summary' || name === 'openings' || name === 'practice'
      || name === 'explorer' || name === 'games';
    if (redraw) this.callbacks.redraw();
  }

  comment(review) {
    try { return coachComment(review, this.language, this.coach); }
    catch (error) { console.warn('Не удалось построить объяснение тренера:', error); return null; }
  }

  drawings(review) {
    if (!this.draw || !review || review.uncertain) return [];
    const marks = this.comment(review)?.drawing || [], shapes = [];
    const color = tone => tone === 'attack' ? 'red' : tone === 'defense' ? 'green' : 'blue';
    const ring = (s, tone) => { if (square(s)) shapes.push({ orig: s, brush: color(tone) }); };
    for (const mark of marks) {
      if (mark.kind === 'ring' || mark.kind === 'barred') ring(mark.square, mark.tone);
      else if (mark.kind === 'link' && square(mark.from) && square(mark.to) && mark.from !== mark.to)
        shapes.push({ orig: mark.from, dest: mark.to, brush: color(mark.tone) });
      else if (mark.kind === 'cells' || mark.kind === 'run') for (const s of mark.squares) ring(s, mark.tone);
      else if (mark.kind === 'area') { ring(mark.from, 'plan'); ring(mark.to, 'plan'); }
      if (shapes.length >= 32) break;
    }
    return shapes.slice(0, 32);
  }

  render(state) {
    if (!state.tree || !state.selected) return;
    const path = lineThrough(state.selected), current = state.selected;
    this.renderGraph(state.tree, path, current);
    this.renderMoments(path, current);
    if (this.tab === 'summary') this.renderSummary(path, state.tree.headers, current);
    if (this.tab === 'openings') this.renderOpenings(path, current);
    if (this.tab === 'practice') this.renderPractice(path, current);
    if (this.tab === 'explorer') this.renderExplorer(path, current);
    this.renderCoach(state);
  }

  /**
   * Shows a move the theory names on the board. The text gives the move in
   * the notation a reader knows; the tree wants it as squares.
   */
  playMove(current, san) {
    if (!current) return;
    const fen = positionForNode(this.callbacks.state().tree, current).chess.fen();
    const uci = sanToUci(fen, san);
    if (!uci) return;
    this.callbacks.chip(current, 'b', [uci]);
  }

  /**
   * The opening the game follows: what the line is about, the moves theory
   * goes on with, and the errors players make in it. The data are read once,
   * lazily, so a game that leaves the opening never pays for them.
   */
  renderOpenings(path, current) {
    const holder = $('openings-panel');
    const moves = path.filter(item => item.move).map(item => item.move.san);
    const key = moves.map(san => san.replace(/[+#]/g, '')).join(' ');
    if (!key) {
      holder.replaceChildren(make('p', 'moment-empty', 'Дебют закончился: выбранная позиция вне начальной теории.'));
      return;
    }
    const wrap = document.createDocumentFragment();
    wrap.append(make('div', 'summary-section', 'Открывающий дебют'));
    const entry = theoryAt(moves);
    if (!entry) {
      wrap.append(make('p', 'moment-empty', `Для варианта «${key}» в данных нет теории.`));
      holder.replaceChildren(wrap);
      return;
    }
    const text = openingTextFor(moves, this.language);
    if (text) {
      const paragraph = make('p', 'opening-text');
      appendComment(paragraph, commentTokens(text.text), (base, chipMoves) => this.callbacks.chip(current, base, chipMoves));
      paragraph.append(make('small', 'opening-source', text.translated
        ? (text.exact ? 'Перевод на русский.' : `Перевод на русский: описание линии «${text.line}».`)
        : 'Оригинальный английский текст Neo: русского перевода пока нет.'));
      wrap.append(paragraph);
    }
    const next = entry.next || [];
    if (next.length) {
      wrap.append(make('div', 'summary-section', 'Теория продолжается'));
      const row = make('div', 'opening-next');
      for (const san of next.slice(0, 6)) {
        const chip = make('button', 'opening-chip', san);
        chip.type = 'button';
        chip.addEventListener('click', () => this.playMove(current, san));
        row.append(chip);
      }
      wrap.append(row);
    }
    const mistakes = openingMistakes(entry, this.language);
    if (mistakes.length) {
      wrap.append(make('div', 'summary-section', 'Частые ошибки здесь'));
      const list = make('div', 'opening-mistakes');
      for (const mistake of mistakes.slice(0, 4)) {
        const box = make('div', 'opening-mistake');
        const head = make('button', 'opening-mistake-move', `${mistake.move} ${mistake.mark}`);
        head.type = 'button';
        head.addEventListener('click', () => this.playMove(current, mistake.move));
        box.append(head);
        if (mistake.text) {
          const paragraph = make('p', 'opening-mistake-text');
          appendComment(paragraph, commentTokens(mistake.text), (base, chipMoves) => this.callbacks.chip(current, base, chipMoves));
          box.append(paragraph);
          if (this.language === 'ru' && !mistake.translated)
            box.append(make('small', 'opening-source', 'Оригинальный английский текст Neo: русского перевода пока нет.'));
        }
        list.append(box);
      }
      wrap.append(list);
    }
    const shapes = parseShapes(entry.shapes);
    if (shapes.length) {
      const marks = make('div', 'opening-shapes');
      marks.append(make('span', '', 'На доске:'));
      for (const mark of shapes) {
        const tone = { G: 'зелёный', R: 'красный', B: 'синий', Y: 'жёлтый' }[mark.tone] || '';
        marks.append(make('span', 'opening-shape', mark.kind === 'arrow'
          ? `${mark.from}→${mark.to} (${tone})` : `${mark.square} (${tone})`));
      }
      wrap.append(marks);
    }
    wrap.append(make('p', 'summary-section', `Глава: ${chapterName(entry.chapter, this.language)}`));
    holder.replaceChildren(wrap);
  }

  /**
   * Practice: the errors players make in the opening, as questions. The
   * reader is asked to find the move the theory punishes.
   */
  renderPractice(path, current) {
    const holder = $('practice-panel');
    const moves = path.filter(item => item.move).map(item => item.move.san);
    const entry = theoryAt(moves);
    const wrap = document.createDocumentFragment();
    wrap.append(make('div', 'summary-section', 'Практика дебютов'));
    const mistakes = entry ? openingMistakes(entry, this.language) : [];
    if (!mistakes.length) {
      const all = this.practicePool();
      if (!all.length) {
        wrap.append(make('p', 'moment-empty', 'Задачи появятся, когда теория дебютов будет загружена.'));
        holder.replaceChildren(wrap);
        return;
      }
      wrap.append(make('p', 'moment-empty', 'В этом дебюте частых ошибок нет. Вот задачи из других линий:'));
      const list = make('div', 'practice-list');
      for (const task of all.slice(0, 5)) list.append(this.practiceCard(task, current));
      wrap.append(list);
      holder.replaceChildren(wrap);
      return;
    }
    const list = make('div', 'practice-list');
    for (const mistake of mistakes.slice(0, 6)) {
      list.append(this.practiceCard({ ...mistake, line: entry.line }, current));
    }
    wrap.append(list);
    holder.replaceChildren(wrap);
  }

  /** A task: the move to find, and the moves that punish it. */
  practiceCard(mistake, current) {
    const box = make('div', 'practice-card');
    const head = make('div', 'practice-head');
    head.append(make('span', '', 'Найдите ход'), make('small', '', mistake.mark || '?'));
    box.append(head);
    if (mistake.line) box.append(make('p', 'practice-line', `Позиция: ${mistake.line}`));
    const answer = make('p', 'practice-answer');
    answer.hidden = true;
    answer.append(make('span', 'practice-punish', `Ошибочный ход: ${mistake.move}`));
    if (mistake.punish) answer.append(make('span', 'practice-punish', `Наказание: ${mistake.punish}`));
    if (mistake.text) {
      const paragraph = make('p', 'opening-mistake-text');
      appendComment(paragraph, commentTokens(mistake.text), (base, chipMoves) => this.callbacks.chip(current, base, chipMoves));
      answer.append(paragraph);
    }
    box.append(answer);
    const reveal = make('button', 'practice-reveal', 'Показать решение');
    reveal.type = 'button';
    reveal.addEventListener('click', () => {
      answer.hidden = !answer.hidden;
      reveal.textContent = answer.hidden ? 'Показать решение' : 'Скрыть решение';
    });
    box.append(reveal);
    return box;
  }

  /** A few tasks from anywhere in the data, for a game outside the theory. */
  practicePool() {
    if (this.practiceTasks) return this.practiceTasks;
    this.practiceTasks = [];
    for (const entry of practiceEntries()) {
      for (const mistake of openingMistakes(entry, this.language)) {
        this.practiceTasks.push({ ...mistake, line: entry.line });
        if (this.practiceTasks.length >= 40) return this.practiceTasks;
      }
    }
    return this.practiceTasks;
  }

  /**
   * The explorer: the evaluation of the position, asked of the same
   * Stockfish 11 that stands on the page, but through the local server. The
   * server answers with CORS headers, so the page may be served from another
   * local port. Nothing leaves the machine.
   */
  renderExplorer(path, current) {
    const holder = $('explorer-lines');
    if (!this.explorerAsked) {
      holder.replaceChildren(make('p', 'moment-empty',
        'Нажмите «Спросить», чтобы увидеть оценки позиции.'));
      return;
    }
    if (this.explorerBusy) {
      holder.replaceChildren(make('p', 'moment-empty', 'Считаем…'));
      return;
    }
    if (this.explorerError) {
      holder.replaceChildren(make('p', 'moment-empty', this.explorerError));
      return;
    }
    const lines = this.explorerLines || [];
    if (!lines.length) {
      holder.replaceChildren(make('p', 'moment-empty', 'Сервер не вернул вариантов.'));
      return;
    }
    const list = make('div', 'explorer-list');
    for (const line of lines) {
      const row = make('div', 'explorer-line');
      const score = make('span', 'explorer-score', line.score
        ? (line.score.kind === 'mate' ? `#${line.score.value}`
          : `${line.score.value >= 0 ? '+' : '−'}${(Math.abs(line.score.value) / 100).toFixed(2)}`)
        : '—');
      row.append(score);
      const chips = make('span', 'explorer-pv');
      for (const san of line.pv.slice(0, 8)) {
        const chip = make('button', 'opening-chip', san);
        chip.type = 'button';
        chip.addEventListener('click', () => this.playMove(current, san));
        chips.append(chip);
      }
      row.append(chips);
      list.append(row);
    }
    holder.replaceChildren(list);
  }

  /**
   * Asks the local server for the evaluation of the current position. The
   * server is the one that runs the engine; the browser only reads.
   */
  async askExplorer() {
    const base = ($('explorer-url').value || '').trim().replace(/\/+$/, '');
    if (!base) {
      this.explorerError = 'Укажите адрес локального сервера.';
      this.explorerAsked = true; this.explorerLines = [];
      this.renderExplorer([], this.callbacks.state()?.selected); return;
    }
    this.explorerBusy = true; this.explorerError = ''; this.explorerAsked = true;
    this.explorerLines = [];
    this.renderExplorer([], null);
    try {
      const state = this.callbacks.state();
      const fen = state.tree ? state.tree.initialFen : undefined;
      const moves = lineThrough(state.selected).filter(item => item.move).map(item => item.move.lan);
      const url = `${base}/api/explore?fen=${encodeURIComponent(fen)}`
        + `&moves=${encodeURIComponent(moves.join(' '))}&multipv=3`;
      const answer = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await answer.json();
      if (data.error) this.explorerError = `Сервер: ${data.error}`;
      else {
        // The engine writes squares; the reader knows the algebraic notation.
        const position = new Chess(fen);
        for (const uci of moves) {
          const from = uci.slice(0, 2), to = uci.slice(2, 4);
          const found = position.moves({ square: from, verbose: true })
            .find(candidate => candidate.to === to);
          if (found) position.move(found);
        }
        this.explorerLines = (data.lines || []).map(line => ({
          score: line.score,
          pv: uciToSan(position.fen(), line.pv || []),
        }));
      }
    } catch (error) {
      this.explorerError = `Сервер недоступен (${error.message}). Проверьте, что он запущен.`;
      this.explorerLines = [];
    } finally {
      this.explorerBusy = false;
      this.renderExplorer([], this.callbacks.state()?.selected);
    }
  }

  /**
   * The games of a player, asked of the site the nickname belongs to. The
   * site answers; nothing is kept but the list itself.
   */
  async searchGames() {
    const nickname = ($('games-nick').value || '').trim();
    const site = $('games-site').value;
    const note = $('games-note'), list = $('games-list');
    rememberNickname(nickname);
    this.gamesBusy = true; this.gamesError = ''; this.games = [];
    note.textContent = 'Ищем партии…';
    list.replaceChildren();
    try {
      const games = await searchGames(site, nickname);
      this.games = games; this.gamesNickname = nickname; this.gamesSite = site;
      note.textContent = games.length
        ? `Найдено партий: ${games.length}. Нажмите на партию, чтобы разобрать её.`
        : 'У игрока нет партий по этим условиям.';
      this.renderGames();
      this.renderPinned();
    } catch (error) {
      this.gamesError = error.message || 'Не удалось получить партии.';
      note.textContent = this.gamesError;
    } finally {
      this.gamesBusy = false;
    }
  }

  /** The list of games that was found. */
  renderGames() {
    const list = $('games-list');
    if (this.gamesBusy) { list.replaceChildren(make('p', 'moment-empty', 'Ищем партии…')); return; }
    if (this.gamesError) { list.replaceChildren(make('p', 'moment-empty', this.gamesError)); return; }
    if (!this.games?.length) { list.replaceChildren(); return; }
    const nickname = this.gamesNickname;
    const fragment = document.createDocumentFragment();
    for (const game of this.games) {
      const row = make('article', 'game-row');
      const head = make('div', 'game-head');
      head.append(make('span', 'game-players', `${game.white} — ${game.black}`));
      head.append(make('span', 'game-result', describeGame(game, nickname)));
      row.append(head);
      const foot = make('div', 'game-foot');
      foot.append(make('span', 'game-site', game.site === 'lichess' ? 'Lichess' : 'Chess.com'));
      if (game.url) {
        const link = make('a', 'game-link', 'Открыть на сайте');
        link.href = game.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
        foot.append(link);
      }
      const open = make('button', 'game-open', 'Разобрать');
      open.type = 'button';
      open.addEventListener('click', () => this.callbacks.openGame?.(game));
      foot.append(open);
      row.append(foot);
      fragment.append(row);
    }
    list.replaceChildren(fragment);
  }

  /** The pinned nicknames, so that a known player is one tap away. */
  renderPinned() {
    const holder = $('games-pinned');
    const pinned = loadPinned();
    if (!pinned.length) { holder.replaceChildren(); return; }
    const fragment = document.createDocumentFragment();
    for (const entry of pinned) {
      const chip = make('span', 'games-chip');
      const button = make('button', 'games-chip-main', `${entry.nick} · ${entry.site === 'lichess' ? 'Lichess' : 'Chess.com'}`);
      button.type = 'button';
      button.addEventListener('click', () => {
        $('games-nick').value = entry.nick;
        $('games-site').value = entry.site;
        void this.searchGames();
      });
      const remove = make('button', 'games-chip-remove', '×');
      remove.type = 'button';
      remove.title = 'Открепить';
      remove.setAttribute('aria-label', `Открепить ${entry.nick}`);
      remove.addEventListener('click', () => { unpinNickname(entry.nick, entry.site); this.renderPinned(); });
      chip.append(button, remove);
      fragment.append(chip);
    }
    holder.replaceChildren(fragment);
  }

  renderGraph(tree, path, current) {
    const graph = $('review-graph'), width = 400, height = 90, nodes = [tree.root, ...path];
    const records = nodes.map((item, i) => {
      const neo = item.neo;
      if (neo && !neo.uncertain) return neo.after.whiteWinChance;
      if (item.positionResult) return chanceOf(item.positionResult.white);
      const next = path[i]; return next?.neo && !next.neo.uncertain ? next.neo.before.whiteWinChance : null;
    });
    const x = index => (index / Math.max(1, nodes.length - 1)) * width;
    const y = chance => height - Math.max(0, Math.min(100, chance)) * height / 100;
    const children = [svg('rect', { width, height, fill: '#25252c' }), svg('line', { x1: 0, x2: width, y1: height / 2, y2: height / 2, stroke: '#9999a5', 'stroke-opacity': '.45', 'stroke-dasharray': '4 4' })];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      if (run.length === 1) children.push(svg('circle', { cx: x(run[0]), cy: y(records[run[0]]), r: 2.5, fill: '#e6e6eb' }));
      else {
        const points = run.map(i => `${x(i).toFixed(1)},${y(records[i]).toFixed(1)}`).join(' L');
        children.push(svg('path', { d: `M${x(run[0]).toFixed(1)},${height} L${points} L${x(run.at(-1)).toFixed(1)},${height} Z`, fill: '#d8d8dd' }));
        children.push(svg('path', { d: `M${points}`, fill: 'none', stroke: '#f5f5f8', 'stroke-width': 1 }));
      }
      run = [];
    };
    records.forEach((value, i) => { if (value === null) flush(); else run.push(i); }); flush();
    path.forEach((item, i) => {
      const neo = item.neo;
      if (neo && !neo.uncertain && MOMENT.has(neo.verdict.moveClass) && records[i + 1] !== null)
        children.push(svg('circle', { cx: x(i + 1), cy: y(records[i + 1]), r: 3.5, fill: CLASS_COLORS[neo.verdict.moveClass] }));
    });
    const selected = nodes.indexOf(current);
    if (selected >= 0) children.push(svg('line', { x1: x(selected), x2: x(selected), y1: 0, y2: height, stroke: '#8c96ff', 'stroke-width': 2 }));
    graph.replaceChildren(...children);
    const known = records.filter(value => value !== null).length;
    graph.setAttribute('aria-label', `График примерных оценочных шансов белых: ${known} из ${nodes.length} позиций. Стрелки перемещают по линии.`);
    graph.setAttribute('aria-valuemin', '0'); graph.setAttribute('aria-valuemax', String(nodes.length - 1));
    graph.setAttribute('aria-valuenow', String(Math.max(0, selected)));
    graph.setAttribute('aria-valuetext', current.move ? `После ${moveLabel(current.move)}` : 'Начальная позиция');
    graph.setAttribute('aria-disabled', String(nodes.length < 2));
  }

  renderMoments(path, current) {
    const holder = $('review-moments'), moments = path.filter(item => item.neo && !item.neo.uncertain && MOMENT.has(item.neo.verdict.moveClass));
    if (!moments.length) { holder.replaceChildren(make('span', 'moment-empty', 'Ключевые моменты появятся после разбора.')); return; }
    const fragment = document.createDocumentFragment();
    for (const item of moments) {
      const review = item.neo, button = make('button', 'moment'); button.type = 'button';
      button.style.setProperty('--moment-color', CLASS_COLORS[review.verdict.moveClass]);
      button.setAttribute('aria-current', String(item === current));
      button.append(make('span', '', `${moveClassSymbol(review)} ${moveLabel(item.move)}`), make('small', '', RU_LABELS[review.verdict.moveClass]));
      button.addEventListener('click', () => this.callbacks.select(item)); fragment.append(button);
    }
    const left = holder.scrollLeft; holder.replaceChildren(fragment); holder.scrollLeft = left;
  }

  renderSummary(path, headers, current) {
    const holder = $('review-summary'), reviews = path.filter(item => item.neo && !item.neo.uncertain), verdicts = reviews.map(item => item.neo.verdict);
    const counts = classCounts(verdicts), wrap = document.createDocumentFragment();
    wrap.append(make('div', 'summary-title', 'Партия в цифрах'));
    wrap.append(make('p', 'summary-sub', `Проанализировано ${reviews.length} из ${path.length} ходов выбранной линии. Оценка приблизительна.`));
    const players = make('div', 'summary-players');
    const names = {};
    for (const [color, key, fallback] of [['white', 'White', 'Белые'], ['black', 'Black', 'Чёрные']]) {
      const box = make('div', 'summary-player', headers[key] && headers[key] !== '?' ? headers[key] : fallback);
      names[color] = headers[key] && headers[key] !== '?' ? headers[key] : fallback;
      const accuracy = playerAccuracy(verdicts, color);
      box.append(make('strong', '', accuracy === null ? '—' : `${accuracy.toFixed(1)}%`), make('span', '', 'точность по разобранным ходам'));
      players.append(box);
    }
    wrap.append(players);

    // The radar: each side's game in six scores. It needs the positions the
    // moves were played from, so it stays empty until the lines are judged.
    const profiles = { white: playerProfile(verdicts, 'white'), black: playerProfile(verdicts, 'black') };
    const radar = radarSvg(profiles, names, this.language === 'en' ? EN_AXIS_LABELS : RU_AXIS_LABELS);
    if (radar) {
      const frame = make('div', 'summary-radar-frame');
      frame.append(make('div', 'summary-section', 'Профиль игры'), radar);
      const legend = make('div', 'summary-radar-legend');
      for (const color of ['white', 'black']) {
        if (!profiles[color]) continue;
        const key = make('span', `summary-radar-key summary-radar-key--${color}`);
        key.append(make('i', ''), make('span', '', names[color]));
        legend.append(key);
      }
      frame.append(legend);
      wrap.append(frame);
    }

    // The phases of the game, each with its own accuracy.
    const phases = phaseBreakdown(verdicts);
    if (phases.length > 1) {
      const list = make('div', 'summary-phases');
      list.append(make('div', 'summary-section', 'Фазы партии'));
      const labels = this.language === 'en' ? EN_PHASE_LABELS : RU_PHASE_LABELS;
      for (const phase of phases) {
        const row = make('div', 'summary-phase');
        row.append(make('span', '', labels[phase.phase] || phase.phase),
          make('small', '', `${phase.moves.length} ${phase.moves.length === 1 ? 'ход' : 'ходов'}`),
          make('strong', '', phase.accuracy === null ? '—' : `${Math.round(phase.accuracy)}%`));
        list.append(row);
      }
      wrap.append(list);
    }

    for (const key of ['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder']) {
      const row = make('div', 'summary-row'); row.append(make('span', '', `${SYMBOL[key]}  ${RU_LABELS[key]}`));
      for (const color of ['white', 'black']) {
        const count = counts[color]?.[key] || 0, button = make('button', '', String(count)); button.type = 'button'; button.disabled = !count;
        button.setAttribute('aria-label', `${color === 'white' ? 'Белые' : 'Чёрные'}: ${RU_LABELS[key]} — ${count}`);
        button.addEventListener('click', () => {
          const matching = reviews.filter(item => item.neo.verdict.moveClass === key && item.neo.verdict.color === color);
          const next = matching.find(item => path.indexOf(item) > path.indexOf(current)) || matching[0];
          if (next) { this.setTab('review'); this.callbacks.select(next); }
        }); row.append(button);
      }
      wrap.append(row);
    }
    holder.replaceChildren(wrap);
  }

  renderCoach(state) {
    const current = state.selected, review = current.neo, verdict = review?.verdict;
    const badge = $('coach-badge'), title = $('coach-title'), text = $('coach-text'), score = $('coach-score'), themes = $('coach-themes');
    const verdictLine = $('coach-verdict-line');
    const action = ['coach-explain', 'coach-best', 'coach-retry', 'coach-next'];
    const errorClass = verdict && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(verdict.moveClass);
    const comment = !state.retry ? this.comment(review) : null;
    badge.style.background = ''; badge.style.color = '';
    themes.replaceChildren();
    if (state.retry) {
      badge.textContent = '?'; title.textContent = 'Попробуйте найти лучший ход'; score.textContent = '—';
      verdictLine.textContent = '';
      text.textContent = state.retry.feedback || 'Сделайте ход на доске. Засчитывается ход, выбранный движком.';
      this.mood = 'thinking';
    } else if (!current.move) {
      badge.textContent = '✦'; title.textContent = 'Давайте разберём партию'; score.textContent = '—';
      verdictLine.textContent = '';
      text.textContent = 'Сделайте ход или загрузите партию. Я помогу разобраться в идеях.'; this.mood = 'neutral';
    } else if (review && comment) {
      const cls = verdict.moveClass;
      badge.textContent = SYMBOL[cls]; badge.style.color = CLASS_COLORS[cls]; badge.style.background = `${CLASS_COLORS[cls]}26`;
      title.textContent = `${moveLabel(current.move)} · ${moveClassLabel(review, this.language)}`; score.textContent = scoreText(review.after);
      // The verdict's own sentence, the way Neo writes it above the comment.
      verdictLine.textContent = verdictSentence(cls, current.move.san, this.language);
      verdictLine.style.color = CLASS_COLORS[cls];
      const fragment = document.createDocumentFragment();
      for (const part of comment.parts) {
        const paragraph = make('p', part.detail ? 'coach-detail' : '');
        appendComment(paragraph, part.text, (base, moves) => this.callbacks.chip(current, base, moves)); fragment.append(paragraph);
      }
      text.replaceChildren(fragment);
      for (const theme of comment.themes) themes.append(make('span', 'coach-theme', (this.language === 'en' ? THEMES_EN : RU_THEMES)[theme] || theme));
      this.mood = comment.mood;
      // The sound of the verdict, once for each new one.
      const key = `${current.key || ''}:${cls}`;
      if (this.sound && key !== this.lastSoundKey) {
        this.lastSoundKey = key;
        playSound(soundForVerdict(moveClassLabel(review, 'ru')), { volume: 0.8 });
      }
    } else {
      badge.textContent = '✦'; title.textContent = moveLabel(current.move); score.textContent = '—';
      verdictLine.textContent = '';
      const thinking = [state.active, state.pending].some(task => task && !task.cancelled && task.node === current);
      text.textContent = current.move.san.includes('#') ? 'Мат! Партия окончена. Разбор хода покажет сравнение вариантов.'
        : thinking ? 'Смотрю позицию и сравниваю варианты…' : 'Нажмите «Разбор хода» или «Разбор линии», чтобы увидеть объяснение.';
      this.mood = thinking ? 'thinking' : 'neutral';
    }
    $('coach-explain').disabled = !!state.retry || !current.move || (!current.result && !review);
    $('coach-best').disabled = !!state.retry || !verdict?.best;
    $('coach-retry').disabled = !!state.retry || !verdict?.best || !errorClass;
    $('coach-next').disabled = !!state.retry || !current.children.length;
    $('coach-retry-controls').hidden = !state.retry;
    const retryResult = state.retryResult?.node === current ? state.retryResult.text : '';
    $('retry-result').hidden = !retryResult || !!state.retry;
    $('retry-result').textContent = retryResult;
    for (const id of action) $(id).setAttribute('aria-disabled', String($(id).disabled));
    this.view?.setMood(this.mood);
    const speech = `${title.textContent}|${text.textContent}`;
    if (speech !== this.lastSpeech && comment && this.view && !this.reduced.matches) {
      clearTimeout(this.talkingTimer); this.view.setTalking(true);
      this.talkingTimer = setTimeout(() => this.view?.setTalking(false), 1500);
    }
    this.lastSpeech = speech;
  }
}
