// Deterministic UCI client tests: exact info streaming, stop/bestmove barrier,
// cancellation and worker cleanup without a browser or WebAssembly build.
import assert from 'node:assert/strict';
import { EngineClient, Cancelled } from '../wasm/engine-client.mjs';

class FakeWorker {
  constructor() { this.commands = []; this.terminated = false; queueMicrotask(() => this.emit({ type: 'ready' })); }
  emit(data) { this.onmessage?.({ data }); }
  postMessage(command) {
    this.commands.push(command);
    if (command === 'uci') queueMicrotask(() => this.emit('uciok'));
    if (command === 'isready') queueMicrotask(() => this.emit('readyok'));
    if (command === 'setoption name Save Settings') queueMicrotask(() => this.emit('info string Settings saved to /saved-profile.ini'));
    if (command === 'setoption name Load Settings') queueMicrotask(() => this.emit('info string Settings loaded from /saved-profile.ini'));
    if (command && command.type === 'read-file') queueMicrotask(() => this.emit({ type: 'file-result', requestId: command.requestId, ok: true, text: 'Threads=1\n' }));
    if (command === 'quit') queueMicrotask(() => this.emit({ type: 'closed' }));
  }
  terminate() { this.terminated = true; }
}

const client = new EngineClient(() => new FakeWorker());
await client.initialize({ threads: 1 });
assert.equal(await client.exportSettings(), 'Threads=1\n');
// The ordinary Stockfish 11 is the default, and it is loaded from the file
// that ships inside the engine.
assert.ok(client.worker.commands.includes('setoption name Settings File value /stockfish-classic.ini'),
  'the classic profile is the default one');
const seen = [];
const result = client.search('position startpos', 500, null, info => seen.push(info));
assert.throws(() => client.search('position startpos', 500), /Уже выполняется/);
client.worker.emit('info depth 2 multipv 1 score cp 7 lowerbound pv e2e4 e7e5');
client.worker.emit('info depth 2 multipv 2 score cp 9 pv d2d4 d7d5');
client.worker.emit('info depth 4 multipv 1 score cp 12 nodes 100 time 20 pv e2e4 e7e5');
client.worker.emit('info depth 2 multipv 1 score cp 5 pv e2e4');
assert.equal(seen.length, 2, 'bounds and non-primary PV must not be streamed');
assert.equal(seen[0].bestmove, 'e2e4');
client.stop(); client.stop();
assert.equal(client.worker.commands.filter(command => command === 'stop').length, 1);
assert.throws(() => client.search('position startpos', 500), /Уже выполняется/, 'readyok/stop do not end a search');
client.worker.emit('readyok');
assert.throws(() => client.search('position startpos', 500), /Уже выполняется/);
client.worker.emit('bestmove e2e4');
const final = await result;
assert.equal(final.depth, 4, 'a shallower report must not replace the final exact result');
assert.deepEqual(final.score, { kind: 'cp', value: 12 });

const streamed = [];
const multi = client.search('position startpos', 500, null, info => streamed.push(info), 2);
client.worker.emit('info depth 7 multipv 2 score cp 15 pv d2d4 d7d5');
client.worker.emit('info depth 8 multipv 2 score cp 20 lowerbound pv d2d4 d7d5');
client.worker.emit('info depth 8 multipv 1 score cp 30 pv e2e4 e7e5');
client.worker.emit('info depth 8 multipv 2 score cp 16 pv d2d4 d7d5');
client.worker.emit('info depth 9 multipv 1 score cp 40 pv g1f3 g8f6');
client.worker.emit('bestmove e2e4');
const multiResult = await multi;
assert.equal(streamed.length, 2, 'only primary exact lines are streamed');
assert.equal(multiResult.depth, 8, 'bestmove chooses its own last primary line');
assert.deepEqual(multiResult.second.score, { kind: 'cp', value: 16 });
assert.equal(multiResult.second.depth, 8);
assert.equal(multiResult.second.pv[0], 'd2d4');
assert.equal(client.worker.commands.filter(command => command === 'setoption name MultiPV value 2').length, 1);

const noSameDepth = client.search('position startpos', 500, null, null, 2);
client.worker.emit('info depth 8 multipv 1 score cp 20 pv e2e4');
client.worker.emit('info depth 7 multipv 2 score cp 15 pv d2d4');
client.worker.emit('bestmove e2e4');
assert.equal((await noSameDepth).second, undefined);
const duplicate = client.search('position startpos', 500, null, null, 2);
client.worker.emit('info depth 8 multipv 1 score cp 20 pv e2e4');
client.worker.emit('info depth 8 multipv 2 score cp 15 pv e2e4');
client.worker.emit('bestmove e2e4');
assert.equal((await duplicate).second, undefined);
assert.throws(() => client.search('position startpos', 500, 'e2e4', null, 2), /число вариантов/);
const forced = client.search('position startpos', 500, 'e2e4');
client.worker.emit('info depth 6 score cp 20 pv e2e4');
client.worker.emit('bestmove e2e4'); await forced;
assert.equal(client.worker.commands.at(-1), 'go movetime 500 searchmoves e2e4');
assert.ok(client.worker.commands.lastIndexOf('setoption name MultiPV value 1') < client.worker.commands.lastIndexOf('position startpos'));
await client.newGame();
const commands = client.worker.commands;
assert.ok(commands.lastIndexOf('ucinewgame') < commands.lastIndexOf('isready'));
const noInfo = client.search('position startpos', 500);
client.stop(); client.worker.emit('bestmove (none)');
await assert.rejects(noInfo, /не вернул точную оценку/);
const cancelled = client.search('position startpos', 500);
client.close();
await assert.rejects(cancelled, Cancelled);
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(client.worker.terminated, true);
console.log('WASM engine client: exact MultiPV, streaming, stop/bestmove barrier, new game and cleanup passed');
