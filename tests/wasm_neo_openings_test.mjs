// The opening theory behind the coach: the data are read once, a position is
// found by its moves, the texts keep their own marks, and the errors players
// make come with the moves that punish them.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const wasm = join(here, '..', 'wasm');

// The module reads its data with fetch; in Node it is fed from the disk.
const DATA = join(wasm, 'vendor', 'lichessneo', 'openings');
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => {
  const name = String(url).split('/').pop();
  const body = await readFile(join(DATA, name), 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
};

const { loadOpenings, theoryAt, openingText, openingMistakes, parseShapes, commentTokens,
  chapterName, practiceEntries, OPENING_COUNT } = await import('../wasm/neo-openings.mjs');

await new Promise(resolve => loadOpenings(resolve));
assert.equal(OPENING_COUNT(), 34, 'all thirty-four chapters are read');

// A position is found by the moves that reach it.
const first = theoryAt(['e4']);
assert.ok(first, 'the theory knows 1.e4');
assert.ok(['first-moves', 'core'].includes(first.chapter), 'the opening is in a chapter we know');
assert.ok(openingText(first, 'ru').text.includes('Королевская пешка'), 'the Russian text is ours');

const afterE5 = theoryAt(['e4', 'e5']);
assert.ok(afterE5, 'the theory knows 1.e4 e5');
assert.ok(afterE5.next.length, 'the theory goes on with moves');

// A line nobody opens with has no theory, and that is not an error.
assert.equal(theoryAt(['h4', 'g5', 'h5']), null, 'a wild line has no theory');
assert.equal(theoryAt([]), null, 'the empty line has no theory');

// The signs and the checks do not change the key: the same position is found.
const withCheck = theoryAt(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']);
assert.ok(withCheck, 'a checked line is still found');

// The English text comes from Neo, and we say so rather than pass it off.
const french = theoryAt(['e4', 'e6']);
const frenchText = openingText(french, 'ru');
assert.ok(frenchText, 'the French has a text');
assert.equal(frenchText.translated, frenchText.text.startsWith('Королевская') || frenchText.text.startsWith('Французская'),
  'the translation is only claimed when it is ours');

// The errors come with the move that punishes them.
const mistakes = openingMistakes(afterE5, 'ru');
assert.ok(Array.isArray(mistakes), 'the mistakes are a list');
for (const mistake of mistakes) {
  assert.ok(mistake.move, 'every mistake has the move that was played');
  assert.ok(mistake.mark, 'every mistake has a mark');
}

// The board marks are read in Lichess's brushes.
const marks = parseShapes(['Ge2e4', 'Rd5', 'Bb1c2']);
assert.equal(marks.length, 3, 'the three shapes are read');
assert.deepEqual(marks[0], { kind: 'arrow', from: 'e2', to: 'e4', tone: 'G' });
assert.deepEqual(marks[1], { kind: 'square', square: 'd5', tone: 'R' });
assert.deepEqual(marks[2], { kind: 'arrow', from: 'b1', to: 'c2', tone: 'B' });
assert.equal(parseShapes(['Xa1a2']).length, 0, 'an unknown brush is left out');
assert.equal(parseShapes(null).length, 0, 'no shapes are no shapes');

// The comment markup becomes the coach's tokens, as in Neo: a move in
// brackets, a move of a named side as [w:Re1], a square written as (e5).
assert.equal(commentTokens('Take [e5] with [Nf3]'), 'Take [[m:e5]] with [[m:Nf3]]');
assert.equal(commentTokens('the square (e5) is free'), 'the square ([[s:e5]]) is free');
assert.equal(commentTokens('[w:Re1] is good'), '[[m:w:Re1]] is good');
assert.equal(commentTokens('{c5} is sharp'), '[[m:c5]] is sharp');
assert.equal(commentTokens('nothing here'), 'nothing here');

// The chapters are named for the reader.
assert.equal(chapterName('sicilian', 'ru'), 'Сицилианская защита');
assert.equal(chapterName('sicilian', 'en'), 'sicilian');

// The practice has tasks to offer.
const pool = practiceEntries();
assert.ok(pool.length >= 5, 'the practice has tasks');
assert.ok(pool.every(entry => entry.mistakes.length), 'every task comes from a line with errors');

globalThis.fetch = originalFetch;
console.log('neo-openings: ok');
