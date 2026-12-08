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
    if (command && command.type === 'read-file') queueMicrotask(() => this.emit({ type: 'file-result', requestId: command.requestId, ok: true, text: 'Threads=1\n' }));
    if (command === 'quit') queueMicrotask(() => this.emit({ type: 'closed' }));
  }
  terminate() { this.terminated = true; }
}

const client = new EngineClient(() => new FakeWorker());
await client.initialize({ threads: 1 });
assert.equal(await client.exportSettings(), 'Threads=1\n');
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
console.log('WASM engine client: exact streaming, stop/bestmove barrier, new game and cleanup passed');
