// Standalone coach end-to-end: deterministic UCI results exercise chips,
// practice and dependency updates. The main browser suite separately uses the
// actual WASM engine. No external services or application state hooks are used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { startServer } = require('./wasm_test_server.cjs');

function installFakeWorker() {
  window.neoTestWorkers = [];
  window.Worker = class FakeEngineWorker {
    constructor() {
      this.commands = []; this.active = null; this.terminated = false; this.multipv = 1; this.position = '';
      window.neoTestWorkers.push(this); setTimeout(() => this.emit({ type: 'ready' }), 0);
    }
    emit(data) { if (!this.terminated) this.onmessage?.({ data }); }
    postMessage(command) {
      this.commands.push(command);
      const answer = data => setTimeout(() => this.emit(data), 0);
      if (command === 'uci') answer('uciok');
      else if (command === 'isready') answer('readyok');
      else if (command === 'setoption name Save Settings') answer('info string Settings saved to /saved-profile.ini');
      else if (command === 'setoption name Load Settings') answer(`info string Settings loaded from ${this.settingsFile || '/stockfish-setting.ini'}`);
      else if (typeof command === 'string' && command.startsWith('setoption name Settings File value '))
        this.settingsFile = command.slice('setoption name Settings File value '.length);
      else if (command && command.type === 'read-file') answer({ type: 'file-result', requestId: command.requestId, ok: true, text: 'Threads=1\n' });
      else if (command === 'quit') answer({ type: 'closed' });
      else if (typeof command === 'string' && command.startsWith('setoption name MultiPV value ')) this.multipv = Number(command.split(' ').at(-1));
      else if (typeof command === 'string' && command.startsWith('position ')) this.position = command.split(' moves ')[1] || '';
      else if (typeof command === 'string' && command.startsWith('go ')) {
        if (this.active) throw new Error('Overlapping search in test worker');
        const moves = this.position, forced = command.match(/searchmoves (\S+)/)?.[1];
        const lines = {
          '': { best: ['e2e4', 'cp', 60, 'e7e5'], second: ['d2d4', 'cp', 30, 'd7d5'],
            forced: { f2f3: ['f2f3', 'cp', -80, 'e7e5'] } },
          'f2f3': { best: ['e7e5', 'cp', 80, 'd2d4'], second: ['d7d5', 'cp', 40, 'd2d4'] },
          'f2f3 e7e5': { best: ['d2d4', 'cp', 20, 'd7d5'], second: ['e2e4', 'cp', 0, 'b8c6'],
            forced: { g2g4: ['g2g4', 'mate', -1, 'd8h4'] } },
          'f2f3 e7e5 g2g4': { best: ['d8h4', 'mate', 1], second: ['b8c6', 'cp', 100] },
        };
        const options = lines[moves] || { best: ['e7e5', 'cp', 0] };
        const primary = forced ? (options.forced?.[forced] || (options.best[0] === forced ? options.best : null)) : options.best;
        const job = this.active = { primary, second: !forced && this.multipv === 2 ? options.second : null };
        const finish = () => {
          if (this.active !== job || this.terminated) return;
          this.active = null;
          if (!job.primary) { this.emit('bestmove (none)'); return; }
          const send = (entry, number) => this.emit(`info depth 10 multipv ${number} score ${entry[1]} ${entry[2]} nodes 1000 time 20 pv ${[entry[0], ...entry.slice(3)].join(' ')}`);
          send(job.primary, 1); if (job.second) send(job.second, 2);
          this.emit(`bestmove ${job.primary[0]}`);
        };
        job.finish = finish; setTimeout(finish, 15);
      } else if (command === 'stop' && this.active) setTimeout(this.active.finish, 0);
    }
    terminate() { this.terminated = true; }
  };
}
async function completed(page) {
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Готово')
    || document.querySelector('#status').classList.contains('error'), null, { timeout: 30000 });
  assert.match(await page.locator('#status').innerText(), /^Готово/);
}
async function playText(page, move) {
  await page.evaluate(move => {
    document.querySelector('#move-input').value = move;
    document.querySelector('#move-form').requestSubmit();
  }, move);
}
async function downloaded(page, selector) {
  const event = page.waitForEvent('download');
  await page.click(selector);
  const download = await event;
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
}

(async () => {
  const { base, stop } = await startServer();
  const origin = new URL(base).origin;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--enable-unsafe-swiftshader'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage(), errors = [], failures = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', request => failures.push(request.url()));
    page.on('request', request => {
      if (!request.url().startsWith(origin + '/') && !request.url().startsWith('blob:') && !request.url().startsWith('data:')) external.push(request.url());
    });
    await page.addInitScript(installFakeWorker);
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.uncheck('#auto-analysis');
    assert.equal(await page.locator('#coach-avatar canvas').count(), 0, 'reduced motion uses the still');
    await page.evaluate(() => { document.querySelector('#import-details').open = true; });
    await page.fill('#pgn', '[White "Alice <not-html>"]\n[Black "Bob"]\n\n1. f3 e5 2. g4 Qh4#');
    await page.click('#load');
    assert.equal(await page.locator('.move-row').count(), 4);
    await page.click('#analyze-all'); await completed(page);
    assert.match(await page.locator('#status').innerText(), /4 из 4/);
    assert.equal(await page.locator('.move-quality').count(), 4);
    assert.equal(await page.locator('#review-graph').getAttribute('role'), 'slider');
    assert.equal(await page.locator('#review-graph').getAttribute('aria-valuemax'), '4');
    assert.ok(await page.locator('#review-graph path').count() > 0);
    assert.ok(await page.locator('#review-moments .moment').count() > 0);

    // Summary counts, player names as text, and a count's navigation.
    await page.click('#tab-summary');
    assert.match(await page.locator('#review-summary').innerText(), /Alice <not-html>/);
    assert.equal(await page.locator('#review-summary not-html').count(), 0);
    const blunders = page.getByRole('button', { name: /Белые: Грубая ошибка/ });
    assert.equal(await blunders.innerText(), '1');
    await blunders.click();
    assert.equal(await page.locator('#tab-review').getAttribute('aria-selected'), 'true');
    assert.match(await page.locator('#position-title').innerText(), /2\. g4/);
    assert.match(await page.locator('#coach-title').innerText(), /Грубая ошибка/);
    assert.match(await page.locator('#coach-text').innerText(), /Qh4|мат/i);
    assert.equal(await page.locator('#coach-retry').isEnabled(), true);
    await page.waitForFunction(() => document.querySelectorAll('svg.cg-shapes circle').length > 0);
    await page.evaluate(() => { document.querySelector('#appearance-details').open = true; });
    await page.uncheck('#coach-drawings');
    await page.waitForFunction(() => document.querySelectorAll('svg.cg-shapes circle').length === 0);
    await page.check('#coach-drawings');
    await page.waitForFunction(() => document.querySelectorAll('svg.cg-shapes circle').length > 0);

    // The downloadable report uses the coach's own classes and comment.
    const report = await downloaded(page, '#download');
    assert.equal(report.name, 'stockfish-analiz.txt');
    assert.match(report.text, /2\. g4 — Грубая ошибка/);
    assert.match(report.text, /Рекомендация: Qh4/);
    assert.match(report.text, /Комментарий тренера: .*\bQh4\b/);
    assert.doesNotMatch(report.text, /\[\[/, 'the report has no render tokens');

    // The verdict's own sentence stands over the coach's comment.
    assert.match(await page.locator('#coach-verdict-line').innerText(), /g4 — грубая ошибка/);

    // The summary carries each side's profile as a radar over the six axes.
    await page.click('#tab-summary');
    assert.equal(await page.locator('.summary-radar').count(), 1);
    assert.equal(await page.locator('.summary-radar__shape').count(), 2, 'one shape per side');
    assert.ok(await page.locator('.summary-radar__label').count() >= 6, 'every axis is named');
    const radarText = await page.locator('.summary-radar').evaluate(element => element.textContent);
    assert.match(radarText, /Дебют/);
    assert.match(radarText, /Реализация/);
    assert.equal(await page.locator('.summary-radar-key').count(), 2);
    await page.click('#tab-review');

    await page.click('#tab-review');

    // Graph keyboard and pointer navigation follow the same chosen branch.
    await page.locator('#review-graph').focus(); await page.keyboard.press('Home');
    assert.match(await page.locator('#position-title').innerText(), /Начальная позиция/);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#position-title').innerText(), /1\. f3/);
    await page.keyboard.press('End');
    assert.match(await page.locator('#position-title').innerText(), /Qh4#/);
    await page.locator('#review-graph').click({ position: { x: 1, y: 40 } });
    assert.match(await page.locator('#position-title').innerText(), /Начальная позиция/);

    // The correction's clickable chip starts on the position it names and
    // adds a variation; no HTML from PGN tags is ever injected.
    await page.getByRole('button', { name: /^1\. f3/ }).click();
    const alternative = page.locator('#coach-text button.coach-chip').filter({ hasText: 'e4' });
    assert.equal(await alternative.count(), 1, 'the better move is a playable Neo token');
    await alternative.click();
    assert.match(await page.locator('#position-title').innerText(), /1\. e4/);
    assert.equal(await page.locator('.move-row').count(), 5);
    assert.equal(await page.locator('not-html').count(), 0);
    assert.equal(await page.getByRole('button', { name: /^2\. g4/ }).count(), 1, 'original game survives the chip');

    // A failed attempt changes neither the tree nor the selected position.
    await page.getByRole('button', { name: /^2\. g4/ }).click();
    const originalCount = await page.locator('.move-row').count();
    await page.click('#coach-retry');
    assert.match(await page.locator('#position-title').innerText(), /1\.\.\. e5/);
    assert.match(await page.locator('#engine-line').innerText(), /Найдите ход/);
    assert.equal(await page.locator('#engine-line').isDisabled(), true);
    await playText(page, 'a3');
    assert.match(await page.locator('#coach-text').innerText(), /не тот ход/);
    assert.match(await page.locator('#position-title').innerText(), /1\.\.\. e5/);
    assert.equal(await page.locator('.move-row').count(), originalCount);
    await page.click('#retry-hint'); assert.match(await page.locator('#coach-text').innerText(), /d2/);
    await page.click('#retry-hint'); assert.match(await page.locator('#coach-text').innerText(), /d4/);
    await playText(page, 'd4');
    assert.match(await page.locator('#position-title').innerText(), /2\. d4/);
    assert.match(await page.locator('#retry-result').innerText(), /Верно/);
    assert.equal(await page.locator('.move-row').count(), originalCount + 1);
    assert.equal(await page.getByRole('button', { name: /^2\. g4/ }).count(), 1);

    await page.getByRole('button', { name: /^2\. g4/ }).click();
    await page.click('#coach-best');
    assert.match(await page.locator('#position-title').innerText(), /1\.\.\. e5/);
    assert.match(await page.locator('#engine-line').innerText(), /d4/);
    await page.getByRole('button', { name: /^2\. g4/ }).click();
    await page.click('#coach-retry'); await page.click('#retry-cancel');
    assert.match(await page.locator('#position-title').innerText(), /2\. g4/);
    const mateChip = page.locator('#coach-text button.coach-chip').filter({ hasText: 'Qh4' });
    assert.equal(await mateChip.count(), 1);
    await mateChip.click();
    assert.match(await page.locator('#position-title').innerText(), /Qh4#/);
    assert.equal(await page.locator('.move-row').count(), originalCount + 1, 'existing mate line is reused');

    await page.getByRole('button', { name: /^2\. g4/ }).click();
    await page.evaluate(() => { document.querySelector('#appearance-details').open = true; });
    await page.selectOption('#coach-pick', '5');
    await page.selectOption('#coach-language', 'en');
    await page.selectOption('#board-theme', 'wood');
    await page.selectOption('#piece-theme', 'mochi');
    await page.selectOption('#ui-theme', 'light');
    assert.match(await page.locator('#coach-title').innerText(), /Blunder/);
    assert.match(await page.locator('#coach-text').innerText(), /mate/i);
    assert.equal(await page.locator('html').getAttribute('data-board-theme'), 'wood');
    assert.equal(await page.locator('html').getAttribute('data-ui-theme'), 'light');
    assert.match(await page.locator('cg-board piece.white.pawn').first().evaluate(el => getComputedStyle(el).backgroundImage), /\/mochi\/wP\.webp/);
    assert.match(await page.locator('.coach-still').evaluate(el => getComputedStyle(el).backgroundImage), /mascot-5\.webp/);
    await page.uncheck('#coach-drawings');
    // Changing the engine configuration during a retry invalidates both the
    // cached verdicts and the retry answer; it returns to the original move.
    await page.click('#coach-retry');
    await page.evaluate(() => { document.querySelector('#settings-details').open = true; });
    await page.selectOption('#time', '1500');
    assert.equal(await page.locator('#coach-retry-controls').isHidden(), true);
    assert.match(await page.locator('#position-title').innerText(), /2\. g4/);
    assert.equal(await page.locator('.move-quality').count(), 0);

    // The engine can be switched to ordinary Stockfish 11; the choice and the
    // limits are kept between visits.
    assert.deepEqual(await page.locator('#profile option').evaluateAll(
      options => options.map(option => option.value)), ['classic', 'agrofish', 'default', 'custom']);
    await page.selectOption('#profile', 'classic');
    assert.match(await page.locator('#profile-message').innerText(), /Обычный Stockfish 11/);
    await page.setViewportSize({ width: 320, height: 800 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('#coach-pick').inputValue(), '5');
    assert.equal(await page.locator('#coach-language').inputValue(), 'en');
    assert.equal(await page.locator('#board-theme').inputValue(), 'wood');
    assert.equal(await page.locator('#piece-theme').inputValue(), 'mochi');
    assert.equal(await page.locator('#ui-theme').inputValue(), 'light');
    assert.equal(await page.locator('#profile').inputValue(), 'classic');
    assert.equal(await page.locator('#coach-drawings').isChecked(), false);
    assert.equal(await page.locator('#coach-avatar canvas').count(), 0);
    assert.deepEqual(errors, []); assert.deepEqual(failures, []); assert.deepEqual(external, []);
    await context.close();

    // If WebGL cannot be created, the still remains visible and the app works.
    const fallback = await browser.newPage({ reducedMotion: 'no-preference' });
    const fallbackErrors = [];
    fallback.on('pageerror', error => fallbackErrors.push(error.message));
    await fallback.addInitScript(installFakeWorker);
    await fallback.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return /webgl/i.test(type) ? null : original.call(this, type, ...args);
      };
    });
    const loadedMascot = fallback.waitForResponse(response => response.url().endsWith('/mascot.bundle.mjs') && response.status() === 200);
    await fallback.goto(base); await loadedMascot;
    await fallback.waitForTimeout(500);
    assert.equal(await fallback.locator('#coach-avatar canvas').count(), 0);
    assert.equal(await fallback.locator('#coach-avatar').evaluate(el => el.classList.contains('is-live')), false);
    assert.match(await fallback.locator('.coach-still').evaluate(el => getComputedStyle(el).backgroundImage), /mascot-4\.webp/);
    assert.deepEqual(fallbackErrors, []);
    await fallback.close();

    // Exercise the real local mascot when the browser exposes WebGL. Its
    // lifecycle is still tested above when a CI browser lacks WebGL.
    const animated = await browser.newPage({ reducedMotion: 'no-preference' });
    const animationErrors = [];
    animated.on('pageerror', error => animationErrors.push(error.message));
    await animated.addInitScript(installFakeWorker);
    const webgl = await animated.evaluate(() => {
      const c = document.createElement('canvas'), gl = c.getContext('webgl2');
      if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
      return !!gl;
    });
    await animated.goto(base);
    if (webgl) {
      await animated.waitForSelector('#coach-avatar.is-live canvas', { timeout: 20000 });
      await animated.emulateMedia({ reducedMotion: 'reduce' });
      await animated.waitForFunction(() => !document.querySelector('#coach-avatar canvas'));
      await animated.emulateMedia({ reducedMotion: 'no-preference' });
      await animated.waitForSelector('#coach-avatar.is-live canvas', { timeout: 20000 });
      await animated.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
      assert.equal(await animated.locator('#coach-avatar canvas').count(), 0);
      await animated.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await animated.waitForSelector('#coach-avatar.is-live canvas', { timeout: 20000 });
    } else assert.equal(await animated.locator('#coach-avatar canvas').count(), 0);
    assert.deepEqual(animationErrors, []);
    await animated.close();

    // The opening theory, the practice and the explorer, on their own page:
    // the rest of the suite needs the game it has set up.
    const extras = await browser.newPage({ reducedMotion: 'reduce' });
    const extraErrors = [];
    extras.on('pageerror', error => extraErrors.push(error.message));
    await extras.addInitScript(installFakeWorker);
    await extras.goto(base, { waitUntil: 'networkidle' });
    await extras.uncheck('#auto-analysis');
    await extras.evaluate(() => { document.querySelector('#import-details').open = true; });
    await extras.fill('#pgn', '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6');
    await extras.click('#load');
    await extras.getByRole('button', { name: /^2\. Nf3/ }).click();
    await extras.click('#tab-openings');
    assert.equal(await extras.locator('#openings-panel').isVisible(), true);
    const openingsText = await extras.locator('#openings-panel').innerText();
    assert.match(openingsText, /Открывающий дебют/);
    assert.ok(await extras.locator('#openings-panel .opening-chip').count() > 0, 'the theory goes on with moves');
    assert.match(openingsText, /Глава:/);
    await extras.click('#tab-practice');
    assert.equal(await extras.locator('#practice-panel').isVisible(), true);
    assert.ok(await extras.locator('#practice-panel .practice-card').count() > 0, 'the practice has tasks');
    const answer = extras.locator('#practice-panel .practice-answer').first();
    assert.equal(await answer.isVisible(), false, 'the answer starts hidden');
    await extras.locator('#practice-panel .practice-reveal').first().click();
    assert.equal(await answer.isVisible(), true, 'the answer opens on request');
    // The explorer names the engine it uses and says that nothing leaves the machine.
    await extras.click('#tab-explorer');
    assert.equal(await extras.locator('#explorer-panel').isVisible(), true);
    const explorerNote = await extras.locator('#explorer-note').innerText();
    assert.match(explorerNote, /Stockfish 11/);
    assert.match(explorerNote, /внешним/i);
    // The games of a player: the search by nickname, the pinned nicknames.
    await extras.click('#tab-games');
    assert.equal(await extras.locator('#games-panel').isVisible(), true);
    assert.match(await extras.locator('#games-note').innerText(), /Lichess|Chess\.com/);
    await extras.fill('#games-nick', 'alice');
    await extras.click('#games-pin');
    assert.equal(await extras.locator('#games-pinned .games-chip').count(), 1, 'the nickname is pinned');
    // A nickname that cannot exist is refused before it is sent anywhere.
    await extras.fill('#games-nick', 'a b');
    await extras.click('#games-search-go');
    assert.match(await extras.locator('#games-note').innerText(), /Проверьте ник/);
    // Every tab is reachable with the keyboard, and the panel follows.
    await extras.focus('#tab-explorer');
    await extras.keyboard.press('ArrowRight');
    assert.equal(await extras.locator('#tab-games').getAttribute('aria-selected'), 'true');
    await extras.keyboard.press('ArrowRight');
    assert.equal(await extras.locator('#tab-moves').getAttribute('aria-selected'), 'true');
    await extras.keyboard.press('ArrowLeft');
    await extras.keyboard.press('ArrowLeft');
    assert.equal(await extras.locator('#tab-explorer').getAttribute('aria-selected'), 'true');
    assert.deepEqual(extraErrors, []);
    await extras.close();
    console.log(`Neo browser: graph, coach chips, retry, summary, settings, mobile, openings, practice, explorer and WebGL fallback/lifecycle passed (WebGL ${webgl ? 'available' : 'unavailable'})`);
  } finally { await browser.close(); await stop(); }
})().catch(error => { console.error(error); process.exit(1); });
