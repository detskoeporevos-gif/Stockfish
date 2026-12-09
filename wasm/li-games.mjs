// The list of a player's games: the search by nickname, the pinned
// nicknames, and the list of games that may be opened for analysis.
//
// The module keeps the state of the panel and draws it. It knows nothing
// about the board or the engine; it only says which game was chosen.

import { gamesFor, isValidNickname, resultFor, SITES } from './liaccount.mjs';

const STORAGE = 'li-games';

/** The nicknames the reader has pinned, newest first. */
export function loadPinned() {
  try {
    const raw = JSON.parse(localStorage.getItem(`${STORAGE}-pinned`) || '[]');
    return Array.isArray(raw) ? raw.filter(entry => entry && entry.nick) : [];
  } catch (_) { return []; }
}

/** A nickname is pinned, so that it is at hand next time. */
export function pinNickname(nick, site) {
  const clean = String(nick || '').trim();
  if (!isValidNickname(clean)) throw new Error('Такой ник не подходит.');
  const pinned = loadPinned();
  const rest = pinned.filter(entry => !(entry.nick.toLowerCase() === clean.toLowerCase()
    && entry.site === site));
  rest.unshift({ nick: clean, site });
  savePinned(rest.slice(0, 8));
  return rest.slice(0, 8);
}

/** A nickname is unpinned. */
export function unpinNickname(nick, site) {
  const pinned = loadPinned();
  const rest = pinned.filter(entry => !(entry.nick.toLowerCase() === String(nick).toLowerCase()
    && entry.site === site));
  savePinned(rest);
  return rest;
}

function savePinned(pinned) {
  try { localStorage.setItem(`${STORAGE}-pinned`, JSON.stringify(pinned)); } catch (_) { /* no storage */ }
}

/** The nickname that was used last, so that the field is not empty. */
export function lastNickname() {
  try { return localStorage.getItem(`${STORAGE}-nick`) || ''; } catch (_) { return ''; }
}
export function rememberNickname(nick) {
  try { localStorage.setItem(`${STORAGE}-nick`, String(nick || '')); } catch (_) { /* no storage */ }
}

/** The address of the local server that talks to Chess.com. */
export function serverAddress() {
  // The page is served by the local server in the desktop version; in the
  // Android application the same address is used.
  if (typeof location === 'undefined') return '';
  if (location.protocol === 'file:') return '';
  return location.origin;
}

/**
 * A short description of a game, in one line: who played, how it ended and
 * when.
 */
export function describeGame(game, nickname) {
  const parts = [];
  const outcome = resultFor(game, nickname);
  if (outcome) parts.push(outcome);
  if (game.timeClass) parts.push(game.timeClass);
  if (game.rated === false) parts.push('без рейтинга');
  return parts.join(' · ');
}

/**
 * The games of a player, ready to be shown. The search is done by the site
 * itself, so the answer is as fresh as the network allows.
 */
export async function searchGames(site, nickname, { server = null, signal = null, max = 25 } = {}) {
  const clean = String(nickname || '').trim();
  if (!isValidNickname(clean)) throw new Error('Проверьте ник: 2–40 символов, латиница, цифры, «_», «-» и «.».');
  if (!SITES[site]) throw new Error('Выберите сайт: Lichess или Chess.com.');
  return gamesFor(site, clean, { server: server ?? serverAddress(), signal, max });
}
