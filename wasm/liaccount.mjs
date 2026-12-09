// The games of a player, fetched from the public APIs of Lichess and
// Chess.com. The application asks the site itself; nothing is stored on a
// server of ours, and the reader's games stay on their device.
//
// Lichess answers with NDJSON, one game per line, and allows cross-origin
// requests. Chess.com requires a User-Agent header, which a browser cannot
// set, so its requests go through the local server that ships with the app
// (tools/serve_wasm.py). The module works without it: the Chess.com button
// then says plainly that the server is needed.

const LICHESS = 'https://lichess.org';
const CHESSCOM = 'https://api.chess.com/pub';
const USER_AGENT = 'LiAnalysis/1.0 (local application)';

/** The name a site knows a player by, and the site itself. */
export const SITES = {
  lichess: { id: 'lichess', name: 'Lichess', label: 'ник на Lichess' },
  chesscom: { id: 'chesscom', name: 'Chess.com', label: 'ник на Chess.com' },
};

/** How many games the list shows at once. */
export const PAGE_SIZE = 25;

/** A nickname must look like a nickname, so that a typo is caught early. */
export function isValidNickname(name) {
  if (typeof name !== 'string') return false;
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 40) return false;
  // Lichess and Chess.com both allow letters, digits and a few marks.
  return /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(clean);
}

/** A game as the list shows it. */
function makeGame({ id, site, pgn, white, black, result, date, timeClass, rated, url }) {
  return { id, site, pgn, white, black, result, date, timeClass, rated, url };
}

/** The date of a game, in the reader's own words. */
function describeDate(value) {
  if (!value) return '';
  const date = typeof value === 'number' ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The time control of a game, in the reader's own words. */
function describeTimeClass(value) {
  const names = { bullet: 'Блиц', blitz: 'Блиц', rapid: 'Рапид', classical: 'Классика',
    daily: 'Заочные', correspondence: 'Заочные' };
  const base = names[value] || value || '';
  return base;
}

/** The result of a game, from the point of view of one of the players. */
export function resultFor(game, nickname) {
  if (!game.result) return '';
  const lower = String(nickname || '').toLowerCase();
  const white = String(game.white || '').toLowerCase();
  const black = String(game.black || '').toLowerCase();
  const result = String(game.result);
  // Lichess names the way the game ended; Chess.com gives the score.
  const won = result === '1-0' ? white
    : result === '0-1' ? black
    : result === 'mate' ? white
    : result === 'resigned' ? white
    : result === 'white' ? white
    : result === 'black' ? black : '';
  if (won && lower && won === lower) return 'победа';
  if (result === '1/2-1/2' || result === 'draw') return 'ничья';
  if (won && lower && won !== lower) return 'поражение';
  return result;
}

/**
 * The games of a player on Lichess. The site answers with one JSON object
 * per line; only the fields the list needs are kept.
 */
export async function lichessGames(nickname, { max = PAGE_SIZE, perfType = null, color = null,
  rated = null, signal = null } = {}) {
  const query = new URLSearchParams({ max: String(max), moves: 'true' });
  if (perfType) query.set('perfType', perfType);
  if (color) query.set('color', color);
  if (rated !== null) query.set('rated', String(rated));
  const answer = await fetch(`${LICHESS}/api/games/user/${encodeURIComponent(nickname)}?${query}`,
    { headers: { Accept: 'application/x-ndjson' }, signal });
  if (!answer.ok) {
    if (answer.status === 404) throw new Error('Такого игрока на Lichess нет.');
    if (answer.status === 429) throw new Error('Lichess просит подождать: слишком много запросов подряд.');
    throw new Error(`Lichess ответил ошибкой ${answer.status}.`);
  }
  const text = await answer.text();
  const games = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let game;
    try { game = JSON.parse(line); } catch { continue; }
    if (!game?.id) continue;
    games.push(makeGame({
      id: game.id, site: 'lichess', pgn: game.pgn || '',
      white: game.white?.name || game.white?.id || '?', black: game.black?.name || game.black?.id || '?',
      result: game.status || '', date: game.createdAt || game.timestamp,
      timeClass: describeTimeClass(game.perf || game.speed),
      rated: game.rated !== false,
      url: `${LICHESS}/${game.id}`,
    }));
  }
  return games;
}

/**
 * The games of a player on Chess.com. The site's API refuses requests
 * without a User-Agent, so they go through the local server, which sets it.
 */
export async function chesscomGames(nickname, { max = PAGE_SIZE, signal = null, server = null } = {}) {
  const base = (server || '').replace(/\/+$/, '');
  if (!base) throw new Error('Для Chess.com нужен локальный сервер: запустите serve_wasm.py.');
  const query = new URLSearchParams({ max: String(max) });
  const answer = await fetch(`${base}/api/chesscom/${encodeURIComponent(nickname)}?${query}`, { signal });
  if (!answer.ok) {
    if (answer.status === 404) throw new Error('Такого игрока на Chess.com нет.');
    throw new Error(`Сервер ответил ошибкой ${answer.status}.`);
  }
  const data = await answer.json();
  if (data.error) throw new Error(data.error);
  return (data.games || []).map(game => makeGame({
    id: game.id || game.uuid || '', site: 'chesscom', pgn: game.pgn || '',
    white: game.white?.username || game.white || '?',
    black: game.black?.username || game.black || '?',
    result: game.result || '', date: game.end_time ?? game.endTime,
    timeClass: describeTimeClass(game.time_class || game.timeClass),
    rated: game.rated !== false, url: game.url || '',
  }));
}

/** The games of a player, from the site the nickname belongs to. */
export function gamesFor(site, nickname, options = {}) {
  if (site === 'chesscom') return chesscomGames(nickname, options);
  return lichessGames(nickname, options);
}

/** Whether the player exists at all. */
export async function checkPlayer(site, nickname, options = {}) {
  const games = await gamesFor(site, nickname, { ...options, max: 1 });
  return { exists: true, count: games.length };
}

export { USER_AGENT, LICHESS, CHESSCOM };
