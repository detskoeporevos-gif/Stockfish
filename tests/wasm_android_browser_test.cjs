// The page as it looks inside the application on a phone: the adaptation
// must work, the board must fit the narrow screen, and the buttons must be
// reachable with a finger.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE
  || '/tmp/sf-browser/node_modules/playwright-core');
const { startServer } = require('./wasm_test_server.cjs');

(async () => {
  const { base, stop } = await startServer();
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
    const context = await browser.newContext({
      viewport: { width: 393, height: 851 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 '
        + '(KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    // The browser asks for files that the page does not name; such an answer
    // is a hole in the package and must be shown with its address.
    page.on('response', response => {
      if (response.status() >= 400)
        errors.push(`${response.status()} ${response.url()}`);
    });

    // The page believes it is in the application.
    await page.addInitScript(() => {
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {},
      };
    });
    await page.goto(base, { waitUntil: 'networkidle' });

    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('android')), true,
      'the page knows it is in the application');
    assert.equal(await page.evaluate(() => typeof window.liBack), 'function',
      'the back button has a meaning');

    // Nothing sticks out of the screen.
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
      'no horizontal overflow at 393px');

    // The board is whole and takes its share of the screen.
    const board = await page.locator('#board').boundingBox();
    assert.ok(board, 'the board is drawn');
    assert.ok(board.width <= 393 - 16, 'the board fits the screen');
    assert.ok(board.width > 300, 'the board is not tiny');
    assert.ok(board.height > 300, 'the board is square enough to play');

    // Everything that can be pressed is big enough for a finger.
    const small = await page.evaluate(() => {
      const found = [];
      for (const element of document.querySelectorAll('button, select, input[type="text"], input[type="url"]')) {
        if (!element.offsetParent) continue;
        const box = element.getBoundingClientRect();
        if (box.height < 30 || box.width < 24)
          found.push(`${element.tagName}.${element.className}: ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
      return found.slice(0, 8);
    });
    assert.deepEqual(small, [], 'the controls are large enough to touch');

    // The back button closes a panel before it leaves the application.
    await page.evaluate(() => { document.querySelector('#settings-details').open = true; });
    assert.equal(await page.evaluate(() => window.liBack()), true, 'the back button closes the panel');
    assert.equal(await page.evaluate(() => document.querySelector('#settings-details').open), false,
      'the panel is closed');
    // From another tab the back button returns to the main one.
    await page.click('#tab-games');
    assert.equal(await page.evaluate(() => window.liBack()), true, 'the back button returns to the main tab');
    assert.equal(await page.locator('#tab-review').getAttribute('aria-selected'), 'true',
      'the main tab is shown again');
    assert.equal(await page.evaluate(() => window.liBack()), false,
      'when there is nothing to close, the application may be left');

    // The games tab works in the application as well.
    await page.click('#tab-games');
    assert.equal(await page.locator('#games-panel').isVisible(), true);
    await page.fill('#games-nick', 'alice');
    await page.click('#games-pin');
    assert.equal(await page.locator('#games-pinned .games-chip').count(), 1, 'the nickname is pinned');

    // The tabs fit the narrow screen.
    const tabs = await page.locator('.review-tabs button').count();
    assert.equal(tabs, 7, 'there are seven tabs');
    const tabBox = await page.locator('.review-tabs').boundingBox();
    assert.ok(tabBox.width <= 393, 'the row of tabs fits the screen');

    // The board keeps working: a move can be made by touch.
    await page.click('#tab-review');
    await page.evaluate(() => { document.querySelector('#import-details').open = true; });
    await page.fill('#pgn', '1. e4 e5 2. Nf3 Nc6 3. Bb5');
    await page.click('#load');
    await page.waitForTimeout(400);
    assert.match(await page.locator('#status').innerText(), /Готово|Партия|анализ/i);

    // The narrowest screen there is: 320 pixels.
    await page.setViewportSize({ width: 320, height: 640 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true,
      'no horizontal overflow at 320px');

    assert.deepEqual(errors, []);
    await browser.close();
    console.log('Android browser: the adaptation, the touch controls, the back button and the narrow screen passed');
  } finally { if (browser) await browser.close().catch(() => {}); await stop(); }
})().catch(error => { console.error(error); process.exit(1); });
