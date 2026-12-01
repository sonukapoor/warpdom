// Closers in a rule's prelude, as jsdom 31 reads them (#366): measured
// black box against jsdom 31.0.1. A ( [ or { in a prelude is closed only
// by its own closer (CSS Syntax); another closer is a token. One left open
// takes in the rest of the sheet, so the rule and all after it are gone.
// jsdom logs a parse error for most, so the values measured are written
// here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';

const L = String.raw;

function rules(sheet) {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = sheet;
  return [...d.styleSheets[0].cssRules].map((r) => r.cssText);
}

test('jsdom 31: a prelude block closed by another kind of closer takes in the rest of the sheet', () => {
  for (const prelude of [
    'p x(] { }',
    'p[a) { }',
    'p x({)} { }',
    'p [(]) { }',
    '@media (a] { r {} }',
    '@media [a) { r {} }',
    '@supports (a] { r {} }',
    '@font-face x(] { a: b }',
    '@import "a" x(];',
    '@layer a(];',
  ]) {
    assert.deepEqual(rules(`q {} ${prelude} s {}`), ['q { }'], prelude);
  }
});

test('jsdom 31: a prelude block closed by its own closer ends where it did', () => {
  assert.deepEqual(rules('q {} p x(]) { } s {}'), ['q { }', 's { }']);
  assert.deepEqual(rules('q {} p x([)]) { } s {}'), ['q { }', 's { }']);
  assert.deepEqual(rules('q {} p x({)}) { } s {}'), ['q { }', 's { }']);
  assert.deepEqual(rules('q {} @media (a]) { r {} } s {}'), ['q { }', '@media not all {\n  r { }\n}', 's { }']);
  assert.deepEqual(rules(L`q {} p \( { } s {}`), ['q { }', L`p \( { }`, 's { }']);
});

// (at the start of a sheet, an @import whose prelude takes in the rest is
// kept, its media not all; the rules after it are gone; #376 review)
test('jsdom 31: a leading statement whose prelude block is left open', () => {
  assert.deepEqual(rules('@import "a" x(]; s {}'), ['@import url("a") not all;']);
  assert.deepEqual(rules('@import "a.css" layer(a(]) print; q {}'), ['@import url("a.css") not all;']);
  assert.deepEqual(rules('@namespace x(]; s {}'), []);
  assert.deepEqual(rules('@layer a(]; s {}'), []);
  assert.deepEqual(rules('@import "a" print'), ['@import url("a") print;']);
});
