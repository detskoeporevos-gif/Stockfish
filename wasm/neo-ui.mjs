// The review panel and mascot live beside, not inside, Lichess. The chess tree
// and UCI scheduler remain owned by app.mjs; this module only reads their state.
import { lineThrough } from './game-tree.mjs';
import { coachComment, CLASS_COLORS, playerAccuracy, classCounts, RU_LABELS, RU_THEMES,
  LABELS_EN, THEMES_EN, verdictSentence } from './neo-adapter.mjs';
import { playerProfile, phaseBreakdown, PROFILE_AXES, RU_AXIS_LABELS, EN_AXIS_LABELS,
  RU_PHASE_LABELS, EN_PHASE_LABELS } from './neo-profile.mjs';
import { radarSvg } from './neo-radar.mjs';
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

const svg = (name, attrs) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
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
    this.board = getStored('board', 'violet'); if (!BOARDS.has(this.board)) this.board = 'violet';
    this.pieces = getStored('pieces', 'classic'); if (!SETS.has(this.pieces)) this.pieces = 'classic';
    this.theme = getStored('theme', 'dark') === 'light' ? 'light' : 'dark';
    for (const [id, name] of COACHES) { const option = make('option', '', name); option.value = id; $('coach-pick').append(option); }
    $('coach-pick').value = String(this.coach); $('coach-language').value = this.language;
    $('coach-motion').checked = this.motion; $('coach-drawings').checked = this.draw;
    $('board-theme').value = this.board; $('piece-theme').value = this.pieces;
    $('ui-theme').value = this.theme;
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
    $('board-theme').addEventListener('change', event => {
      if (!BOARDS.has(event.target.value)) return; this.board = event.target.value; putStored('board', this.board); this.updateAppearance();
    });
    $('piece-theme').addEventListener('change', event => {
      if (!SETS.has(event.target.value)) return; this.pieces = event.target.value; putStored('pieces', this.pieces); this.updateAppearance();
    });
    $('ui-theme').addEventListener('change', event => {
      this.theme = event.target.value === 'light' ? 'light' : 'dark'; putStored('theme', this.theme); this.updateAppearance();
    });
    for (const name of ['summary', 'review', 'moves']) {
      $(`tab-${name}`).addEventListener('click', () => this.setTab(name));
      $(`tab-${name}`).addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const tabs = ['summary', 'review', 'moves'], next = (tabs.indexOf(name) + (event.key === 'ArrowRight' ? 1 : 2)) % 3;
        this.setTab(tabs[next]); $(`tab-${tabs[next]}`).focus();
      });
    }
    $('coach-avatar').addEventListener('click', () => this.view?.poke());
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
    for (const tab of ['summary', 'review', 'moves']) {
      const active = name === tab; $(`tab-${tab}`).setAttribute('aria-selected', String(active));
      $(`tab-${tab}`).tabIndex = active ? 0 : -1;
    }
    $('review-summary').hidden = name !== 'summary';
    $('review-content').hidden = name !== 'review';
    $('moves-panel').hidden = name === 'summary';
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
    this.renderCoach(state);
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
    } else if (review?.uncertain) {
      badge.textContent = '≈'; title.textContent = `${moveLabel(current.move)} · оценки расходятся`; score.textContent = scoreText(review.after);
      verdictLine.textContent = '';
      text.textContent = 'Отдельные расчёты дали несогласованные оценки. Увеличьте время поиска и проверьте ход снова.'; this.mood = 'thinking';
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
    } else {
      badge.textContent = '✦'; title.textContent = moveLabel(current.move); score.textContent = '—';
      verdictLine.textContent = '';
      const thinking = [state.active, state.pending].some(task => task && !task.cancelled && task.node === current);
      text.textContent = current.move.san.includes('#') ? 'Мат! Партия окончена. Разбор хода покажет сравнение вариантов.'
        : thinking ? 'Смотрю позицию и сравниваю варианты…' : 'Нажмите «Разбор хода» или «Разбор линии», чтобы увидеть объяснение.';
      this.mood = thinking ? 'thinking' : 'neutral';
    }
    $('coach-explain').disabled = !!state.retry || !current.move || (!current.result && !review);
    $('coach-best').disabled = !!state.retry || !verdict?.best || !!review?.uncertain;
    $('coach-retry').disabled = !!state.retry || !verdict?.best || !errorClass || !!review?.uncertain;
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
