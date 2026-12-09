// The server the browser suites talk to. A suite may be pointed at a running
// server through BASE_URL; otherwise one is started here, on a free port, so
// that the suites do not depend on each other or on the machine's setup.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const root = path.join(__dirname, '..');

/** A port that is free right now. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** Waits until the server answers, or gives up. */
async function waitFor(base, attempts = 100) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const answer = await fetch(`${base}api/health`);
      if (answer.ok) return true;
    } catch (_) { /* not yet */ }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return false;
}

/**
 * The address the suite should use, and the server it has to stop. When
 * BASE_URL is given and answers, that server is used as it is.
 */
async function startServer({ directory = path.join(root, 'build', 'wasm') } = {}) {
  const given = process.env.BASE_URL;
  if (given) {
    const base = given.endsWith('/') ? given : `${given}/`;
    if (await waitFor(base, 5)) return { base, stop: async () => {} };
  }
  if (!fs.existsSync(path.join(directory, 'stockfish-core.wasm')))
    throw new Error('the WASM build is not there; run tools/build_wasm.sh first');
  const port = await freePort();
  const server = spawn('python3', [path.join(directory, 'serve_wasm.py'),
    '--host', '127.0.0.1', '--port', String(port), '--directory', directory], { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  if (!await waitFor(base)) {
    server.kill();
    throw new Error('the server did not start');
  }
  return { base, stop: async () => { server.kill(); } };
}

module.exports = { startServer };
