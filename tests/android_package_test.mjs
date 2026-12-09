// The Android package: its parts, its name, its permissions and the web
// part it carries. The build itself happens in the workflow; here the
// package is checked before it goes to Gradle.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const android = join(root, 'android');

// The name of the application is LiAnalysis and nothing else.
const config = JSON.parse(await readFile(join(root, 'capacitor.config.json'), 'utf8'));
assert.equal(config.appName, 'LiAnalysis', 'the application is called LiAnalysis');
assert.equal(config.appId, 'org.lianalysis.app', 'the package has its own name');
assert.equal(config.webDir, 'build/wasm', 'the web part is the one the build makes');

const strings = await readFile(join(android, 'app/src/main/res/values/strings.xml'), 'utf8');
assert.match(strings, /<string name="app_name">LiAnalysis<\/string>/, 'the launcher shows LiAnalysis');
assert.doesNotMatch(strings, /Hyper|Neo|Stockfish Tactical/i, 'no other name is left in the launcher');

// The manifest asks for the network and nothing else.
const manifest = await readFile(join(android, 'app/src/main/AndroidManifest.xml'), 'utf8');
assert.match(manifest, /android\.permission\.INTERNET/, 'the application asks for the network');
assert.match(manifest, /android:name="(?:\.MainActivity|org\.lianalysis\.app\.MainActivity)"/,
  'the window of the application is ours');
assert.doesNotMatch(manifest, /permission\.CAMERA|permission\.RECORD_AUDIO|permission\.READ_CONTACTS/,
  'the application asks for nothing it does not need');

// The window keeps the screen on while the engine calculates, and gives the
// back button to the page.
const activity = await readFile(join(android, 'app/src/main/java/org/lianalysis/app/MainActivity.java'), 'utf8');
assert.match(activity, /FLAG_KEEP_SCREEN_ON/, 'the screen stays on while the engine calculates');
assert.match(activity, /liBack/, 'the back button is given to the page');

// The Gradle files are in place and the engine travels uncompressed: the
// WebView reads the files from the assets by name.
const appGradle = await readFile(join(android, 'app/build.gradle'), 'utf8');
assert.match(appGradle, /noCompress/, 'the engine and the theory are not squeezed');
assert.match(appGradle, /'wasm'/, 'the engine travels as it is');
const settings = await readFile(join(android, 'settings.gradle'), 'utf8');
assert.match(settings, /capacitor\.settings\.gradle/, 'the Capacitor settings are read');
const capacitorSettings = await readFile(join(android, 'capacitor.settings.gradle'), 'utf8');
assert.match(capacitorSettings, /capacitor-android/, 'the Capacitor module is included');
assert.ok(existsSync(join(android, 'gradlew')), 'the Gradle wrapper is in place');
assert.ok(existsSync(join(android, 'gradle/wrapper/gradle-wrapper.jar')), 'the wrapper jar is in place');

// The web part of the package, when it has been copied.
const assets = join(android, 'app/src/main/assets/public');
if (existsSync(assets)) {
  for (const name of ['index.html', 'app.mjs', 'stockfish-core.wasm', 'android.mjs', 'android.css',
    'liaccount.mjs', 'li-games.mjs', 'neo-openings-ru.mjs', 'stockfish-classic.ini',
    'stockfish-agrofish.ini']) {
    assert.ok(existsSync(join(assets, name)), `the package carries ${name}`);
  }
  const engine = await stat(join(assets, 'stockfish-core.wasm'));
  assert.ok(engine.size > 100000, 'the engine is in the package whole');
  // The page in the package asks for the parts it needs.
  const page = await readFile(join(assets, 'index.html'), 'utf8');
  assert.match(page, /android\.css/, 'the page asks for the adaptation');
  assert.match(page, /android\.mjs/, 'the page asks for the bridge');
} else {
  console.log('Android package: the web part is not copied yet, only the shell is checked');
}

console.log('Android package: the name, the permissions, the window and the Gradle files are right');
