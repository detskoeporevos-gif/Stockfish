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

// The Russian theory covers the lines a club player meets, and says what it
// says plainly: our text is marked as ours, Neo's English as his.
const { RU_THEORY } = await import('../wasm/neo-openings-ru.mjs');
const { RU_MISTAKES } = await import('../wasm/neo-mistakes-ru.mjs');
assert.ok(Object.keys(RU_THEORY).length >= 250, 'the Russian theory is not a handful of lines');
for (const [line, text] of Object.entries(RU_THEORY)) {
  assert.ok(text.length > 40, `the text of «${line}» is a text`);
  assert.match(text, /[а-яё]/i, `the text of «${line}» is in Russian`);
  // A move marker must be written the same way everywhere.
  assert.doesNotMatch(text, /\{[^}]*\]/, `«${line}» has no broken move marker`);
  assert.doesNotMatch(text, /\[[^\]]*\}/, `«${line}» has no broken square marker`);
}
for (const [key, text] of Object.entries(RU_MISTAKES)) {
  assert.match(text, /[а-яё]/i, `the mistake «${key}» is in Russian`);
  assert.doesNotMatch(text, /\{[^}]*\]/, `«${key}» has no broken move marker`);
}

// The main lines are covered: the openings a player meets most.
for (const line of ['e4', 'd4', 'c4', 'e4 e5', 'e4 c5', 'e4 e6', 'e4 c6', 'e4 d5',
  'd4 d5', 'd4 Nf6', 'c4 e5', 'e4 e5 Nf3', 'e4 e5 Nf3 Nc6']) {
  assert.ok(RU_THEORY[line], `the line «${line}» has a Russian text`);
}

// The text is claimed as Russian only when it is ours.
const italian = theoryAt(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
const italianText = openingText(italian, 'ru');
assert.equal(italianText.translated, true, 'the Italian is our Russian text');
assert.match(italianText.text, /Итальянская партия/);
assert.equal(openingText(italian, 'en').translated, false, 'the English is Neo\'s');

// A line we have no Russian text for falls back to English and says so.
const deep = theoryAt(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6']);
if (deep) {
  const deepText = openingText(deep, 'ru');
  assert.equal(deepText.translated, false, 'a line without our text says so');
  assert.ok(deepText.text, 'but it still shows Neo\'s text');
}

// The mistakes have their Russian text where we wrote one.
const withMistakes = theoryAt(['e4', 'Nf6', 'Nc3', 'd5', 'exd5', 'c6']);
assert.ok(withMistakes, 'a line with mistakes is found');
const mistakesHere = openingMistakes(withMistakes, 'ru');
assert.ok(mistakesHere.length, 'the line has mistakes');
assert.ok(mistakesHere.every(mistake => typeof mistake.translated === 'boolean'),
  'every mistake says whether it is translated');
// Our Russian text is used where we wrote one, and Neo's English otherwise.
const withRussian = mistakesHere.find(mistake => mistake.translated);
assert.ok(withRussian, 'at least one mistake of a common line has our Russian text');
assert.match(withRussian.text, /[а-яё]/i);

// The practice has tasks to offer.
const pool = practiceEntries();
assert.ok(pool.length >= 5, 'the practice has tasks');
assert.ok(pool.every(entry => entry.mistakes.length), 'every task comes from a line with errors');

globalThis.fetch = originalFetch;
console.log('neo-openings: ok');
