// Integration checks for the generated module, with optional native parity:
//   node tests/wasm_uci_test.cjs [build/wasm] [path/to/native-stockfish]
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const outputDir = path.resolve(process.argv[2] || 'build/wasm');
const nativePath = process.argv[3] && path.resolve(process.argv[3]);

class Lines {
  constructor() { this.lines = []; this.waiters = []; }
  add(line) {
    this.lines.push(String(line));
    for (const waiter of [...this.waiters]) if (waiter.test(String(line))) {
      clearTimeout(waiter.timer); this.waiters.splice(this.waiters.indexOf(waiter), 1); waiter.resolve(String(line));
    }
  }
  wait(test, ms = 15000) {
    return new Promise((resolve, reject) => {
      const waiter = { test, resolve, reject };
      waiter.timer = setTimeout(() => { this.waiters.splice(this.waiters.indexOf(waiter), 1); reject(new Error('Timed out waiting for UCI output')); }, ms);
      this.waiters.push(waiter);
    });
  }
}

(async () => {
  const { Chess } = await import('../wasm/vendor/chess.mjs');
  const { parseUciInfo } = await import('../wasm/analysis.mjs');
  const lines = new Lines(), errors = [];
  const factory = require(path.join(outputDir, 'stockfish-core.js'));
  const wasm = await factory({ print: line => lines.add(line), printErr: line => errors.push(String(line)) });
  assert.equal(wasm.ccall('sf_initialize', 'number', [], []), 0);
  const send = cmd => wasm.ccall('sf_command', null, ['string'], [cmd]);
  async function cmdWait(cmd, predicate, ms) { const waiting = lines.wait(predicate, ms); send(cmd); return waiting; }
  await cmdWait('uci', l => l === 'uciok');
  const options = lines.lines.filter(l => l.startsWith('option name '));
  assert.equal(options.length, 73);
  assert(options.includes('option name Threads type spin default 1 min 1 max 4'));
  assert(options.includes('option name Hash type spin default 16 min 1 max 128'));
  assert(options.some(l => l.startsWith('option name Sacrifice Search type check')));
  await cmdWait('isready', l => l === 'readyok');
  await cmdWait('setoption name Threads value 5', l => l.includes('Invalid value for option Threads'));
  await cmdWait('setoption name Hash value 129', l => l.includes('Invalid value for option Hash'));

  const neutral = ['setoption name MultiPV value 1', 'setoption name Contempt value 0',
    'setoption name Analysis Contempt value Off', 'setoption name UCI_AnalyseMode value true'];
  neutral.forEach(send);

  async function search(target, position, go, startFen, prefixMoves = []) {
    const start = target.lines.lines.length;
    target.send(position);
    const waiting = target.lines.wait(l => l.startsWith('bestmove '), 30000);
    target.send(go);
    const bestline = await waiting;
    const bestmove = bestline.split(/\s+/)[1];
    const candidates = target.lines.lines.slice(start).map(parseUciInfo).filter(info => info && info.pv[0] === bestmove);
    assert(candidates.length, `no exact PV for ${bestline}`);
    const info = candidates.at(-1);
    const chess = new Chess(startFen);
    for (const move of [...prefixMoves, ...info.pv]) {
      assert.match(move, /^[a-h][1-8][a-h][1-8][qrbn]?$/);
      assert(chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }));
    }
    return { bestmove, score: info.score, depth: info.depth };
  }
  const wasmTarget = { lines, send };

  if (nativePath) {
    const native = spawn(nativePath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    const nativeLines = new Lines(), nativeErrors = [];
    readline.createInterface({ input: native.stdout }).on('line', l => nativeLines.add(l));
    readline.createInterface({ input: native.stderr }).on('line', l => nativeErrors.push(l));
    const nativeSend = cmd => native.stdin.write(`${cmd}\n`);
    const nativeTarget = { lines: nativeLines, send: nativeSend };
    const uciok = nativeLines.wait(l => l === 'uciok'); nativeSend('uci'); await uciok;
    neutral.forEach(nativeSend);
    const ready = nativeLines.wait(l => l === 'readyok'); nativeSend('isready'); await ready;
    const startFen = new Chess().fen();
    const cases = [
      { position: 'position startpos', fen: startFen, moves: [] },
      { position: 'position startpos moves e2e4', fen: startFen, moves: ['e2e4'] },
      { position: 'position startpos moves e2e4 e7e5 d1h5 b8c6 f1c4', fen: startFen, moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4'] },
      { position: 'position fen 8/8/3k4/8/8/4K3/4P3/8 w - - 0 45', fen: '8/8/3k4/8/8/4K3/4P3/8 w - - 0 45', moves: [] },
    ];
    for (const test of cases) {
      send('ucinewgame'); nativeSend('ucinewgame');
      const actual = await search(wasmTarget, test.position, 'go depth 5', test.fen, test.moves);
      const expected = await search(nativeTarget, test.position, 'go depth 5', test.fen, test.moves);
      assert.deepEqual(actual, expected, `WASM/native mismatch for ${test.position}`);
    }
    nativeSend('quit');
    await new Promise(resolve => native.once('exit', resolve));
    assert.deepEqual(nativeErrors, []);
    console.log('WASM/native fixed-depth parity: 4 positions passed');
  }

  send('setoption name Settings File value /stockfish-classic.ini');
  await cmdWait('setoption name Load Settings', l => l.startsWith('info string Settings loaded from '));
  send('setoption name Threads value 4');
  send('setoption name Hash value 128');
  send('setoption name Settings File value /wasm-saved.ini');
  await cmdWait('setoption name Save Settings', l => l.startsWith('info string Settings saved to '));
  const saved = wasm.FS.readFile('/wasm-saved.ini', { encoding: 'utf8' });
  assert.match(saved, /Sacrifice Search=false/);
  assert.match(saved, /SuperDepth=false/);
  assert.match(saved, /Threads=4/);
  assert.match(saved, /Hash=128/);
  await cmdWait('setoption name Load Settings', l => l.startsWith('info string Settings loaded from '));
  neutral.forEach(send);
  const start = new Chess().fen();
  const four = await search(wasmTarget, 'position startpos', 'go depth 5', start);
  assert.equal(four.depth, 5);
  send('setoption name Hash value 16');
  for (const n of [1, 4, 2, 1]) {
    send(`setoption name Threads value ${n}`);
    const forced = await search(wasmTarget, 'position startpos', 'go depth 4 searchmoves e2e4', start);
    assert.equal(forced.bestmove, 'e2e4');
  }
  send('position startpos');
  await cmdWait('go perft 3', l => l.startsWith('Nodes searched: 8902'));
  send('position startpos');
  const firstInfo = lines.wait(l => l.startsWith('info depth '));
  const stopped = lines.wait(l => l.startsWith('bestmove '));
  send('go infinite');
  await firstInfo;
  await cmdWait('isready', l => l === 'readyok');
  send('stop');
  assert.match(await stopped, /^bestmove [a-h][1-8][a-h][1-8]/);
  assert.deepEqual(errors, []);
  wasm.ccall('sf_shutdown', null, [], []);
  assert.equal(wasm.ccall('sf_initialize', 'number', [], []), -1, 'create a fresh module after shutdown');

  const cli = spawn(process.execPath, [path.join(outputDir, 'node-uci.cjs')], { stdio: ['pipe', 'pipe', 'pipe'] });
  const cliLines = new Lines(), cliErrors = [];
  readline.createInterface({ input: cli.stdout }).on('line', line => cliLines.add(line));
  readline.createInterface({ input: cli.stderr }).on('line', line => cliErrors.push(line));
  let waiting = cliLines.wait(l => l === 'uciok'); cli.stdin.write('uci\n'); await waiting;
  waiting = cliLines.wait(l => l.startsWith('bestmove '));
  cli.stdin.write('setoption name MultiPV value 1\nposition startpos\ngo depth 4\n');
  assert.match(await waiting, /^bestmove [a-h][1-8][a-h][1-8]/);
  cli.stdin.write('quit\n');
  assert.equal(await new Promise(resolve => cli.once('exit', resolve)), 0);
  assert.deepEqual(cliErrors, []);
  console.log('WASM UCI: 73 options, profile, save/load, memory, 1/2/4 threads, perft, stop, legal PV and Node CLI passed');
  process.exit(0);
})().catch(error => { console.error(error); process.exit(1); });
