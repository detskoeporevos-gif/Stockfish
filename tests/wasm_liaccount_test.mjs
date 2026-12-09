// The games of a player: the nicknames that are accepted, the answers of
// the two sites as the application reads them, and the result that the
// reader sees. The network is replaced by the recorded answers, so the
// test says nothing about the sites themselves.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, 'fixtures');

const lichessBody = await readFile(join(fixtures, 'lichess-games.ndjson'), 'utf8');
const chesscomBody = JSON.parse(await readFile(join(fixtures, 'chesscom-games.json'), 'utf8'));

const requests = [];
globalThis.fetch = async (url, options = {}) => {
  requests.push({ url: String(url), options });
  if (url.includes('lichess.org/api/games/user/')) {
    if (url.includes('/nosuchuser')) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => lichessBody };
  }
  if (url.includes('/api/chesscom/')) {
    if (url.includes('/nosuchuser')) return { ok: false, status: 404, json: async () => ({ error: 'нет' }) };
    return { ok: true, status: 200, json: async () => chesscomBody };
  }
  throw new Error(`Unexpected request: ${url}`);
};

const { isValidNickname, lichessGames, chesscomGames, resultFor, SITES, PAGE_SIZE } =
  await import('../wasm/liaccount.mjs');

// A nickname is checked before it is sent anywhere.
assert.equal(isValidNickname('alice'), true);
assert.equal(isValidNickname('Alice_99'), true);
assert.equal(isValidNickname('a'), false, 'a single letter is too short');
assert.equal(isValidNickname(''), false);
assert.equal(isValidNickname('   '), false);
assert.equal(isValidNickname('a'.repeat(41)), false);
assert.equal(isValidNickname('has space'), false);
assert.equal(isValidNickname('<script>'), false);
assert.equal(isValidNickname('../etc'), false);

// The games of a player on Lichess are read from the site's NDJSON.
const games = await lichessGames('alice');
assert.equal(games.length, 3, 'every game of the answer is read');
assert.equal(games[0].id, 'abcd1234');
assert.equal(games[0].site, 'lichess');
assert.equal(games[0].white, 'Alice');
assert.equal(games[0].black, 'Bob');
assert.equal(games[0].result, 'resigned');
assert.equal(games[0].timeClass, 'Блиц');
assert.equal(games[0].rated, true);
assert.match(games[0].pgn, /\[Event "Rated Blitz game"\]/);
assert.match(games[0].url, /lichess\.org\/abcd1234/);
assert.equal(games[2].rated, false, 'a casual game is marked as such');

// The filters are passed on to the site.
await lichessGames('alice', { max: 10, perfType: 'blitz', color: 'white', rated: true });
const last = requests.at(-1).url;
assert.match(last, /max=10/);
assert.match(last, /perfType=blitz/);
assert.match(last, /color=white/);
assert.match(last, /rated=true/);

// A player who does not exist is said plainly.
await assert.rejects(lichessGames('nosuchuser'), /Такого игрока на Lichess нет/);

// The games of a player on Chess.com come through the local server.
const comGames = await chesscomGames('alice', { server: 'http://127.0.0.1:8080' });
assert.equal(comGames.length, 2);
assert.equal(comGames[0].id, 'aaaa1111');
assert.equal(comGames[0].site, 'chesscom');
assert.equal(comGames[0].white, 'Alice');
assert.equal(comGames[0].black, 'Erin');
assert.match(comGames[0].url, /chess\.com\/game\/live/);

// Without the server Chess.com cannot be asked, and the reason is given.
await assert.rejects(chesscomGames('alice'), /нужен локальный сервер/);
await assert.rejects(chesscomGames('nosuchuser', { server: 'http://127.0.0.1:8080' }),
  /Такого игрока на Chess.com нет/);

// The result is shown from the point of view of the player. Lichess names
// the way the game ended, Chess.com gives the score.
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: '1-0' }, 'Alice'), 'победа');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: '1-0' }, 'Bob'), 'поражение');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: '1/2-1/2' }, 'Alice'), 'ничья');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: 'resigned' }, 'Alice'), 'победа');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: 'resigned' }, 'Bob'), 'поражение');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: 'mate' }, 'Alice'), 'победа');
assert.equal(resultFor({ white: 'Alice', black: 'Bob', result: 'unknown' }, 'Alice'), 'unknown');

assert.equal(SITES.lichess.name, 'Lichess');
assert.equal(SITES.chesscom.name, 'Chess.com');
assert.ok(PAGE_SIZE > 0);

console.log('LiAnalysis account: nicknames, Lichess and Chess.com answers, and the shown result passed');
