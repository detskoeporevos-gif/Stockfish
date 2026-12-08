// Optional end-to-end test. Serve build/wasm with tools/serve_wasm.py first.
// Set PLAYWRIGHT_CORE to a playwright-core module path and CHROMIUM_PATH to a
// compatible headless Chromium. No browser/test dependency is shipped to users.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const base = process.env.BASE_URL || 'http://127.0.0.1:8080/';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [], failedRequests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', request => failedRequests.push(request.url()));
    await page.goto(base, { waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => crossOriginIsolated), true, 'COOP/COEP required');
    assert.equal(await page.locator('.move-row').count(), 7);
    assert.equal(await page.locator('.square').count(), 64);

    await page.selectOption('#time', '200');
    await page.selectOption('#threads', '2');
    await page.locator('.move-row').nth(5).click();
    await page.click('#analyze-one');
    await page.waitForFunction(() => /^(Готово|Остановлено)/.test(document.querySelector('#status').textContent)
      || document.querySelector('#status').classList.contains('error'), null, { timeout: 60000 });
    assert.match(await page.locator('#status').textContent(), /^Готово/);
    const insight = await page.locator('#insight-content').innerText();
    assert.match(insight, /мат для белых через 1 ход/);
    assert.match(insight, /Qxf7#/);
    assert.match(insight, /глубина/);
    const downloadPromise = page.waitForEvent('download');
    await page.click('#download');
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'stockfish-analiz.txt');
    const contents = require('node:fs').readFileSync(await download.path(), 'utf8');
    assert.match(contents, /3\.\.\. Nf6/);
    assert.match(contents, /Оценка сыгранного хода: мат для белых/);
    assert.match(contents, /4\. Qxf7#/);
    const settingsDownload = page.waitForEvent('download');
    await page.click('#download-settings');
    const savedSettings = await settingsDownload;
    assert.equal(savedSettings.suggestedFilename(), 'stockfish-setting.ini');
    const savedText = require('node:fs').readFileSync(await savedSettings.path(), 'utf8');
    assert.match(savedText, /Threads=2/);
    assert.match(savedText, /Contempt=0/);
    const hyperDownload = page.waitForEvent('download');
    await page.click('.profile-link');
    const hyper = await hyperDownload;
    assert.equal(hyper.suggestedFilename(), 'stockfish-setting.ini');
    assert.match(require('node:fs').readFileSync(await hyper.path(), 'utf8'), /Sacrifice Search=true/);

    await page.selectOption('#profile', 'hyper');
    await page.selectOption('#threads', '4');
    await page.click('#analyze-all');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово')
      || document.querySelector('#status').classList.contains('error'), null, { timeout: 90000 });
    assert.match(await page.locator('#status').textContent(), /Готово: 7 из 7/);
    assert.equal(await page.locator('.move-quality').filter({ hasText: 'ожидает анализа' }).count(), 0);
    assert.match(await page.locator('#results-note').textContent(), /Гипер-Таль/);
    await page.locator('.move-row').last().click();
    assert.match(await page.locator('#insight-content').innerText(), /Мат: победили белые/);

    await page.selectOption('#time', '10000');
    await page.locator('.move-row').first().click();
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Анализируем'), null, { timeout: 30000 });
    await page.click('#stop');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Остановлено'), null, { timeout: 20000 });

    await page.fill('#pgn', '[FEN "4k3/8/8/8/8/8/8/4K3 w K - 0 1"]\n\n1. Kf2');
    await page.click('#load');
    assert.match(await page.locator('#status').textContent(), /рокировка/);
    await page.fill('#pgn', '[White "<img src=x onerror=alert(1)>"]\n\n1. e4 e5');
    await page.click('#load');
    assert.equal(await page.locator('img').count(), 0);
    assert.match(await page.locator('#white-player').textContent(), /<img/);

    await page.fill('#pgn', '[FEN "7k/8/8/8/8/8/7p/K7 b - - 0 42"]\n\n42... h1=Q+');
    await page.click('#load');
    assert.match(await page.locator('.move-row').first().textContent(), /42\.\.\. h1=Q\+/);
    await page.selectOption('#time', '200');
    await page.selectOption('#threads', '1');
    await page.selectOption('#profile', 'default');
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово')
      || document.querySelector('#status').classList.contains('error'), null, { timeout: 60000 });
    assert.match(await page.locator('#status').textContent(), /^Готово/);
    assert.match(await page.locator('#insight-content').innerText(), /Пешка превратилась в фигуру: ферзь/);
    assert.match(await page.locator('#insight-content').innerText(), /королю белых объявлен шах/);

    await page.setInputFiles('#profile-file', { name: 'custom.ini', mimeType: 'text/plain',
      buffer: Buffer.from('# Stockfish 11 Tactical settings v1\nSacrifice Search=true\nAttack Coordination=12\n') });
    assert.equal(await page.locator('#profile').inputValue(), 'custom');
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово')
      || document.querySelector('#status').classList.contains('error'), null, { timeout: 60000 });
    assert.match(await page.locator('#status').textContent(), /^Готово/);
    const customDownload = page.waitForEvent('download');
    await page.click('#download-settings');
    const customText = require('node:fs').readFileSync(await (await customDownload).path(), 'utf8');
    assert.match(customText, /Sacrifice Search=true/);
    assert.match(customText, /Attack Coordination=12/);
    assert.match(customText, /Threads=1/);
    assert.match(customText, /Contempt=0/);
    await page.setInputFiles('#profile-file', { name: 'bad.ini', mimeType: 'text/plain',
      buffer: Buffer.from('# Stockfish 11 Tactical settings v1\nNot An Option=1\n') });
    await page.click('#analyze-one');
    await page.waitForFunction(() => document.querySelector('#status').classList.contains('error'), null, { timeout: 30000 });
    assert.match(await page.locator('#status').textContent(), /Не удалось загрузить профиль/);
    assert.equal(await page.locator('#download-settings').isDisabled(), true);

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

    await page.setViewportSize({ width: 375, height: 800 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'mobile must not overflow horizontally');
    assert.deepEqual(errors, []);
    assert.deepEqual(failedRequests, []);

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
    await unisolated.click('#analyze-one');
    assert.match(await unisolated.locator('#status').textContent(), /COOP\/COEP/);
    await unisolated.close();
    console.log('WASM browser: desktop/mobile, profiles, file import/export, mate, report, cancellation, FEN, isolation and XSS passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
