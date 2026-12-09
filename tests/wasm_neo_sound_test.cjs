// The review's sounds: made by the browser itself, without any audio file.
// The test brings up its own server, so it does not depend on the one the
// other suites use.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { startServer } = require('./wasm_test_server.cjs');

(async () => {
  const { base, stop } = await startServer();
  try {
    const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--enable-unsafe-swiftshader',
        '--autoplay-policy=no-user-gesture-required'] });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      const errors = [], audio = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => {
        if (/\.(mp3|ogg|wav|m4a|aac|flac)(\?|$)/i.test(request.url())) audio.push(request.url());
      });
      await page.goto(base, { waitUntil: 'networkidle' });
      assert.deepEqual(audio, [], 'no audio file is ever loaded');

      // The setting is off by default and is kept when it is turned on.
      await page.evaluate(() => { document.querySelector('#appearance-details').open = true; });
      assert.equal(await page.locator('#coach-sound').isChecked(), false, 'the sound is off by default');
      await page.check('#coach-sound');
      await page.reload({ waitUntil: 'networkidle' });
      await page.evaluate(() => { document.querySelector('#appearance-details').open = true; });
      assert.equal(await page.locator('#coach-sound').isChecked(), true, 'the sound setting is kept');

      // The sounds themselves: an audio context that runs, and a verdict that
      // chooses the right sound.
      const made = await page.evaluate(async () => {
        const module = await import('./neo-sound.mjs');
        const audio = new AudioContext();
        const before = audio.currentTime;
        const played = module.playSound('good', { context: audio });
        await new Promise(resolve => setTimeout(resolve, 300));
        return { played, moved: audio.currentTime > before, names: module.SOUND_NAMES.length,
          blunder: module.soundForVerdict('Серьёзная ошибка'), slip: module.soundForVerdict('Неточность'),
          good: module.soundForVerdict('Превосходно'), mate: module.soundForVerdict('Мат') };
      });
      assert.equal(made.played, true, 'the sound is played');
      assert.equal(made.moved, true, 'the audio context runs');
      assert.ok(made.names >= 5, 'there is a sound for each kind of verdict');
      assert.equal(made.blunder, 'bad');
      assert.equal(made.slip, 'slip');
      assert.equal(made.good, 'good');
      assert.equal(made.mate, 'mate');
      assert.deepEqual(errors, []);
      console.log('Neo sounds: made by the browser, no file loaded, the setting is kept');
    } finally { await browser.close(); }
  } finally { await stop(); }
})().catch(error => { console.error(error); process.exit(1); });
