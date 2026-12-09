// Copies the built web part into the Android package.
//
// The application in the phone is the same web part that the desktop version
// uses: the engine runs in the page as WebAssembly, and nothing of it needs
// a server. The workflow builds it and puts it here.
//
// The files are copied as they are, without renaming, so that the paths the
// engine and the theory use keep working inside the package.
//
// The Capacitor command does the same copy; this script is here so that the
// build can be checked before the Gradle build begins, and so that a missing
// file is reported plainly instead of as a broken application.

import { existsSync } from 'node:fs';
import { cp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// The build of the web part.
const source = join(root, 'build', 'wasm');
// Where the package keeps it.
const target = join(root, 'android', 'app', 'src', 'main', 'assets', 'public');

const NEEDED = [
  'index.html', 'style.css', 'neo.css', 'android.css', 'app.mjs', 'analysis.mjs',
  'game-tree.mjs', 'engine-client.mjs', 'neo-adapter.mjs', 'neo-tree.mjs', 'neo-ru.mjs',
  'neo-ui.mjs', 'neo-profile.mjs', 'neo-radar.mjs', 'neo-openings.mjs', 'neo-sound.mjs',
  'neo-openings-ru.mjs', 'neo-mistakes-ru.mjs', 'android.mjs',
  'liaccount.mjs', 'li-games.mjs',
  'stockfish-core.js', 'stockfish-core.wasm', 'engine-worker.js',
  'stockfish-classic.ini', 'stockfish-agrofish.ini',
];

async function main() {
  if (!existsSync(source)) {
    console.error(`Нет сборки: ${source} не найден. Сначала выполните ./tools/build_wasm.sh.`);
    process.exit(1);
  }
  const missing = NEEDED.filter(name => !existsSync(join(source, name)));
  if (missing.length) {
    console.error(`В сборке не хватает: ${missing.join(', ')}`);
    process.exit(1);
  }
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true });
  // The service worker is not needed inside the package and confuses the
  // WebView's cache.
  await rm(join(target, 'sw.js'), { force: true });
  // A short note about what the package holds, for the reader of the file.
  await writeFile(join(target, 'README.txt'),
    'LiAnalysis — веб-часть приложения.\n'
    + 'Движок Stockfish 11 (обычный профиль и Agrofish) и теория дебютов\n'
    + 'работают в странице как WebAssembly. Списки партий спрашиваются\n'
    + 'у Lichess и Chess.com прямо с устройства.\n', 'utf8');
  const size = (await stat(join(target, 'stockfish-core.wasm'))).size;
  console.log(`Веб-часть скопирована в ${target} (движок ${Math.round(size / 1024)} КБ)`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
