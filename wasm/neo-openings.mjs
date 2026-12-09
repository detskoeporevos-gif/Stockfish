// The opening theory behind the coach: what a line is about, the moves it
// goes on with, and the errors players make in it. The data are LichessNeo's
// own (tools/openings/theory/*.json), whose texts are in part rewritten and
// translated from Wikibooks' Chess Opening Theory and Wikipedia's articles on
// the openings (CC BY-SA 4.0); see the licences beside the data.
//
// The data are loaded once, lazily: a game that never leaves the opening
// never pays for them. The texts come in English and French; the Russian ones
// are ours and cover the lines a club player meets most.
import { Chess } from './vendor/chess.mjs';

const DATA_URL = 'vendor/lichessneo/openings/';

// The chapters, in the order a reader meets them.
const CHAPTERS = [
  'first-moves', 'core', 'open-games', 'e4-sidelines', 'e5-defences', 'italian', 'sicilian',
  'french', 'caro-kann', 'scandinavian', 'petrov', 'queens-pawn', 'queens-gambit',
  'queens-gambit-declined', 'slav', 'dutch', 'kings-indian', 'nimzo-indian',
  'grunfeld', 'benoni', 'catalan', 'pirc-modern', 'four-knights', 'vienna',
  'scotch', 'london', 'english', 'kings-gambit', 'alekhine', 'ruy-lopez', 'd4-gambits', 'flank',
  'indian-sidelines', 'two-knights',
];

// Our Russian texts for the lines a player meets most. The rest keeps Neo's
// English, marked as such rather than passed off as a translation.
const RU = {
  'e4': 'Королевская пешка берёт под контроль сразу d5 и f5, открывая ферзя и слона по светлым полям. Это самый популярный первый ход: партия быстро вскрывается, фигуры выходят, рано возникают тактические удары. Главные ответы чёрных бьются за центр каждый по-своему: {e5} встречает пешку в лоб, {c5} (сицилианская) атакует [d4] с фланга, {e6} и {c6} готовят встречный [d5].',
  'e4 e5': 'Открытая партия: чёрные повторяют белых, забирают равную долю центра и освобождают тёмного слона и ферзя. Пешка на [e5] останавливает белого коня, а чёрный ферзь выходит на открытую диагональ. Дальше решает, кто первым разменяет ферзя на ладью и начнёт атаку на короля.',
  'e4 e5 Nf3': 'Конь выходит на сильнейшую клетку, бьёт пешку на [e5] и приближает белых к рокировке. Чёрным теперь надо думать о пешке: {Nc6} закрывает коня, {Nf6} атакует [e5] и готови [d5], {d6} строит пешечный занавес и готови [e6] и [c6].',
  'e4 c5': 'Сицилианская защита: чёрные не берут центр пешкой, а подрывают его [c5] и уходят на фланг, {d6} или {e6}. Партия становится острой и несимметричной: белые давят на фланге g, чёрные идут встречной атакой на стороне короля.',
  'e4 e6': 'Французская защита: чёрные оставляют центр белым, но укрепляют его пунктом [d5] и готовят [f5] или [c5]. Белые получают простор, чёрные — твёрдую позицию и контратаки. Ключ к партии — как белые разменяют ферзя на ладью в центре.',
  'd4': 'Ферзовая пешка забирает центр [d4] и [e4] и открывает слона на [c1]. Это второй по популярности первый ход: чёрные отвечают [d5] (закрытый центр) или {Nf6} и {c5} (с Sicilian' + "'" + 's countergambit), и партия идёт совсем иначе, чем в открытой.',
  'd4 d5': 'Закрытый центр: чёрные ставят ладью рядом с пешкой и играют на [e4] или [c4]. Белые могут обменять пешки и начать наступление на ферзя ([c4] — «разменная линия»), но это даёт чёрным контроль над центром.',
  'c4': 'Английское начало: белые бьют [d4] и [e4] одним ладейным заходом, получая косяк на ферзя и лёгкую позицию для слонов. Популярно и спокойно: борьба идёт за [d5], а не за центр, и часто переходит в симметричную middlegame-позицию.',
};

const RU_MOVES = {
  'e4': ['e5', 'c5', 'e6', 'c6', 'd5', 'Nf6'],
  'e4 e5': ['Nf3', 'Nc6', 'Bc4', 'Nf6', 'Bc5', 'd6'],
  'e4 e5 Nf3': ['Nc6', 'Nf6', 'd6', 'Bc4', 'Bb4'],
  'e4 c5': ['Nf3', 'd6', 'Nc3', 'Nc6', 'g6'],
  'e4 e6': ['d4', 'd5', 'Nc3', 'Nf6'],
  'd4': ['d5', 'Nf6', 'c5', 'e6', 'g6'],
  'd4 d5': ['c4', 'e6', 'Nf6', 'Nc3'],
  'c4': ['e5', 'Nf6', 'c5', 'e6', 'Nc3'],
};

/** A chapter's entries, once they are read. */
const chapters = new Map();
let reading = null;

/** Reads the chapters once, and calls `loaded` when they are all in. */
export function loadOpenings(loaded, failed = () => {}) {
  if (chapters.size) { loaded(); return; }
  if (reading) return;
  const wanted = [...new Set(CHAPTERS)];
  let pending = wanted.length;
  const done = () => { if (--pending <= 0) loaded(); };
  reading = Promise.all(wanted.map(name =>
    fetch(`${DATA_URL}${name}.json`)
      .then(response => {
        if (!response.ok) throw new Error(`${name}: ${response.status}`);
        return response.json();
      })
      .then(entries => { chapters.set(name, entries); done(); })
      .catch(() => { done(); })))
    .catch(failed);
}

/** Every entry of every chapter, in the order the chapters are read. */
function allEntries() {
  const entries = [];
  for (const name of CHAPTERS) {
    const list = chapters.get(name);
    if (list) for (const entry of list) entries.push({ ...entry, chapter: name });
  }
  return entries;
}

const keyOf = moves => moves.map(san => san.replace(/[+#]/g, '')).join(' ');

/** The entries by their line, so a position is found without a scan. */
let index = null;
function buildIndex() {
  if (index) return index;
  index = new Map();
  for (const entry of allEntries()) {
    const key = keyOf(entry.line.split(' '));
    if (!index.has(key)) index.set(key, entry);
  }
  return index;
}

/**
 * The theory of the position reached by `moves` (SAN), and of the position
 * before them. Null when the opening is not one the data cover.
 */
export function theoryAt(moves) {
  const key = keyOf(moves);
  if (!key) return null;
  return buildIndex().get(key) || null;
}

/** The theory of the position the given FEN stands in, by its moves. */
export function theoryOfFen(fen, moves = []) {
  const found = theoryAt(moves);
  if (found) return found;
  return null;
}

/** The chapter's name, in Russian, for the reader. */
const CHAPTER_RU = {
  'first-moves': 'Первые ходы', core: 'Основные дебюты', 'open-games': 'Открытые партии',
  'e4-sidelines': 'Побочные варианты за 1.e4', 'e5-defences': 'Ответы на 1.e4 e5',
  italian: 'Итальянская партия', sicilian: 'Сицилианская защита', french: 'Французская защита',
  'caro-kann': 'Защита Каро-Канн', scandinavian: 'Скандинавская защита', petrov: 'Защита Петрова',
  'queens-pawn': 'Ферзовая пешка', 'queens-gambit': 'Ферзовый гамбит', 'queens-gambit-declined': 'Отказанный ферзовый гамбит',
  slav: 'Славянская защита', 'semi-slav': 'Полуславянская защита', dutch: 'Голландская защита',
  'kings-indian': 'Защита Кings Indian', 'nimzo-indian': 'Защита Нимцо-Индиан', grunfeld: 'Защита Грюнфельда',
  benoni: 'Защита Бенони', catalan: 'Каталонская защита', bogo: 'Защита Бого', 'pirc-modern': 'Защита Пирца',
  philidor: 'Защита Филидора', 'four-knights': 'Четыре коня', vienna: 'Венская защита', scotch: 'Шотландская партия',
  danish: 'Датская защита', bishop: 'Лондонская система', english: 'Английское начало',
  'kings-gambit': 'Королевский гамбит', alekhine: 'Защита Алехина', 'd4-gambits': 'Гамбиты за белых',
  flank: 'Фланговые дебюты', 'indian-sidelines': 'Индийские варианты',
};

export function chapterName(chapter, language = 'ru') {
  if (language === 'en') return chapter;
  return CHAPTER_RU[chapter] || chapter;
}

/**
 * The opening text of a position, with its moves as Neo's tokens. The text
 * comes from our Russian lines where we have one, and from Neo's English
 * otherwise, which is said plainly rather than hidden.
 */
export function openingText(entry, language = 'ru') {
  if (!entry) return null;
  const key = keyOf(entry.line.split(' '));
  if (language === 'ru' && RU[key]) return { text: RU[key], translated: true };
  if (language === 'ru' && RU_MOVES[key]) return null;
  const source = language === 'fr' ? entry.fr : entry.en;
  if (!source) return null;
  return { text: source, translated: false };
}

/**
 * The text of the position or of the line it came from. Our Russian texts
 * cover the main lines, so the nearest one up the line is used when the
 * position itself has none; the text says which position it describes.
 */
export function openingTextFor(moves, language = 'ru') {
  const entry = theoryAt(moves);
  if (!entry) return null;
  const own = openingText(entry, language);
  if (own?.translated) return { ...own, entry, exact: true };
  if (language === 'ru') {
    const words = keyOf(moves).split(' ').filter(Boolean);
    for (let length = words.length - 1; length > 0; length--) {
      const key = words.slice(0, length).join(' ');
      if (RU[key]) return { text: RU[key], translated: true, entry, exact: false, line: key };
    }
  }
  return own ? { ...own, entry, exact: true } : null;
}

/** The moves theory goes on with, as tokens of the coach's markup. */
export function theoryMoves(entry, position) {
  if (!entry?.next?.length) return null;
  return entry.next.map(san => `[[m:${san}]]`).join(' ');
}

/**
 * The errors players make in this opening, each with its move, its mark, the
 * moves that punish it and what the coach says.
 */
export function openingMistakes(entry, language = 'ru') {
  if (!entry?.mistakes?.length) return [];
  return entry.mistakes.map(mistake => ({
    move: mistake.move,
    mark: mistake.mark || '?',
    punish: mistake.punish || '',
    text: language === 'fr' ? (mistake.fr || mistake.en) : (mistake.en || ''),
    shapes: mistake.shapes || [],
  }));
}

/**
 * The board marks of an entry or a mistake, in Lichess's brushes: "Ge2e4" is
 * a green arrow, "Rd5" a red square, "Bb1c2" a blue arrow.
 */
export function parseShapes(shapes) {
  if (!Array.isArray(shapes)) return [];
  const marks = [];
  for (const shape of shapes) {
    if (typeof shape !== 'string' || shape.length < 3) continue;
    const brush = shape[0].toUpperCase();
    const body = shape.slice(1);
    if (!'GRBY'.includes(brush)) continue;
    const square = /^[a-h][1-8]$/.test(body) ? body : null;
    const arrow = /^[a-h][1-8][a-h][1-8]$/.test(body) ? body : null;
    if (square) marks.push({ kind: 'square', square, tone: brush });
    else if (arrow) marks.push({ kind: 'arrow', from: arrow.slice(0, 2), to: arrow.slice(2, 4), tone: brush });
  }
  return marks;
}

/**
 * The text of a study comment, its moves and squares as the coach's tokens.
 * "[Nf3]" is a move, "[w:Re1]" a later move of White, and a square is
 * written as it is: (e5).
 */
const MARK = /\[(?:([wb]):)?([^\[\]]+)\]|\{([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)\}|\b([a-h][1-8])\b/g;
const SAN = /^(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?$/;

export function commentTokens(comment) {
  if (typeof comment !== 'string') return '';
  return comment.replace(MARK, (whole, letter, text, curly, square) => {
    if (curly) return `[[m:${curly}]]`;
    if (square) return `[[s:${square}]]`;
    if (!text) return whole;
    const trimmed = text.trim();
    if (letter) {
      const sans = trimmed.split(/\s+/);
      if (sans.length === 1 && SAN.test(sans[0]))
        return `[[m:${letter === 'w' ? 'w' : 'b'}:${sans[0]}]]`;
      return whole.slice(1, -1);
    }
    const sans = trimmed.split(/\s+/);
    if (sans.every(san => SAN.test(san)) && sans.length)
      return sans.map(san => `[[m:${san}]]`).join(' ');
    return whole.slice(1, -1);
  });
}

/** The moves of a line in SAN, from a chess game. */
export function lineMoves(game, upTo) {
  const moves = [];
  const chess = new Chess(game.initialFen);
  for (const move of game.moves.slice(0, upTo)) {
    if (!chess.move(move.san)) break;
    moves.push(move.san);
  }
  return moves;
}

export const OPENING_COUNT = () => chapters.size;

/**
 * A sample of the entries that carry errors, for the practice tab. They come
 * from the chapters a reader meets first, so the tasks are the mistakes that
 * really happen.
 */
const PRACTICE_CHAPTERS = ['core', 'sicilian', 'french', 'queens-gambit', 'italian',
  'caro-kann', 'kings-indian', 'nimzo-indian', 'english', 'dutch', 'scandinavian', 'ruy-lopez'];

export function practiceEntries() {
  const entries = [];
  for (const name of PRACTICE_CHAPTERS) {
    const list = chapters.get(name);
    if (!list) continue;
    for (const entry of list) if (entry.mistakes?.length) entries.push({ ...entry, chapter: name });
  }
  return entries;
}
