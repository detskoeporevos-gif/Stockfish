// Russian adaptation of LichessNeo's coach sentence pools. The English
// originals remain selectable. The facts, selection and judgment are Neo's;
// these templates are an independent translation/adaptation of its wording.
import { en } from './vendor/lichessneo/coach.bundle.mjs';

const roleLetter = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const roleNames = {
  pawn: ['пешка', 'пешку', 'пешки'], knight: ['конь', 'коня', 'коня'],
  bishop: ['слон', 'слона', 'слона'], rook: ['ладья', 'ладью', 'ладьи'],
  queen: ['ферзь', 'ферзя', 'ферзя'], king: ['король', 'короля', 'короля'],
};
const side = color => color === 'white' ? 'белые' : 'чёрные';
const sideGen = color => color === 'white' ? 'белых' : 'чёрных';
const title = s => s.replace(/^((?:\[\[[^\]]+\]\])?)([a-zа-яё])/u, (_, token, letter) => token + letter.toUpperCase());
const piece = (p, grammaticalCase = 1) => p && roleNames[p.role]
  ? `[[p:${p.color === 'white' ? 'w' : 'b'}${roleLetter[p.role]}]]${roleNames[p.role][grammaticalCase]}` : 'фигуру';
const named = (n, grammaticalCase = 1) => n ? `${piece(n.piece, grammaticalCase)}${n.square ? ` на ${n.square}` : ''}` : 'фигуру';
const pair = (a, b, grammaticalCase = 1) => `${piece(a, grammaticalCase)} и ${piece(b, grammaticalCase)}`;
const more = why => why ? `: ${why}` : '';

// For a line's better move Neo asks for a concise reason after the move.
const plainReasons = {
  doublesRooks: 'сдваивая ладьи', seventhRank: 'занимая седьмую горизонталь',
  rooksOnSeventh: 'сдваивая ладьи на седьмой горизонтали', rookLift: 'подключая ладью к атаке',
  minorityAttack: 'начиная пешечное наступление меньшинства', philidor: 'строя защиту Филидора',
  connectsRooks: 'соединяя ладьи', centralKing: 'активизируя короля', center: 'занимая центр',
  fightsCenter: 'борясь за центр', supportsCenter: 'поддерживая центр', castles: 'укрывая короля',
  behindPasser: 'ставя ладью за проходной пешкой', blocksPasser: 'останавливая проходную пешку',
  luft: 'создавая королю форточку', space: 'завоёвывая пространство', opposition: 'занимая оппозицию',
  distantOpposition: 'занимая дальнюю оппозицию', keySquare: 'занимая ключевое поле',
  cornerDraw: 'спасая ничью в углу', bridge: 'строя мостик в позиции Лусены',
  vancura: 'выстраивая защиту Ванцуры', checks: 'с шахом', discoveredCheck: 'со вскрытым шахом',
  pawnEnding: 'переходя в выигранный пешечный эндшпиль', zugzwang: 'создавая цугцванг',
};
function why(reason) {
  if (!reason) return 'улучшая позицию';
  if (reason.kind === 'both') return `${why(reason.first)} и ${why(reason.second)}`;
  if (plainReasons[reason.kind]) return plainReasons[reason.kind];
  const p = reason.piece ? piece(reason.piece) : '';
  switch (reason.kind) {
    case 'develops': return `развивая ${p}`;
    case 'outpost': return `занимая форпост: ${p}`;
    case 'saves': return `уводя из-под удара ${p}`;
    case 'guards': case 'backs': return `защищая ${p}`;
    case 'centralizes': return `централизуя ${p}`;
    case 'chases': case 'attacksPawn': return `атакуя ${p}`;
    case 'pins': return `связывая ${p}`;
    case 'takes': case 'takesWith': return `забирая ${p}`;
    case 'trades': return `разменивая ${p}`;
    case 'fork': return `нападая одновременно на ${pair(reason.first, reason.second)}`;
    case 'passedPawn': return reason.made ? 'создавая проходную пешку' : 'продвигая проходную пешку';
    case 'openFile': return `занимая ${reason.halfOpen ? 'полуоткрытую' : 'открытую'} вертикаль`;
    case 'fileBattery': case 'diagonalBattery': case 'preparesBattery': return 'создавая батарею';
    case 'facesKing': case 'attacksKing': return 'готовя атаку на короля';
    case 'discovery': return 'создавая угрозу вскрытого нападения';
    case 'wins': return `выигрывая ${reason.material}`;
    case 'fianchetto': return 'развивая слона на большую диагональ';
    case 'opensLine': return 'открывая линию для фигуры';
    case 'queenTrade': return 'решая вопрос размена ферзей';
    case 'outruns': return 'продвигая проходную пешку';
    case 'entersSquare': return 'попадая в квадрат пешки';
    case 'escorts': return 'поддерживая проходную пешку королём';
    case 'stopsPasser': case 'blockades': return 'останавливая пешку соперника';
    case 'pawnBreak': return 'готовя пешечный прорыв';
    case 'storm': return 'начиная пешечный штурм';
    case 'majority': return 'продвигая пешечное большинство';
    case 'cutsOff': return 'отрезая короля';
    case 'hitsPinned': return 'усиливая давление на связанную фигуру';
    case 'prevents': return 'не пуская фигуру соперника на важное поле';
    case 'makesRetreat': return 'освобождая поле для отступления';
    case 'doubleThreat': return 'создавая двойную угрозу';
    default: return 'улучшая позицию';
  }
}

const mateNames = {
  backRank: 'Мат по последней горизонтали.', smothered: 'Спёртый мат.', arabian: 'Арабский мат.',
  epaulette: 'Эполетный мат.', corner: 'Мат в углу.', suffocation: 'Мат с перекрытыми полями отхода.',
  boden: 'Мат Бодена.', doubleBishop: 'Мат двумя слонами.', morphy: 'Мат Морфи.', reti: 'Мат Рети.',
  balestra: 'Мат Балестры.', blackburne: 'Мат Блэкберна.', legal: 'Мат Легаля.', pawn: 'Мат пешкой.',
  anastasia: 'Мат Анастасии.', greco: 'Мат Греко.', pillsbury: 'Мат Пильсбери.', hook: 'Мат крюком.',
  vukovic: 'Мат Вуковича.', anderssen: 'Мат Андерсена.', opera: 'Оперный мат.', blindSwine: 'Мат двумя ладьями на седьмой горизонтали.',
  killBox: 'Мат в коробке.', swallowsTail: 'Мат «ласточкин хвост».', dovetail: 'Мат «голубиный хвост».',
  triangle: 'Мат треугольником.', damiano: 'Мат Дамиано.', lolli: 'Мат Лолли.', maxLange: 'Мат Макса Ланге.',
  ladder: 'Линейный мат.', scholar: 'Детский мат.', kissOfDeath: 'Мат ферзём при поддержке короля.',
};

// Each function has the same arguments and return shape as Neo's English pool.
const facts = {
  checkmate: color => [`Мат! У короля ${sideGen(color)} нет защиты.`, 'Мат, партия окончена.'],
  matedIn: (best, moves) => [`${best} вёл к мату за ${moves}.`],
  heldOutLonger: best => [`${best} позволял сопротивляться дольше.`],
  canForceMate: (color, reply) => [`${title(side(color))} могут начать матовую атаку ходом ${reply}.`],
  matesNow: reply => [`Теперь ${reply} ставит мат.`, `Ход ${reply} немедленно ставит мат.`],
  wouldForceMate: (best, line, moves) => [line ? `В найденном варианте был мат: ${line}.` : `${best} вёл к мату${moves ? ` за ${moves}` : ''}.`],
  mateFollows: line => [`Движок показывает мат: ${line}.`],
  mateUnstoppable: line => [`По расчёту движка мат неизбежен: ${line}.`],
  mateInOne: best => [`${best} ставил мат в один ход.`],
  leftUndefended: ({ piece: p, square, reply }) => [`Фигура ${piece(p, 0)} на ${square} остаётся без защиты: ${reply} забирает её.`],
  answersAndWins: (color, lost) => [`${title(side(color))} могут ответить ${lost.reply} и выиграть ${piece(lost.piece)} на ${lost.square}.`],
  allowsFork: (reply, first, second) => [`Ответ ${reply} создаёт вилку на ${pair(first, second)}.`],
  goesBack: (p, square, reply) => [`После ${reply} ${piece(p, 0)} возвращается на ${square}: потеря темпа.`],
  canPlay: ({ side: color, reply, why: idea, played, next }) => [`${played ? `После ${played}` : 'Теперь'} ${side(color)} могут сыграть ${reply}${more(idea)}${next ? `; затем ${next}` : ''}.`],
  yourAnswer: reply => [`Лучший ответ по версии движка: ${reply}.`],
  punishesAtOnce: color => [`Ошибка ${sideGen(color)} сразу наказана.`],
  offered: p => [`В жертву предлагается ${piece(p, 0)}: брать её опасно.`, `Жертва ${piece(p, 2)} — по расчёту она работает.`],
  offeredFor: (p, taken) => [`В жертву отдаётся ${piece(p, 0)} за ${piece(taken)}; брать в ответ опасно.`],
  keepsAdvantage: () => ['По расчёту это единственный ход, сохраняющий преимущество.'],
  holdsPosition: () => ['По расчёту это единственный ход, удерживающий позицию.'],
  forks: (a, b) => [`Вилка: одновременно атакованы ${pair(a, b, 0)}.`, `Двойной удар: под боем ${pair(a, b, 0)}.`],
  promotes: (p, check) => [`Пешка превращается в ${piece(p)}${check ? ' с шахом' : ''}.`],
  castlesOpposite: ['Разносторонние рокировки: теперь важна скорость атаки на короля.'],
  castles: ['Рокировка: король в безопасности, ладья вступает в игру.', 'Король укрыт, ладья готова к игре.'],
  checkForces: color => [`Шах заставляет ${side(color)} ответить.`],
  counterCheck: color => [`На шах ответили шахом: теперь отвечают ${side(color)}.`],
  takesBack: square => [`Взятие в ответ на ${square}.`],
  winsForFree: (p, square) => [`Ход выигрывает ${piece(p)}${square ? ` на ${square}` : ''}.`],
  retakeCosts: (p, square, defender) => [`Выиграна фигура — ${piece(p, 0)}${square ? ` на ${square}` : ''}; ответное взятие стоит ${piece(defender, 2)}.`],
  winsBack: (p, square, level) => [`Отвоёвана фигура — ${piece(p, 0)}${square ? ` на ${square}` : ''}${level ? ', материальное равновесие восстановлено' : ''}.`],
  winsMaterial: (won, given, square) => [`Выигрывается ${piece(won)}${square ? ` на ${square}` : ''} за ${piece(given)}.`],
  givenBack: (p, square, color) => [`За ${piece(p)}${square ? ` на ${square}` : ''} ${side(color)} возвращают материал.`],
  compensation: (p, square, color, winning) => [`За ${piece(p)}${square ? ` на ${square}` : ''} у ${sideGen(color)} есть компенсация${winning ? ', хотя позиция остаётся выигранной для соперника' : ''}.`],
  trades: (p, ahead) => [`Равный размен: ${piece(p, 0)}${ahead ? '. При материальном перевесе упрощение может быть полезно' : ''}.`],
  missedPunishment: (color, best, idea) => [`Ошибка ${sideGen(color)} осталась без наказания: сильнее было ${best}${more(idea)}.`],
  unfinishedPunishment: (color, best) => [`Упущен шанс наказать предыдущую ошибку ${sideGen(color)}: ${best}.`],
  strongerCapture: (best, p) => [`Сильнее было ${best}, забирая ${piece(p)}.`],
  morePrecise: (best, idea) => [`Точнее было ${best}${more(idea)}.`, `${best} было точнее${more(idea)}.`],
  betterMove: (best, idea) => [`Лучше было ${best}${more(idea)}.`, `Стоило рассмотреть ${best}${more(idea)}.`],
  littleMorePrecise: (best, idea) => [`Чуть точнее было ${best}${more(idea)}.`],
  opponentMissed: (best, idea) => [`Сильнее было ${best}${more(idea)}.`],
  missedFork: (best, a, b) => [`Ход ${best} создавал вилку на ${pair(a, b)}.`],
  motif: (kind, move, ps) => {
    const a = ps[0], b = ps[1];
    if (!a || kind === 'pinnedDefender') return null;
    const first = named(a), second = named(b);
    const texts = {
      fork: `${move} нападает одновременно на ${first} и ${second}.`,
      pin: `Фигура ${named(a, 0)} связана: позади находится ${named(b, 0)}.`,
      skewer: `${move} создаёт сквозной удар: за фигурой ${named(a, 0)} стоит ${named(b, 0)}.`,
      discoveredAttack: `${move} вскрывает нападение на ${first}.`,
      discoveredCheck: `${move} даёт вскрытый шах${b ? ` и выигрывает ${second}` : ''}.`,
      doubleCheck: `${move} даёт двойной шах${b ? ` и выигрывает ${second}` : ''}.`,
      capturingDefender: `${move} убирает защитника ${first}, прикрывавшего фигуру ${named(b, 0)}.`,
      trappedPiece: `Фигура ${named(a, 0)} попала в ловушку.`,
      hangingPiece: `Фигура ${named(a, 0)} осталась без защиты.`,
      xray: `${move}: ${named(a, 0)} действует сквозь ${second}.`,
      attraction: `${move} завлекает ${first} на опасное поле.`,
      interference: `${move} перекрывает связь между ${first} и ${second}.`,
      clearance: `${move} освобождает линию для фигуры ${named(a, 0)}.`,
    };
    if (['fork', 'pin', 'skewer', 'capturingDefender', 'xray', 'interference'].includes(kind) && !b) return null;
    return texts[kind] ? [texts[kind]] : null;
  },
  pressure: (kind, move, ps) => {
    const a = ps[0], b = ps[1];
    if (!a) return null;
    const first = named(a), second = named(b);
    const texts = {
      deflection: `${move} отвлекает ${first} от защиты фигуры ${named(b, 0)}.`,
      chasedDefender: `${move} отгоняет защитника ${first} от фигуры ${named(b, 0)}.`,
      doubleAttack: `${move} нападает на ${first} и ${second} одновременно.`,
      outnumbered: `Фигура ${named(a, 0)} атакована больше раз, чем защищена.`,
      attacked: `${move} атакует ${first}.`,
    };
    if (['deflection', 'chasedDefender', 'doubleAttack'].includes(kind) && !b) return null;
    return texts[kind] ? [texts[kind]] : null;
  },
  nextUp: (next, idea) => [`Идея продолжения — ${next}: ${idea}.`],
  inBetween: (retake, check) => [`Промежуточный ${check ? 'шах' : 'ход'}, а затем ${retake}.`],
  material: ({ won, lost, square }) => {
    if (!won.length || won.length > 5 || lost.length > 5) return null;
    if (won.length === 1 && won[0].role === 'rook' && lost.length === 1 && ['bishop', 'knight'].includes(lost[0].role)) return 'качество';
    return `${won.map(p => piece(p)).join(', ')}${square ? ` на ${square}` : ''}${lost.length ? ` за ${lost.map(p => piece(p)).join(', ')}` : ''}`;
  },
  forcesMate: (color, line) => [`${title(side(color))} могут поставить мат: ${line}.`],
  losesMaterial: (color, gain) => [`В варианте ${side(color)} выигрывают ${gain.material}: ${gain.line}.`],
  wouldHaveWon: (color, gain) => [`${title(side(color))} могли выиграть ${gain.material}: ${gain.line}.`],
  winsAlong: gain => [`В этом варианте можно выиграть ${gain.material}: ${gain.line}.`],
  stopsThreat: (threat, material) => [`Ход предотвращает ${threat}: в варианте можно было выиграть ${material}.`],
  escapes: (p, threat) => [`${title(piece(p, 0))} уходит из-под угрозы ${threat}.`],
  threatens: (threat, material) => [`Возникает угроза ${threat} с выигрышем: ${material}.`],
  stopsMate: (line, cost) => [`Матовая угроза отражена: ${line}${cost ? `, ценой ${piece(cost, 2)}` : ''}.`],
  stopsLongMate: (moves, first, cost) => [`Ход отражает мат за ${moves}, начинавшийся с ${first}${cost ? `, ценой ${piece(cost, 2)}` : ''}.`],
  threatensMate: (threat, moves) => [`Угрожает мат${moves > 1 ? ` за ${moves}` : ' в один ход'}: ${threat}.`],
  takesAndThreatensMate: (p, threat, moves) => [`Взята фигура ${piece(p, 0)}, и угрожает мат${moves > 1 ? ` за ${moves}` : ''}: ${threat}.`],
  losesCastling: (color, line) => [`Король ${sideGen(color)} лишается рокировки: ${line}.`],
  blocksCheck: p => [`${title(piece(p, 0))} закрывает короля от шаха.`],
  loosensKing: ['Пешечное прикрытие короля ослаблено.'],
  knightOnRim: square => [`Конь на краю доски, ${square}, контролирует меньше полей.`],
  isolatedPawn: (color, square) => [`У ${sideGen(color)} изолированная пешка на ${square}.`],
  backwardPawn: square => [`Пешка на ${square} становится отсталой.`],
  behindInDevelopment: (color, n) => [`${title(side(color))} отстают в развитии на ${n} фигур.`],
  fianchettoHoles: (pawn, holes) => [`Ход ${pawn} ослабляет поля ${holes.join(' и ')} возле короля.`],
  fianchettoBishopGone: (color, holes) => [`Размен слона фианкетто ослабляет поля ${holes.join(' и ')} у короля ${sideGen(color)}.`],
  hole: square => [`Поле ${square} ослаблено: пешки больше не смогут его защитить.`],
  passiveRook: square => [`Ладья становится пассивной, защищая пешку ${square}.`],
  earlyQueen: reply => [`Ранний выход ферзя позволяет выиграть темп ходом ${reply}.`],
  queenTooEarly: ['Ферзь вышел слишком рано, пока лёгкие фигуры не развиты.'],
  tradesWhenBehind: ['При материальном отставании размен фигур облегчает защиту сопернику.'],
  kingWalk: castling => [`Король выходит на открытую доску${castling ? ' и теряет право на рокировку' : ''}.`],
  pawnGrab: square => [`Ферзь забирает пешку ${square} в ущерб развитию.`],
  pieceTwice: p => [`${title(piece(p, 0))} ходит второй раз, пока другие фигуры не развиты.`],
  wonPawnEnding: ['Размен ведёт к выигранному пешечному эндшпилю.'],
  lostPawnEnding: lost => [`Переход в пешечный эндшпиль ${lost ? 'проигрывает' : 'упускает победу'}.`],
  stalemate: thrown => [thrown ? 'Пат: выигрыш упущен, партия ничейная.' : 'Пат спасает ничью.'],
  matePattern: pattern => [mateNames[pattern] || 'Матовая сеть.'],
  perpetual: color => [`${title(side(color))} добиваются ничьей вечным шахом.`],
  checksOn: (color, mate) => [`${title(side(color))} продолжают вечный шах${mate ? `: иначе последует ${mate}` : ''}.`],
  noEscape: (color, mate) => [`${title(side(color))} не могут уйти от вечного шаха${mate ? `: иначе последует ${mate}` : ''}.`],
  repetition: mate => [`Троекратное повторение позволяет заявить ничью${mate ? `; ${mate} не состоится` : ''}.`],
  letsPerpetual: (color, reply) => [`${title(side(color))} могут спастись вечным шахом, начиная с ${reply}.`],
  greekGift: square => [`Классическая жертва слона на ${square} — «греческий дар».`],
  letsGreekGift: reply => [`Ход допускает классическую жертву слона: ${reply}.`],
  desperado: p => [`Обречённая фигура ${piece(p, 0)} успевает взять материал перед потерей.`],
  exchangeSacrifice: p => [`Жертва качества: ладья отдаётся за ${piece(p)} ради активной игры.`],
  winsBishopPair: color => [`У ${sideGen(color)} теперь преимущество двух слонов.`],
  givesBishopPair: color => [`Этот размен оставляет ${sideGen(color)} с парой слонов.`],
  badBishopOff: ['Разменян плохой слон, ограниченный собственными пешками.'],
  makesBadBishop: ['Пешки ограничивают собственного слона.'],
  oppositeBishops: ahead => [ahead ? 'Разноцветные слоны могут затруднить реализацию преимущества.' : 'Разноцветные слоны повышают шансы на ничью.'],
  doubledPawns: (color, reply, file) => [`После ${reply} у ${sideGen(color)} сдвоенные пешки по вертикали ${file}.`],
  openFile: half => [`Ладья занимает ${half ? 'полуоткрытую' : 'открытую'} вертикаль.`],
  facesKing: (p, king) => [`${title(piece(p, 0))} выстраивается на одной линии с королём: ${piece(king, 0)}.`],
  develops: p => [`${title(piece(p, 0))} развивается и вступает в игру.`, `Развитие: ${piece(p, 0)} занимает активное поле.`],
  outpost: p => [`${title(piece(p, 0))} занимает форпост.`],
  saves: p => [`${title(piece(p, 0))} уходит из-под удара.`],
  guards: (p, square) => [`Ход защищает ${piece(p)}${square ? ` на ${square}` : ''}.`],
  centralizes: p => [`${title(piece(p, 0))} становится активнее в центре.`],
  outruns: king => [`Проходная пешка уходит из квадрата: ${piece(king, 0)} не успевает её остановить.`],
  entersSquare: king => [`${title(piece(king, 0))} успевает войти в квадрат проходной пешки.`],
  chases: (p, square) => [`Ход нападает на ${piece(p)}${square ? ` на ${square}` : ''}.`],
  developsWithTempo: (p, target, square) => [`${title(piece(p, 0))} развивается с темпом, нападая на ${piece(target)}${square ? ` на ${square}` : ''}.`],
  traps: (p, square) => [`Фигура ${piece(p, 0)}${square ? ` на ${square}` : ''} попадает в ловушку.`],
  attacksPawn: (p, square, outnumbered) => [`Ход нападает на ${piece(p)} на ${square}${outnumbered ? ': атакующих больше, чем защитников' : ''}.`],
  fileBattery: (mover, partner) => [`${title(piece(mover, 0))} и ${piece(partner, 0)} создают батарею по вертикали.`],
  diagonalBattery: (mover, partner, target) => [`${title(piece(mover, 0))} и ${piece(partner, 0)} создают батарею против ${piece(target, 2)}.`],
  pins: (p, behind) => [`Связка: фигура ${piece(p, 0)} прикрывает ${piece(behind)}.`],
  discovery: (slider, screen, target) => [`${title(piece(screen, 0))} может вскрыть нападение ${piece(slider, 2)} на ${piece(target)}.`],
  prevents: (p, square) => [`Ход не пускает ${piece(p)} на поле ${square}.`],
  majority: (queenside, mine, theirs) => [`Начинается продвижение пешечного большинства на ${queenside ? 'ферзевом' : 'королевском'} фланге: ${mine} против ${theirs}.`],
  cutsOff: file => [`Ладья отрезает короля по вертикали ${file}.`],
  zugzwang: ['Цугцванг: любой ход соперника ухудшает позицию.'],
  fianchetto: p => [`${title(piece(p, 0))} выходит на большую диагональ — фианкетто.`],
  pawnBreak: square => [`Пешечный прорыв против пешки на ${square}.`],
  storm: file => [`Пешечный штурм по вертикали ${file} направлен против короля.`],
  blockades: (p, square) => [`${title(piece(p, 0))} блокирует пешку на ${square}.`],
  makesRetreat: (p, square) => [`Для ${piece(p, 2)} освобождается поле отступления ${square}.`],
  escorts: (p, square) => [`Король поддерживает проходную ${piece(p)} на ${square}.`],
  stopsPasser: (p, square) => [`Король останавливает проходную ${piece(p)} на ${square}.`],
  opensLine: (p, line) => [`Для ${piece(p, 2)} открывается ${line === 'diagonal' ? 'диагональ' : line === 'rank' ? 'горизонталь' : 'вертикаль'}.`],
  backs: (p, square) => [`Пешка поддерживает ${piece(p)}${square ? ` на ${square}` : ''}.`],
  hitsPinned: (p, square) => [`Давление на связанную фигуру ${piece(p, 0)} на ${square} усиливается.`],
  queenTrade: declined => [declined ? 'Ферзь избегает размена.' : 'Предложен размен ферзей.'],
  why,
  doublesRooks: ['Ладьи сдваиваются на одной линии.'],
  seventhRank: ['Ладья вторгается на седьмую горизонталь.'],
  rooksOnSeventh: ['Ладьи сдваиваются на седьмой горизонтали.'],
  rookLift: ['Ладья поднимается для участия в атаке.'],
  minorityAttack: ['Начинается атака пешечного меньшинства.'],
  philidor: ['Ладья занимает позицию защиты Филидора.'],
  connectsRooks: ['Ладьи соединяются.'],
  passedPawn: made => [made ? 'Появляется проходная пешка.' : 'Проходная пешка продвигается вперёд.'],
  centralKing: ['Король становится активнее в центре.'],
  behindPasser: ['Ладья встаёт позади проходной пешки.'],
  blocksPasser: ['Ладья блокирует проходную пешку.'],
  fightsCenter: ['Пешка борется за центр.'], supportsCenter: ['Пешка поддерживает центр.'],
  luft: ['Королю создаётся форточка.'], space: ['Ход завоёвывает пространство.'],
  opposition: ['Король занимает оппозицию.'], distantOpposition: ['Король занимает дальнюю оппозицию.'],
  keySquare: ['Король занимает ключевое поле.'], cornerDraw: ['Король добирается до спасительного угла.'],
  bridge: ['Ладья строит мостик в позиции Лусены.'], vancura: ['Ладья строит защиту Ванцуры.'],
  center: ['Пешка занимает центр.'],
  pinnedGuard: (lost, pinned) => [`Фигура ${named(lost, 0)} не защищена по-настоящему: защитник ${named(pinned, 0)} связан.`],
  offeredPinned: (offered, pinned) => [`Фигура ${named(offered, 0)} только кажется беззащитной: атакующая фигура ${named(pinned, 0)} связана.`],
  pinLine: ({ pinned, pinner, behind, squares, take, punish }) => [`${title(piece(pinner, 0))} на ${squares.pinner} связывает ${piece(pinned)} на ${squares.pinned}; позади находится ${piece(behind, 0)} на ${squares.behind}. После ${take} следует ${punish}.`],
};

const remarks = {
  brilliant: ['Смелая жертва, которая работает. Красиво!', 'Необычная идея — и движок её поддерживает.'],
  great: ['Отличная находка: другие ходы были хуже.', 'Важный момент и точный ответ.'],
  book: ['Известный дебютный ход.'],
  best: ['Именно этот ход выбрал движок. Отлично!', 'Точно в цель.', 'Сильное и простое решение.'],
  excellent: ['Очень близко к лучшему ходу.', 'Сильное продолжение, позиция под контролем.'],
  good: ['Хороший ход, хотя было и точнее.', 'Вполне разумное продолжение.'],
  inaccuracy: ['Небольшая неточность: была идея сильнее.', 'Не беда, но позиция предлагала больше.'],
  mistake: ['Ошибка даёт сопернику шанс.', 'Здесь стоило внимательнее проверить ответ.'],
  miss: ['Шанс наказать ошибку соперника упущен.', 'Возможность ускользнула.'],
  blunder: ['Серьёзная ошибка. Давайте проверим угрозы.', 'Ой, этот ход дорого обходится.'],
  mate: ['Мат! Партия окончена.', 'Королю некуда отступать. Мат!'],
  allowsMate: ['Теперь королю грозит мат.'], missedMate: ['Здесь был мат!'], mating: ['Матовая сеть затягивается.'],
  castle: ['Рокировка: король укрыт, ладья вступает в игру.'], promote: ['Превращение! Пешка прошла весь путь.'],
  check: ['Шах! Сопернику нужно ответить.'], capture: ['Удачное взятие.'],
  badCapture: ['Не каждое взятие выгодно.'], winning: ['Выигранная позиция: не спешите и избегайте риска.'],
  losing: ['Теперь защищаться очень трудно.'], defending: ['Позиция сложная, но продолжайте искать контригру.'],
  earlyQueen: ['Ранний выход ферзя может быть рискованным.'], earlyKing: ['Ранний ход королём ослабляет безопасность.'],
  firstMove: ['Классическое начало.'],
};
const trajectory = {
  advantages: ['', 'небольшой перевес', 'заметное преимущество', 'выигранная позиция', 'матовая атака'],
  mateIn: n => `мат за ${n}`,
  stillBalanced: ['Позиция остаётся примерно равной.', 'Равновесие сохраняется.'],
  stillAhead: s => [`У ${sideGen(s.side)} сохраняется ${s.advantage}.`],
  wasBalanced: s => [`Равновесие нарушено: у ${sideGen(s.side)} теперь ${s.advantage}.`],
  nowBalanced: () => ['Позиция снова примерно равная.'],
  grows: (color, from, to) => [`Преимущество ${sideGen(color)} растёт: теперь ${to}.`],
  shrinks: (color, from, to) => [`Преимущество ${sideGen(color)} уменьшается: теперь ${to}.`],
  swings: (before, after) => [`Положение меняется: теперь у ${sideGen(after.side)} ${after.advantage}.`],
  mates: (color, moves) => [`Движок показывает мат для ${sideGen(color)}${moves ? ` за ${moves}` : ''}.`],
  turningPoint: ['Важный момент партии.'],
};

export const RU_LABELS = {
  brilliant: 'Блестящий ход', great: 'Отличный ход', book: 'Теория', best: 'Лучший ход',
  excellent: 'Превосходно', good: 'Хорошо', inaccuracy: 'Неточность', mistake: 'Ошибка',
  miss: 'Упущение', blunder: 'Грубая ошибка',
};
export const RU_THEMES = {
  fork: 'Вилка', pin: 'Связка', skewer: 'Сквозной удар', discovered: 'Вскрытое нападение',
  doubleCheck: 'Двойной шах', defender: 'Устранение защиты', trapped: 'Ловушка', hanging: 'Без защиты',
  xray: 'Рентген', attraction: 'Завлечение', interference: 'Перекрытие', clearance: 'Освобождение',
  mate: 'Мат', sacrifice: 'Жертва',
};

// The sentence over the coach's comment, with {m} standing for the move.
// Adapted from Neo's i18n (en.ts), which has no Russian.
export const RU_CLASS_SENTENCES = {
  brilliant: '{m} — блестящий ход!',
  great: '{m} — отличная находка',
  book: '{m} — ход из теории',
  best: '{m} — лучший ход',
  excellent: '{m} — превосходный ход',
  good: '{m} — хороший ход',
  inaccuracy: '{m} — неточность',
  mistake: '{m} — ошибка',
  miss: '{m} — упущение',
  blunder: '{m} — грубая ошибка',
};
export const RU_MATE_SENTENCE = '{m} — мат';

export const ru = {
  ...en,
  viewer: null,
  facts,
  remarks: () => remarks,
  trajectory,
  classLabels: RU_LABELS,
  classSentences: RU_CLASS_SENTENCES,
  mateSentence: RU_MATE_SENTENCE,
  openingLine: name => [`Дебют: ${name}.`],
};
