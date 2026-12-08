// Optional end-to-end test. Serve build/wasm with tools/serve_wasm.py first.
// Set PLAYWRIGHT_CORE to a playwright-core module path and CHROMIUM_PATH to a
// compatible headless Chromium. No browser/test dependency is shipped to users.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const base = process.env.BASE_URL || 'http://127.0.0.1:8080/';
const origin = new URL(base).origin;

async function coords(page, square) {
  const board = page.locator('cg-board');
  await board.scrollIntoViewIfNeeded();
  // Chessground invalidates its cached bounds on the browser scroll event.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const box = await board.boundingBox();
  const flipped = await page.locator('#board').evaluate(el => el.classList.contains('orientation-black'));
  const file = square.charCodeAt(0) - 97, rank = Number(square[1]) - 1;
  const col = flipped ? 7 - file : file, row = flipped ? rank : 7 - rank;
  return { x: box.x + (col + .5) * box.width / 8, y: box.y + (row + .5) * box.height / 8 };
}
async function clickSquare(page, square) {
  const at = await coords(page, square);
  await page.mouse.click(at.x, at.y);
}
async function clickMove(page, from, to) {
  await clickSquare(page, from); await clickSquare(page, to);
}
async function dragMove(page, from, to, button = 'left') {
  const a = await coords(page, from), b = await coords(page, to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button });
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up({ button });
}
async function completed(page, timeout = 60000) {
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово')
    || document.querySelector('#status').classList.contains('error'), null, { timeout });
  assert.match(await page.locator('#status').innerText(), /^Готово/);
}
async function downloaded(page, selector) {
  const event = page.waitForEvent('download');
  await page.click(selector);
  const download = await event;
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [], failedRequests = [], externalRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', request => failedRequests.push(request.url()));
    page.on('request', request => { if (!request.url().startsWith(origin + '/') && !request.url().startsWith('blob:') && !request.url().startsWith('data:')) externalRequests.push(request.url()); });
    await page.goto(base, { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => crossOriginIsolated), true, 'COOP/COEP required');
    assert.equal(await page.locator('.move-row').count(), 7);
    assert.equal(await page.locator('cg-board piece').count(), 32);
    assert.equal(await page.locator('coords.ranks coord').count(), 8);
    assert.equal(await page.locator('coords.files coord').count(), 8);
    assert.match(await page.locator('#board').getAttribute('aria-label'), /начале партии.*FEN/);

    // The actual Chessground supports right-drag arrows, click moves, legal
    // destinations, last-move highlights, and keeps drawings per position.
    await dragMove(page, 'e2', 'e4', 'right');
    await page.waitForFunction(() => document.querySelectorAll('.cg-shapes > g line').length > 0);
    await page.click('#next');
    await page.click('#first');
    await page.waitForFunction(() => document.querySelectorAll('.cg-shapes > g line').length > 0);
    await clickSquare(page, 'e2');
    await page.waitForFunction(() => document.querySelectorAll('cg-board square.move-dest').length >= 2);
    await clickSquare(page, 'e5'); // illegal: the position and move tree do not change
    assert.match(await page.locator('#position-title').innerText(), /Начальная позиция/);
    await clickMove(page, 'e2', 'e4');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('1. e4'));
    assert.equal(await page.locator('.move-row').count(), 7, 'existing PGN move must be reused');
    assert.equal(await page.locator('cg-board square.last-move').count(), 2);
    await page.click('#first');

    // Create and analyze an alternative line without truncating the imported PGN.
    await clickMove(page, 'd2', 'd4');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('1. d4'));
    await dragMove(page, 'd7', 'd5');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('1... d5'));
    assert.equal(await page.locator('.move-row').count(), 9);
    assert.equal(await page.locator('.branch-label').count(), 1);
    await page.click('#previous');
    assert.match(await page.locator('#position-title').innerText(), /1\. d4/);
    await page.click('#next');
    assert.match(await page.locator('#position-title').innerText(), /1\.\.\. d5/);
    await page.locator('#settings-details summary').click();
    await page.selectOption('#time', '200');
    await page.click('#analyze-all');
    await completed(page);
    assert.match(await page.locator('#status').innerText(), /2 из 2/);
    assert.equal(await page.locator('.move-quality').count(), 2);
    const branchPgn = await downloaded(page, '#download-pgn');
    assert.equal(branchPgn.name, 'stockfish-line.pgn');
    assert.match(branchPgn.text, /1\. d4 d5/);
    assert.match(branchPgn.text, /\[Result "\*"\]/);
    const branchReport = await downloaded(page, '#download');
    assert.match(branchReport.text, /Линия: 1\. d4 1\.\.\. d5/);
    assert.equal(await page.getByRole('button', { name: /^1\. e4/ }).count(), 1, 'main line was retained');
    await page.click('#first');
    await page.click('#analyze-position');
    await completed(page);
    await page.getByRole('button', { name: /^1\. d4/ }).click();
    await page.locator('.insight-link').click();
    assert.match(await page.locator('#engine-line-label').innerText(), /1\. D4/, 'show the selected branch recommendation even if the parent has its own evaluation');
    await page.click('#flip');
    assert.match(await page.locator('#board').getAttribute('class'), /orientation-black/);
    assert.ok((await page.locator('.player-white').boundingBox()).y < (await page.locator('.player-black').boundingBox()).y);
    await clickMove(page, 'e2', 'e4');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('1. e4'));
    await page.click('#flip');
    assert.match(await page.locator('#board').getAttribute('class'), /orientation-white/);

    // Loading another game resets variations; position analysis works at the root.
    await page.locator('#import-details summary').click();
    await page.click('#sample');
    assert.equal(await page.locator('.move-row').count(), 7);
    assert.equal(await page.locator('.branch-label').count(), 0);
    await page.click('#analyze-position');
    await completed(page);
    assert.match(await page.locator('#engine-score').innerText(), /^[+−]?[\d#]/);
    assert.match(await page.locator('#engine-depth').innerText(), /Расчёт текущей позиции.*глубина/);
    assert.ok((await page.locator('#engine-line').innerText()).length > 3);
    await page.waitForFunction(() => document.querySelectorAll('.cg-shapes > g line').length > 0);
    await page.locator('.move-row').first().click();
    assert.equal(await page.locator('#engine-score').innerText(), '—', 'root evaluation must not be shown for a different position');

    await page.selectOption('#threads', '2');
    await page.locator('.move-row').nth(5).click();
    await page.click('#analyze-one');
    await completed(page);
    const insight = await page.locator('#insight-content').innerText();
    assert.match(insight, /мат для белых через 1 ход/);
    assert.match(insight, /Qxf7#/);
    assert.match(insight, /глубина/);
    assert.match(await page.locator('#engine-score').innerText(), /#1/);
    const report = await downloaded(page, '#download');
    assert.equal(report.name, 'stockfish-analiz.txt');
    assert.match(report.text, /3\.\.\. Nf6/);
    assert.match(report.text, /Оценка сыгранного хода: мат для белых/);
    assert.match(report.text, /4\. Qxf7#/);
    const settings = await downloaded(page, '#download-settings');
    assert.equal(settings.name, 'stockfish-setting.ini');
    assert.match(settings.text, /Threads=2/);
    assert.match(settings.text, /Contempt=0/);
    const hyper = await downloaded(page, '.profile-link');
    assert.match(hyper.text, /Sacrifice Search=true/);
    await page.locator('.insight-link').click();
    assert.match(await page.locator('#position-title').innerText(), /3\. Bc4/);
    assert.match(await page.locator('#engine-line-label').innerText(), /ПОИСК ПЕРЕД/);
    await page.waitForFunction(() => document.querySelectorAll('.cg-shapes > g line').length > 0);

    await page.selectOption('#profile', 'hyper');
    await page.selectOption('#threads', '4');
    await page.click('#analyze-all');
    await completed(page, 90000);
    assert.match(await page.locator('#status').innerText(), /Готово: 7 из 7/);
    assert.equal(await page.locator('.move-quality').count(), 7);
    assert.match(await page.locator('#results-note').innerText(), /Гипер-Таль/);
    await page.locator('.move-row').last().click();
    assert.match(await page.locator('#insight-content').innerText(), /Мат: победили белые/);

    // Board edits are disabled while a search is running, but it can be stopped.
    await page.selectOption('#time', '10000');
    await page.locator('.move-row').first().click();
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Анализируем'), null, { timeout: 30000 });
    await clickMove(page, 'c7', 'c5');
    assert.equal(await page.locator('.move-row').count(), 7);
    await page.click('#stop');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Остановлено'), null, { timeout: 20000 });

    await page.fill('#pgn', '[FEN "4k3/8/8/8/8/8/8/4K3 w K - 0 1"]\n\n1. Kf2');
    await page.click('#load');
    assert.match(await page.locator('#status').innerText(), /рокировка/);
    await page.fill('#pgn', '[White "<img src=x onerror=alert(1)>"]\n\n1. e4 e5');
    await page.click('#load');
    assert.equal(await page.locator('img').count(), 0);
    assert.match(await page.locator('#white-player').textContent(), /<img/);
    await page.setInputFiles('#pgn-file', { name: 'game.pgn', mimeType: 'text/plain', buffer: Buffer.from('1. d4 d5 2. c4') });
    await page.waitForFunction(() => document.querySelectorAll('.move-row').length === 3);
    assert.equal(await page.locator('.move-row').count(), 3);
    assert.match(await page.locator('#pgn-hint').innerText(), /3 полуходов/);

    // A standalone FEN can be analyzed without a preceding PGN move.
    await page.fill('#pgn', '4k3/8/8/8/8/8/8/4K3 w K - 0 1');
    await page.click('#load');
    assert.match(await page.locator('#status').innerText(), /рокировка/);
    await page.fill('#pgn', '7k/8/8/8/8/8/7p/K7 b - - 0 42');
    await page.click('#load');
    assert.equal(await page.locator('.move-row').count(), 0);
    assert.match(await page.locator('#pgn-hint').innerText(), /FEN загружена/);
    await page.selectOption('#time', '200');
    await page.selectOption('#threads', '1');
    await page.selectOption('#profile', 'default');
    await page.click('#analyze-position');
    await completed(page);
    assert.match(await page.locator('#engine-depth').innerText(), /Расчёт текущей позиции/);
    assert.match((await downloaded(page, '#download')).text, /Позиция: начальная позиция/);

    // Test black-to-move PGN/FEN, cancellation of a promotion and underpromotion.
    await page.fill('#pgn', '[FEN "7k/8/8/8/8/8/7p/K7 b - - 0 42"]\n\n42... h1=Q+');
    await page.click('#load');
    assert.match(await page.locator('.move-row').first().getAttribute('aria-label'), /42\.\.\. h1=Q\+/);
    await clickMove(page, 'h2', 'h1');
    await page.waitForFunction(() => document.querySelector('#promotion-dialog').open);
    await page.click('#promotion-cancel');
    assert.match(await page.locator('#board').getAttribute('aria-label'), /7p\/K7 b/);
    assert.equal(await page.locator('.move-row').count(), 1);
    await clickMove(page, 'h2', 'h1');
    await page.waitForFunction(() => document.querySelector('#promotion-dialog').open);
    await page.locator('[data-promotion="n"]').click();
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('h1=N'));
    assert.match(await page.locator('#board').getAttribute('aria-label'), /K6n w/);
    assert.match(await page.locator('#turn-label').innerText(), /ничья/);
    assert.equal(await page.locator('#analyze-position').isDisabled(), true, 'terminal positions must not start a search');
    assert.equal(await page.locator('.branch-label').count(), 1);
    const promotedPgn = await downloaded(page, '#download-pgn');
    const promotionLan = await page.evaluate(async text => (await import('./analysis.mjs')).parseGame(text).moves[0].lan, promotedPgn.text);
    assert.equal(promotionLan, 'h2h1n');
    await page.locator('.move-row').first().click();
    await page.selectOption('#time', '200');
    await page.selectOption('#threads', '1');
    await page.selectOption('#profile', 'default');
    await page.click('#analyze-one');
    await completed(page);
    assert.match(await page.locator('#insight-content').innerText(), /Пешка превратилась в фигуру: ферзь/);
    assert.match(await page.locator('#insight-content').innerText(), /королю белых объявлен шах/);

    // Castling and en-passant must be interpreted by chess.js, not guessed by the UI.
    await page.fill('#pgn', '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O');
    await page.click('#load');
    await page.locator('.move-row').nth(5).click();
    await dragMove(page, 'e1', 'g1');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('O-O'));
    assert.match(await page.locator('#board').getAttribute('aria-label'), /RNBQ1RK1 b/);
    assert.equal(await page.locator('.move-row').count(), 7);
    await page.fill('#pgn', '1. e4 a6 2. e5 d5 3. exd6');
    await page.click('#load');
    await page.locator('.move-row').nth(3).click();
    await clickMove(page, 'e5', 'd6');
    await page.waitForFunction(() => document.querySelector('#position-title').textContent.includes('exd6'));
    assert.match(await page.locator('#board').getAttribute('aria-label'), /p2P4\/8\/8\//);

    await page.evaluate(() => {
      window.originalFileText = File.prototype.text;
      File.prototype.text = async function () {
        await new Promise(resolve => setTimeout(resolve, 500));
        return window.originalFileText.call(this);
      };
    });
    await page.setInputFiles('#profile-file', { name: 'custom.ini', mimeType: 'text/plain',
      buffer: Buffer.from('# Stockfish 11 Tactical settings v1\nSacrifice Search=true\nAttack Coordination=12\n') });
    assert.equal(await page.locator('#analyze-one').isDisabled(), true, 'analysis must wait for the selected file');
    await page.waitForFunction(() => document.querySelector('#profile-message').textContent.includes('custom.ini'));
    await page.evaluate(() => { File.prototype.text = window.originalFileText; delete window.originalFileText; });
    assert.equal(await page.locator('#profile').inputValue(), 'custom');
    await page.click('#analyze-one');
    await completed(page);
    const custom = await downloaded(page, '#download-settings');
    assert.match(custom.text, /Sacrifice Search=true/);
    assert.match(custom.text, /Attack Coordination=12/);
    assert.match(custom.text, /Threads=1/);
    assert.match(custom.text, /Contempt=0/);
    await page.setInputFiles('#profile-file', { name: 'bad.ini', mimeType: 'text/plain',
      buffer: Buffer.from('# Stockfish 11 Tactical settings v1\nNot An Option=1\n') });
    await page.waitForFunction(() => document.querySelector('#profile-message').textContent.includes('bad.ini'));
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').classList.contains('error'), null, { timeout: 30000 });
    assert.match(await page.locator('#status').innerText(), /Не удалось загрузить профиль/);
    assert.equal(await page.locator('#download-settings').isDisabled(), true);

    // Keyboard entry is an alternative to dragging, including board shortcuts.
    await page.click('#new-game');
    assert.equal(await page.locator('.move-row').count(), 0);
    await page.locator('.move-entry summary').click();
    await page.fill('#move-input', 'e2e4');
    await page.locator('#move-input').press('Enter');
    assert.match(await page.locator('#position-title').innerText(), /1\. e4/);
    await page.locator('#move-input').evaluate(el => el.blur());
    await page.keyboard.press('ArrowLeft');
    assert.match(await page.locator('#position-title').innerText(), /Начальная позиция/);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#position-title').innerText(), /1\. e4/);
    await page.keyboard.press('f');
    assert.match(await page.locator('#board').getAttribute('class'), /orientation-black/);

    const fileChecks = await page.evaluate(async () => {
      const worker = new Worker('engine-worker.js'), waiting = [];
      function next(predicate) {
        return new Promise((resolve, reject) => {
          const item = { predicate, resolve, reject };
          item.timer = setTimeout(() => { worker.terminate(); reject(new Error('Worker test timed out')); }, 20000);
          waiting.push(item);
        });
      }
      worker.onerror = event => {
        for (const item of waiting.splice(0)) { clearTimeout(item.timer); item.reject(new Error(event.message)); }
      };
      worker.onmessage = event => {
        const index = waiting.findIndex(item => item.predicate(event.data));
        if (index >= 0) { const item = waiting.splice(index, 1)[0]; clearTimeout(item.timer); item.resolve(event.data); }
      };
      let result = next(data => data && data.type === 'ready'); await result;
      result = next(data => data === 'readyok');
      for (let i = 0; i < 5; i++) {
        worker.postMessage('setoption name Threads value 4');
        worker.postMessage('setoption name Threads value 1');
      }
      worker.postMessage('isready'); await result;
      result = next(data => data && data.type === 'file-result' && data.requestId === 'write');
      worker.postMessage({ type: 'write-file', requestId: 'write', path: '/custom.ini',
        text: '# Stockfish 11 Tactical settings v1\nSacrifice Search=true\n' });
      const write = await result;
      worker.postMessage('setoption name Settings File value /custom.ini');
      result = next(data => typeof data === 'string' && data.startsWith('info string Settings loaded from'));
      worker.postMessage('setoption name Load Settings'); await result;
      result = next(data => typeof data === 'string' && data.startsWith('info string Settings saved to'));
      worker.postMessage('setoption name Save Settings'); await result;
      result = next(data => data && data.type === 'file-result' && data.requestId === 'read');
      worker.postMessage({ type: 'read-file', requestId: 'read', path: '/custom.ini' });
      const read = await result;
      result = next(data => data && data.type === 'file-result' && data.requestId === 'invalid');
      worker.postMessage({ type: 'read-file', requestId: 'invalid', path: '/../etc/passwd' });
      const invalid = await result;
      result = next(data => data && data.type === 'closed'); worker.postMessage('quit'); await result;
      return { write, read, invalid };
    });
    assert.equal(fileChecks.write.ok, true);
    assert.equal(fileChecks.read.ok, true);
    assert.match(fileChecks.read.text, /Sacrifice Search=true/);
    assert.equal(fileChecks.invalid.ok, false);

    for (const width of [320, 375, 760, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `horizontal overflow at ${width}px`);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(failedRequests, []);
    assert.deepEqual(externalRequests, [], 'application must not contact external services');

    const mobile = await browser.newPage({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
    await mobile.goto(base, { waitUntil: 'networkidle' });
    const a = await coords(mobile, 'e2'), b = await coords(mobile, 'e4');
    await mobile.touchscreen.tap(a.x, a.y);
    await mobile.touchscreen.tap(b.x, b.y);
    await mobile.waitForFunction(() => document.querySelector('#position-title').textContent.includes('1. e4'));
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.close();

    const unisolated = await browser.newPage();
    await unisolated.route('**/*', async route => {
      const response = await route.fetch();
      const headers = { ...response.headers() };
      delete headers['cross-origin-opener-policy'];
      delete headers['cross-origin-embedder-policy'];
      await route.fulfill({ response, headers });
    });
    await unisolated.goto(base);
    assert.equal(await unisolated.evaluate(() => crossOriginIsolated), false);
    await unisolated.click('#analyze-position');
    assert.match(await unisolated.locator('#status').textContent(), /COOP\/COEP/);
    await unisolated.close();
    console.log('WASM browser: Chessground mouse/touch, branches, promotion, castling, en passant, position/move analysis, reports, profiles, cancellation, isolation, accessibility and mobile passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
