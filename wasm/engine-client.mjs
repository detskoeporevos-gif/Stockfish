import { parseUciInfo, positionCommand, formatVariation, compareSearches, toWhite, positionFacts, continuationFact } from './analysis.mjs';

export class Cancelled extends Error {
  constructor() { super('Анализ остановлен.'); this.name = 'Cancelled'; }
}

// Exactly one active UCI search. isready is used for configuration barriers;
// search completion is signalled only by bestmove, never by readyok.
export class EngineClient {
  constructor(workerFactory = () => new Worker('engine-worker.js')) {
    this.worker = workerFactory();
    this.waiters = [];
    this.files = new Map();
    this.nextFileId = 1;
    this.searching = null;
    this.multiPV = 1;
    this.closed = false;
    this.startup = new Promise((resolve, reject) => {
      this.startResolve = resolve;
      this.startReject = reject;
      this.startTimer = setTimeout(() => this.fail(new Error('Движок не запустился за 30 секунд.')), 30000);
    });
    this.worker.onmessage = event => this.onMessage(event.data);
    this.worker.onerror = event => this.fail(new Error(event.message || 'Ошибка потока движка.'));
    this.worker.onmessageerror = () => this.fail(new Error('Ошибка обмена данными с движком.'));
  }

  onMessage(data) {
    if (data && typeof data === 'object') {
      if (data.type === 'ready') { clearTimeout(this.startTimer); this.startResolve(); }
      else if (data.type === 'error') this.fail(new Error(data.text));
      else if (data.type === 'closed') { clearTimeout(this.closeTimer); this.worker.terminate(); }
      else if (data.type === 'diagnostic') console.warn('Stockfish WASM:', data.text);
      else if (data.type === 'file-result') {
        const request = this.files.get(data.requestId);
        if (request) {
          clearTimeout(request.timer); this.files.delete(data.requestId);
          if (data.ok) request.resolve(data);
          else request.reject(new Error(data.error || 'Ошибка виртуального файла.'));
        }
      }
      return;
    }
    if (typeof data !== 'string') return;
    for (const waiter of [...this.waiters]) {
      if (waiter.predicate(data)) {
        clearTimeout(waiter.timer);
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        waiter.resolve(data);
      }
    }
    const active = this.searching;
    if (!active) return;
    const parsed = parseUciInfo(data, active.multiPV > 1);
    if (parsed) {
      const { multipv = 1, ...info } = parsed;
      if (multipv === 2) {
        // Only a second line from the same completed depth is comparable. Do
        // not stream it as the best line, and never infer one when it is absent.
        active.secondByDepth.set(info.depth, info);
      } else if (multipv === 1) {
        const previous = active.infos.get(info.pv[0]);
        if (!previous || info.depth >= previous.depth) active.infos.set(info.pv[0], info);
        // The caller still validates the complete PV against the actual game.
        if (active.onInfo) {
          try { active.onInfo({ ...info, bestmove: info.pv[0] }); }
          catch (error) { console.error('Ошибка отображения анализа:', error); }
        }
      }
    }
    if (data.startsWith('bestmove ')) {
      const bestmove = data.split(/\s+/)[1];
      const finalInfo = active.infos.get(bestmove);
      clearTimeout(active.timer);
      clearTimeout(active.stopTimer);
      this.searching = null;
      if (!finalInfo) active.reject(new Error('Движок не вернул точную оценку с проверяемым продолжением для лучшего хода. Увеличьте время.'));
      else {
        const second = active.secondByDepth.get(finalInfo.depth);
        active.resolve({ ...finalInfo, bestmove,
          ...(second && second.pv[0] !== bestmove ? { second } : {}) });
      }
    }
  }

  fail(error) {
    if (this.closed) return;
    clearTimeout(this.startTimer);
    this.startReject(error);
    for (const waiter of this.waiters.splice(0)) { clearTimeout(waiter.timer); waiter.reject(error); }
    for (const request of this.files.values()) { clearTimeout(request.timer); request.reject(error); }
    this.files.clear();
    if (this.searching) {
      clearTimeout(this.searching.timer);
      clearTimeout(this.searching.stopTimer);
      this.searching.reject(error);
      this.searching = null;
    }
    this.closed = true;
    this.worker.terminate();
  }

  send(command) {
    if (this.closed) throw new Error('Поток движка уже закрыт.');
    this.worker.postMessage(command);
  }

  waitFor(predicate, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve, reject };
      waiter.timer = setTimeout(() => this.fail(new Error('Нет ответа от движка.')), timeout);
      this.waiters.push(waiter);
    });
  }

  fileRequest(type, path, text) {
    if (this.closed) throw new Error('Поток движка уже закрыт.');
    const requestId = this.nextFileId++;
    return new Promise((resolve, reject) => {
      const request = { resolve, reject };
      request.timer = setTimeout(() => this.fail(new Error('Нет ответа на запрос файла.')), 30000);
      this.files.set(requestId, request);
      this.worker.postMessage({ type, requestId, path, text });
    });
  }

  async initialize({ profile = 'default', threads = 1, hash = 16, iniText = null } = {}) {
    if (!['default', 'hyper', 'classic', 'custom'].includes(profile) || !Number.isInteger(threads) || threads < 1 || threads > 4
        || !Number.isInteger(hash) || hash < 1 || hash > 128 || (profile === 'custom' && typeof iniText !== 'string'))
      throw new Error('Недопустимые параметры движка или не выбран файл профиля.');
    await this.startup;
    let response = this.waitFor(line => line === 'uciok');
    this.send('uci');
    await response;
    if (profile !== 'default') {
      // 'hyper' is the fork's own partial profile and 'classic' the ordinary
      // Stockfish 11 settings; both ship inside the engine's virtual disk.
      const path = profile === 'hyper' ? '/stockfish-setting.ini'
        : profile === 'classic' ? '/stockfish-classic.ini' : '/custom-profile.ini';
      if (profile === 'custom') await this.fileRequest('write-file', path, iniText);
      this.send(`setoption name Settings File value ${path}`);
      response = this.waitFor(line => line.startsWith('info string Settings loaded from ') || line.startsWith('info string Settings load failed:'));
      this.send('setoption name Load Settings');
      const result = await response;
      if (result.startsWith('info string Settings load failed:'))
        throw new Error(`Не удалось загрузить профиль: ${result.slice('info string Settings load failed:'.length).trim()}`);
    }
    // Compare alternatives from the same root. Turn off draw contempt, while
    // preserving all other selected profile values (including style biases).
    for (const command of [
      `setoption name Threads value ${threads}`,
      `setoption name Hash value ${hash}`,
      'setoption name MultiPV value 1',
      'setoption name Contempt value 0',
      'setoption name Analysis Contempt value Off',
      'setoption name UCI_AnalyseMode value true',
      'setoption name UCI_Chess960 value false',
      'setoption name Skill Level value 20',
      'setoption name UCI_LimitStrength value false',
      'ucinewgame',
    ]) this.send(command);
    response = this.waitFor(line => line === 'readyok');
    this.send('isready');
    await response;
  }

  async exportSettings() {
    this.send('setoption name Settings File value /saved-profile.ini');
    const response = this.waitFor(line => line.startsWith('info string Settings saved to ') || line.startsWith('info string Settings save failed:'));
    this.send('setoption name Save Settings');
    const result = await response;
    if (result.startsWith('info string Settings save failed:')) throw new Error(result);
    return (await this.fileRequest('read-file', '/saved-profile.ini')).text;
  }

  async newGame() {
    if (this.searching) throw new Error('Нельзя начать новую партию во время поиска.');
    const response = this.waitFor(line => line === 'readyok');
    this.send('ucinewgame');
    this.send('isready');
    await response;
  }

  search(position, milliseconds, forcedMove = null, onInfo = null, multiPV = 1) {
    if (this.searching) throw new Error('Уже выполняется поиск.');
    if (!Number.isInteger(milliseconds) || milliseconds < 50 || milliseconds > 10000)
      throw new Error('Время поиска должно быть от 50 до 10000 мс.');
    if (forcedMove && !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(forcedMove)) throw new Error('Недопустимый ход для проверки.');
    if (![1, 2].includes(multiPV) || (forcedMove && multiPV !== 1)) throw new Error('Недопустимое число вариантов.');
    if (this.multiPV !== multiPV) {
      this.send(`setoption name MultiPV value ${multiPV}`);
      this.multiPV = multiPV;
    }
    this.send(position);
    return new Promise((resolve, reject) => {
      const active = { resolve, reject, infos: new Map(), secondByDepth: new Map(), onInfo, multiPV };
      active.timer = setTimeout(() => this.fail(new Error('Поиск не завершился. Поток остановлен.')), Math.max(30000, milliseconds * 6 + 10000));
      this.searching = active;
      // searchmoves must be last: SF11 reads the rest of the command as moves.
      this.send(`go movetime ${milliseconds}${forcedMove ? ` searchmoves ${forcedMove}` : ''}`);
    });
  }

  stop() {
    const active = this.searching;
    if (this.closed || !active || active.stopTimer) return;
    // Do not let a non-responsive worker block all newer positions forever.
    // Normal UCI completion is still bestmove, not readyok.
    active.stopTimer = setTimeout(() => {
      if (this.searching === active) this.fail(new Error('Движок не ответил на остановку поиска.'));
    }, 5000);
    this.send('stop');
  }

  close() {
    if (this.closed) return;
    const error = new Cancelled();
    clearTimeout(this.startTimer);
    this.startReject(error);
    for (const waiter of this.waiters.splice(0)) { clearTimeout(waiter.timer); waiter.reject(error); }
    for (const request of this.files.values()) { clearTimeout(request.timer); request.reject(error); }
    this.files.clear();
    if (this.searching) { clearTimeout(this.searching.timer); clearTimeout(this.searching.stopTimer); this.searching.reject(error); this.searching = null; }
    this.worker.postMessage('quit');
    this.closed = true;
    // A stuck or already-disposed worker must not leak resources.
    this.closeTimer = setTimeout(() => this.worker.terminate(), 2000);
  }
}

export async function analyzeMove(engine, game, index, milliseconds, isCancelled = () => false) {
  if (isCancelled()) throw new Cancelled();
  const move = game.moves[index], position = positionCommand(game, index);
  // Neo's "great" verdict needs a comparable second-best line. When the
  // engine cannot provide one at the final depth it remains unknown.
  const best = await engine.search(position, milliseconds, null, null, 2);
  if (isCancelled()) throw new Cancelled();
  const bestLine = formatVariation(game, index, best.pv);
  if (!bestLine) throw new Error(`Нелегальный вариант движка перед ходом ${move.number}. ${move.san}.`);
  const played = best.bestmove === move.lan ? best : await engine.search(position, milliseconds, move.lan);
  if (isCancelled()) throw new Cancelled();
  if (played.bestmove !== move.lan) throw new Error('Движок вернул не тот ход, который его просили проверить.');
  const playedLine = formatVariation(game, index, played.pv);
  if (!playedLine) throw new Error(`Нелегальное продолжение после хода ${move.san}.`);
  const facts = positionFacts(game, index);
  const reply = continuationFact(game, index, played.pv);
  if (reply) facts.unshift(reply);
  return {
    best, played, bestLine, playedLine,
    bestWhite: toWhite(best.score, move.color), playedWhite: toWhite(played.score, move.color),
    comparison: compareSearches(best, played, move.lan), facts,
  };
}
