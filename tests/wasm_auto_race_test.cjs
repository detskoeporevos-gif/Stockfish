// Deterministic browser test of the latest-position queue. A controllable UCI
// Worker deliberately delivers obsolete info/bestmove after rapid navigation.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { startServer } = require('./wasm_test_server.cjs');

(async () => {
  const { base, stop } = await startServer();
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.fakeWorkers = [];
      window.Worker = class FakeEngineWorker {
        constructor() {
          this.commands = []; this.searching = false; this.overlap = false; this.terminated = false; this.threads = 1;
          window.fakeWorkers.push(this);
          setTimeout(() => this.emit({ type: 'ready' }), 0);
        }
        emit(data) {
          if (this.terminated) return;
          if (typeof data === 'string' && data.startsWith('bestmove ')) this.searching = false;
          this.onmessage?.({ data });
        }
        postMessage(command) {
          this.commands.push(command);
          const answer = data => setTimeout(() => this.emit(data), 0);
          if (command === 'uci') answer('uciok');
          else if (command === 'isready') answer('readyok');
          else if (typeof command === 'string' && command.startsWith('setoption name Threads value ')) this.threads = Number(command.split(' ').at(-1));
          else if (command === 'setoption name Save Settings') answer('info string Settings saved to /saved-profile.ini');
          else if (command === 'setoption name Load Settings') answer('info string Settings loaded from /stockfish-classic.ini');
          else if (command && command.type === 'read-file') answer({ type: 'file-result', requestId: command.requestId, ok: true, text: `Threads=${this.threads}\n` });
          else if (typeof command === 'string' && command.startsWith('go ')) {
            if (this.searching) this.overlap = true;
            this.searching = true;
          } else if (command === 'quit') answer({ type: 'closed' });
        }
        terminate() { this.terminated = true; }
      };
    });
    await page.goto(base, { waitUntil: 'networkidle' });
    const waitForGos = async (worker, count) => page.waitForFunction(({ worker, count }) =>
      window.fakeWorkers[worker]?.commands.filter(c => typeof c === 'string' && c.startsWith('go ')).length >= count, { worker, count });
    const emit = async (worker, data) => page.evaluate(({ worker, data }) => window.fakeWorkers[worker].emit(data), { worker, data });
    const scoreIs = async score => page.waitForFunction(score => document.querySelector('#engine-score').textContent === score, score);
    await waitForGos(0, 1);
    await emit(0, 'info depth 6 multipv 1 score cp 31 nodes 100 time 10 pv e2e4 e7e5');
    await scoreIs('+0.31');
    await page.waitForTimeout(100);
    await emit(0, 'info depth 7 multipv 1 score cp 990 lowerbound pv d2d4 d7d5');
    await emit(0, 'info depth 8 multipv 1 score cp 990 pv e2e5'); // syntactically valid, but illegal
    assert.equal(await page.locator('#engine-score').innerText(), '+0.31', 'bound and illegal PVs must be ignored');

    const rapid = await page.evaluate(() => {
      const input = document.querySelector('#move-input'), form = document.querySelector('#move-form');
      return ['e4', 'e5'].map(move => {
        input.value = move; form.requestSubmit();
        return { title: document.querySelector('#position-title').textContent, score: document.querySelector('#engine-score').textContent };
      });
    });
    assert.deepEqual(rapid.map(x => x.score), ['—', '—']);
    assert.match(rapid[1].title, /1\.\.\. e5/);
    assert.equal(await page.evaluate(() => window.fakeWorkers[0].commands.filter(x => x === 'stop').length), 1);
    assert.equal(await page.evaluate(() => window.fakeWorkers[0].commands.filter(x => typeof x === 'string' && x.startsWith('go ')).length), 1,
      'the new go must wait for the old bestmove');
    await emit(0, 'info depth 99 score cp 999 pv e2e4');
    assert.equal(await page.locator('#engine-score').innerText(), '—', 'late info belongs to the cancelled root');
    await emit(0, 'bestmove e2e4');
    await waitForGos(0, 2);
    const positions = await page.evaluate(() => window.fakeWorkers[0].commands.filter(x => typeof x === 'string' && x.startsWith('position ')));
    assert.match(positions.at(-1), / moves e2e4 e7e5$/, 'only the most recent position and its history are sent');
    await emit(0, 'info depth 6 score cp 42 pv g1f3 b8c6');
    await scoreIs('+0.42');

    await page.click('#first');
    assert.equal(await page.locator('#engine-score').innerText(), '—');
    await emit(0, 'info depth 99 score cp 999 pv g1f3');
    assert.equal(await page.locator('#engine-score').innerText(), '—');
    await emit(0, 'bestmove g1f3');
    await waitForGos(0, 3);
    await emit(0, 'info depth 7 score cp 25 pv d2d4 d7d5');
    await emit(0, 'bestmove d2d4');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.25');

    // Switching off cancels a search, waits for bestmove, and releases the worker.
    await page.click('#next');
    await waitForGos(0, 4);
    await page.uncheck('#auto-analysis');
    await emit(0, 'info depth 9 score cp 777 pv e7e5');
    await emit(0, 'bestmove e7e5');
    await page.waitForFunction(() => window.fakeWorkers[0].terminated);
    assert.equal(await page.locator('#engine-score').innerText(), '—');
    assert.equal(await page.evaluate(() => window.fakeWorkers[0].overlap), false);

    // Changing threads while searching drains the old worker first and then
    // initializes a fresh one using the new profile/options.
    await page.check('#auto-analysis');
    await waitForGos(1, 1);
    await emit(1, 'info depth 6 score cp 30 pv e7e5');
    await scoreIs('−0.30'); // UCI is side-to-move; UI is always white POV.
    await page.evaluate(() => { document.querySelector('#settings-details').open = true; });
    await page.selectOption('#threads', '2');
    assert.equal(await page.evaluate(() => window.fakeWorkers.length), 2, 'must wait for old bestmove before starting another worker');
    await emit(1, 'bestmove e7e5');
    await waitForGos(2, 1);
    assert.ok(await page.evaluate(() => window.fakeWorkers[2].commands.includes('setoption name Threads value 2')));
    await emit(2, 'info depth 6 score cp -24 pv e7e5 g1f3');
    await emit(2, 'bestmove e7e5');
    // The coach also searches the uncached position before e4. Its output is
    // not streamed as the current position and must finish before the verdict.
    await waitForGos(2, 2);
    await scoreIs('+0.24');
    await emit(2, 'info depth 6 score cp 20 pv e2e4 e7e5');
    await scoreIs('+0.24');
    await emit(2, 'bestmove e2e4');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.24');
    assert.match(await page.locator('#coach-title').innerText(), /e4/);

    // A fatal worker error is surfaced and does not spin-retry; a deliberate
    // switch off/on creates a clean worker and recovers on the selected node.
    await page.click('#next');
    await waitForGos(2, 3);
    await emit(2, { type: 'error', text: 'Тестовая ошибка движка' });
    await page.waitForFunction(() => document.querySelector('#status').classList.contains('error'));
    assert.match(await page.locator('#status').innerText(), /Тестовая ошибка движка/);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.fakeWorkers.length), 3);
    await page.uncheck('#auto-analysis');
    await page.check('#auto-analysis');
    await waitForGos(3, 1);
    await emit(3, 'info depth 5 score cp 18 pv g1f3 b8c6');
    await emit(3, 'bestmove g1f3');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.18');

    // A broken worker that never answers stop must not block newer positions.
    await page.click('#previous');
    await waitForGos(3, 2);
    await page.click('#first');
    await page.waitForFunction(() => window.fakeWorkers[3].terminated && window.fakeWorkers[4]?.commands.some(
      c => typeof c === 'string' && c.startsWith('go ')), null, { timeout: 10000 });
    await emit(4, 'info depth 5 score cp 22 pv d2d4 d7d5');
    await emit(4, 'bestmove d2d4');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.22');

    // Leave while the coach's second, parent-position search is still active.
    // Late output from it must not populate that parent or affect a later
    // verdict, even though the visible child position was already cached.
    await page.selectOption('#time', '1500');
    await waitForGos(4, 2);
    await page.click('#next');
    await emit(4, 'info depth 8 score cp 55 pv d2d4 d7d5');
    await emit(4, 'bestmove d2d4');
    await waitForGos(4, 3);
    await emit(4, 'info depth 8 score cp -20 pv e7e5 g1f3');
    await emit(4, 'bestmove e7e5');
    await waitForGos(4, 4); // the uncached parent of e4
    await page.click('#next');
    await emit(4, 'info depth 40 score cp 900 pv d2d4 d7d5');
    await emit(4, 'bestmove d2d4');
    await waitForGos(4, 5);
    await emit(4, 'info depth 8 score cp 10 pv g1f3 b8c6');
    await emit(4, 'bestmove g1f3');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.10');
    await page.click('#first');
    assert.equal(await page.locator('#engine-score').innerText(), '—', 'stale parent score must not enter the cache');
    await waitForGos(4, 6);
    await emit(4, 'info depth 9 score cp 30 pv d2d4 d7d5');
    await emit(4, 'bestmove d2d4');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово'));
    await scoreIs('+0.30');
    assert.equal(await page.evaluate(() => window.fakeWorkers.some(worker => worker.overlap)), false);
    assert.deepEqual(errors, []);
    console.log('WASM automatic analysis: delayed stale output, coalescing, stop barrier/timeouts, profiles, errors and recovery passed');
  } finally { await browser.close(); await stop(); }
})().catch(error => { console.error(error); process.exit(1); });
