// @import with supports() written before layer, as jsdom 31 reads it
// (#366): measured black box against jsdom 31.0.1. The layer is read
// after supports() too and written before it; a second layer() is media.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

parity(
  'jsdom 31: @import layer after supports()',
  (w) => {
    const d = w.document;
    return [
      '"a.css" supports(display:block) layer(x)',
      '"a.css" supports(display:block) layer(x) print',
      '"a.css" supports(display:block) layer print',
      '"a.css" supports(display:block) layer',
      '"a.css" supports(x:y) layer(a.b) screen, print',
      '"a.css" SUPPORTS(display:block) LAYER(x)',
      'url(a.css) supports(display:block)/**/layer(x)',
      '"a.css" supports(display:block)layer(x)',
      '"a.css" supports(a:b) layer(x)print',
      '"a.css" supports(a:b) layer(x) layer(y)',
      '"a.css" supports(display:block) layer(x) supports(x:y)',
      '"a.css" layer(x) supports(a:b) layer(y)',
      '"a.css" supports(display:block) layer(1x) print',
      '"a.css" supports(a:b) layer() print',
      '"a.css" supports(a:b) layerx',
      // (media with comments after them, as written; #379 review)
      '"a.css" supports(display:block) layer(x) (x:a/**/b)',
      '"a.css" supports(display:block) layer (x:a/**/b)',
      '"a.css" supports(display:block)/**/layer(x)/**/(x:a/**/b), print',
      '"a.css" layer(x) supports(display:block) (x:a/**/b)',
    ].map((prelude) => {
      d.head.innerHTML = `<style>@import ${prelude}; q {}</style>`;
      return [...d.styleSheets[0].cssRules].map((r) => [r.cssText, r.layerName, r.supportsText, r.media?.mediaText]);
    });
  },
  { jsdom: 31 },
);

function rules(sheet) {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = sheet;
  return [...d.styleSheets[0].cssRules].map((r) => r.cssText);
}

// (jsdom logs a parse error for these, so the values measured are here)
test('jsdom 31: a stray or mismatched closer after supports() layer drops the rule', () => {
  for (const prelude of ['layer(a]) print', 'layer ) print', 'layer(x) ) print']) {
    assert.deepEqual(rules(`@import "a.css" supports(a:b) ${prelude}; q {}`), ['q { }'], prelude);
  }
  assert.deepEqual(rules('@import "a.css" supports(a:b) layer(a[)]) print; q {}'), [
    '@import url("a.css") supports(a:b) not all;',
    'q { }',
  ]);
});
