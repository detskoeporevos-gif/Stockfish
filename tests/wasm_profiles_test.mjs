// The engine profiles: every file must load, and the values must be inside
// the ranges the engine allows. The engine is the only authority here, so
// the profiles are checked against the real binary.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const build = join(root, 'build', 'wasm');

// The profiles the application offers. The ordinary Stockfish 11 is the
// default; Agrofish is our own aggressive style. The old Hyper-Tal profile
// is gone from the program and is not checked here any more.
const PROFILES = [
  { file: 'stockfish-classic.ini', id: 'classic', name: 'обычный Stockfish 11' },
  { file: 'stockfish-agrofish.ini', id: 'agrofish', name: 'Agrofish' },
];

if (!existsSync(join(build, 'stockfish-core.wasm'))) {
  console.log('WASM profiles: skipped, the build is not there');
  process.exit(0);
}

/** Asks the engine to load a profile and returns what it says. */
function load(file) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [join(build, 'node-uci.cjs')], { cwd: build });
    let output = '';
    let sent = false;
    child.stdout.on('data', chunk => {
      output += chunk;
      // The engine answers when it is ready; only then the profile is set.
      if (!sent && output.includes('readyok')) {
        sent = true;
        child.stdin.write([
          `setoption name Settings File value /${file}`, 'isready',
          'setoption name Load Settings', 'isready', 'quit', '',
        ].join('\n'));
      }
    });
    child.stderr.on('data', () => {});
    child.on('error', reject);
    child.on('close', () => resolve(output));
    child.stdin.write('uci\nisready\n');
  });
}

for (const profile of PROFILES) {
  const output = await load(profile.file);
  assert.match(output, /info string Settings loaded from /,
    `${profile.file} loads: ${output.match(/Settings load failed:[^\n]*/)?.[0] || output.slice(-200)}`);
  assert.doesNotMatch(output, /Settings load failed/,
    `${profile.file} has no invalid option`);
}

// The two profiles the application offers must differ in what they ask of
// the evaluation: Agrofish weights activity and space higher and safety
// lower, so the two files cannot be the same document.
const classic = await readFile(join(root, 'stockfish-classic.ini'), 'utf8');
const agro = await readFile(join(root, 'stockfish-agrofish.ini'), 'utf8');
assert.notEqual(classic, agro, 'the two profiles are different documents');
for (const option of ['Piece Activity Weight', 'Mobility Weight', 'Space Weight', 'King Safety Weight']) {
  const read = text => Number(new RegExp(`^${option}=(\\d+)$`, 'm').exec(text)?.[1]);
  assert.notEqual(read(classic), read(agro), `${option} differs between the profiles`);
}

// The header is what tells the engine that this is our settings file.
for (const profile of PROFILES) {
  const text = await readFile(join(root, profile.file), 'utf8');
  assert.ok(text.startsWith('# Stockfish 11 Tactical settings v1'),
    `${profile.file} starts with the required header`);
}

console.log('WASM profiles: classic and Agrofish load, and the two differ');
