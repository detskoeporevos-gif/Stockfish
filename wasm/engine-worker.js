/* UCI bridge for the Emscripten module. Send command strings with postMessage;
 * UCI output lines are posted back as strings. Initialization and errors are
 * sent as {type: 'ready'|'error', ...} objects.
 *
 * Pthreads start this same script with name 'em-pthread'; stockfish-core.js
 * installs their message handler, which must not be replaced here.
 */
'use strict';
importScripts('stockfish-core.js');

if (!self.name.startsWith('em-pthread')) {
  const pending = [];
  let engine = null, closed = false, quitting = false, searching = false;

  function shutdown() {
    if (closed) return;
    closed = true;
    if (engine) engine.ccall('sf_shutdown', null, [], []);
    self.postMessage({ type: 'closed' });
    self.close();
  }

  function fileRequest(request) {
    const requestId = request.requestId;
    try {
      const path = request.path;
      if ((typeof requestId !== 'string' && typeof requestId !== 'number')
          || typeof path !== 'string' || !/^\/[a-zA-Z0-9_.-]{1,128}$/.test(path)
          || path === '/.' || path === '/..') throw new Error('Invalid file request or path.');
      if (request.type === 'write-file') {
        if (typeof request.text !== 'string' || new TextEncoder().encode(request.text).length > 2 * 1024 * 1024)
          throw new Error('Profile must be UTF-8 text of at most 2 MiB.');
        engine.FS.writeFile(path, request.text, { encoding: 'utf8' });
        self.postMessage({ type: 'file-result', requestId, ok: true, path });
      } else {
        const bytes = engine.FS.readFile(path);
        if (bytes.length > 2 * 1024 * 1024) throw new Error('File is larger than 2 MiB.');
        self.postMessage({ type: 'file-result', requestId, ok: true, path, text: new TextDecoder().decode(bytes) });
      }
    } catch (error) {
      self.postMessage({ type: 'file-result', requestId, ok: false, error: error.message || String(error) });
    }
  }

  function send(command) {
    if (closed || quitting) return;
    if (!engine) { pending.push(command); return; }
    if (command && typeof command === 'object' && ['read-file', 'write-file'].includes(command.type)) {
      fileRequest(command); return;
    }
    if (typeof command !== 'string') return;
    const token = command.trim().split(/\s+/, 1)[0];
    if (token === 'quit') {
      quitting = true;
      if (searching) engine.ccall('sf_command', null, ['string'], ['stop']);
      else shutdown();
      return;
    }
    if (token === 'go') searching = true;
    engine.ccall('sf_command', null, ['string'], [command]);
  }

  self.onmessage = event => send(event.data);

  (async () => {
    try {
      if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
        throw new Error('Нужен HTTP(S)-сервер с COOP/COEP: WebAssembly использует потоки и SharedArrayBuffer.');
      }
      engine = await createStockfish({
        print: text => {
          text = String(text);
          self.postMessage(text);
          if (text.startsWith('bestmove ') || text.startsWith('Nodes searched:')) {
            searching = false;
            if (quitting) setTimeout(shutdown, 0);
          }
        },
        printErr: text => self.postMessage({ type: 'diagnostic', text: String(text) }),
      });
      if (engine.ccall('sf_initialize', 'number', [], []) !== 0)
        throw new Error('Не удалось инициализировать движок.');
      self.postMessage({ type: 'ready' });
      for (const command of pending) send(command);
      pending.length = 0;
    } catch (error) {
      closed = true;
      self.postMessage({ type: 'error', text: error && error.message ? error.message : String(error) });
    }
  })();
}
