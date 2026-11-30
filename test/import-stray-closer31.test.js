// @import media that starts with a stray closer, as jsdom 31 reads it
// (#366): measured black box against jsdom 31.0.1. When the first token
// after the url, layer and supports() is a ), ] or }, the rule is dropped;
// a closer later in the list makes only that query not all. jsdom logs a
// parse error for each, so the values measured are written here.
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

test('jsdom 31: @import media starting with a stray closer drops the rule', () => {
  for (const prelude of [
    '"a.css" ) print',
    '"a.css" ] print',
    '"a.css" } print',
    '"a.css") print',
    '"a.css" ), print',
    '"a.css" )',
    '"a.css" /**/) print',
    'url(a.css) ]',
    '"a.css" layer ) print',
    '"a.css" layer(x) ) print',
    '"a.css" layer(x)) print',
    '"a.css" supports(display:block) ) print',
    '"a.css" supports(display:block))',
  ]) {
    assert.deepEqual(rules(`@import ${prelude}; q {}`), ['q { }'], prelude);
  }
  assert.deepEqual(rules('@import "a.css" )'), []);
});

test('jsdom 31: a closer later in @import media makes that query not all', () => {
  assert.deepEqual(rules('@import "a.css" print ); q {}'), ['@import url("a.css") not all;', 'q { }']);
  assert.deepEqual(rules('@import "a.css" (color) ); q {}'), ['@import url("a.css") not all;', 'q { }']);
  assert.deepEqual(rules('@import "a.css" ,) print; q {}'), ['@import url("a.css") not all, not all;', 'q { }']);
  assert.deepEqual(rules(L`@import "a.css" \) print; q {}`), ['@import url("a.css") not all;', 'q { }']);
  assert.deepEqual(rules('@media ) print { q {} }'), ['@media not all {\n  q { }\n}']);
});
