#!/usr/bin/env node
// Optional command-line UCI adapter for the generated WebAssembly module.
const readline = require('node:readline');
const path = require('node:path');
const createStockfish = require(path.join(__dirname, 'stockfish-core.js'));

let engine, searching = false, quitting = false, closing = false;
const pending = [];

function finish() {
  if (closing) return;
  closing = true;
  engine.ccall('sf_shutdown', null, [], []);
  process.exit(0);
}

function line(text) {
  console.log(text);
  if (text.startsWith('bestmove ') || text.startsWith('Nodes searched:')) {
    searching = false;
    if (quitting) setImmediate(finish);
  }
}

function send(command) {
  if (quitting || closing) return;
  if (!engine) return pending.push(command);
  const token = command.trim().split(/\s+/, 1)[0];
  if (token === 'quit') {
    quitting = true;
    if (searching) engine.ccall('sf_command', null, ['string'], ['stop']);
    else finish();
    return;
  }
  if (token === 'go') searching = true;
  engine.ccall('sf_command', null, ['string'], [command]);
}

const input = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on('line', send);
input.on('close', () => send('quit'));

createStockfish({ print: line, printErr: text => console.error(text) }).then(module => {
  engine = module;
  if (engine.ccall('sf_initialize', 'number', [], []) !== 0)
    throw new Error('Could not initialize the WebAssembly engine');
  for (const command of pending) send(command);
  pending.length = 0;
}).catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
