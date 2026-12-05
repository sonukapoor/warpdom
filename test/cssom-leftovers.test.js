// Smaller CSSOM parsing differences (#393): measured black box against
// jsdom 27.4.0 to 31.0.1. (@import and @namespace after other rules,
// which jsdom 27.1 to 30 keep in places, stay dropped: a deliberate
// deviation, PLAN.md.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.js';
import { createWindow } from '../src/node.js';

// (NUL, surrogate and out-of-range escapes in selectors: jsdom 27.1 to 28
// write the code point as read, a NUL in a name drops the rule; 29 and 30
// keep the selector as written, a hex escape at its end followed by a
// space; .\0 alone, which 27.1 to 28 keep, is left out)
const ESCAPES = [
  '[a=x\\0 y]',
  '[a="x\\0"]',
  '[a=\\d800]',
  '[a=\\110000]',
  '[a="\\fffd"]',
  '[a=x\\00000 y]',
  '.x\\0 y',
  '.x\\0',
  '.x\\d800',
  '.x\\110000',
  '#x\\dfff',
  'x\\d800',
  'x\\0 y',
  '[x\\0 y]',
  '[x\\d800]',
  ':not(.x\\0 y)',
  '.x\\31',
  '.x\\31 ',
  '.x\\31 .y',
  '.x\\\\31',
  '.x\\0000311',
];
const shown = (text) =>
  [...text]
    .map((c) => {
      const n = c.codePointAt(0);
      return n < 0x20 || (n >= 0xd800 && n <= 0xdfff) || n === 0xfffd ? `<${n.toString(16)}>` : c;
    })
    .join('');

// (a NUL in a name, which jsdom 27.1 to 28 drop the rule for, reporting
// Could not parse CSS stylesheet, which warpdom does not: compared below)
const NUL_NAMES = ['.x\\0 y', '.x\\0', 'x\\0 y', ':not(.x\\0 y)'];

for (const jsdom of [27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: NUL and surrogate escapes in a style rule's selector`,
    (w) =>
      ESCAPES.filter((s) => jsdom > 28 || !NUL_NAMES.includes(s)).map((selector) => {
        const s = w.document.createElement('style');
        s.textContent = `${selector} {}`;
        w.document.head.append(s);
        const out = [...s.sheet.cssRules].map((r) => shown(r.selectorText));
        s.remove();
        return [selector, out];
      }),
    { jsdom },
  );
}

// (black box 27.4.0 and 28.1.0: the sheet has no rule)
for (const jsdom of ['27.4.0', '28.1.0']) {
  test(`jsdom ${jsdom}: a NUL escaped in a name drops the rule`, () => {
    const w = createWindow({ jsdom });
    for (const selector of NUL_NAMES) {
      const s = w.document.createElement('style');
      s.textContent = `${selector} {} p {}`;
      w.document.head.append(s);
      assert.deepEqual(
        [...s.sheet.cssRules].map((r) => r.selectorText),
        ['p'],
        selector,
      );
      s.remove();
    }
  });
}

// (a layer name's escapes read as everywhere else: U+FFFD for a surrogate
// in any of its parts; #403 review)
parity(
  'jsdom 31: escapes in the parts of a layer name',
  (w) => {
    const s = w.document.createElement('style');
    s.textContent = '@layer a.\\d800, b\\0.c\\d800.d; @layer x.y\\dfff { p {} }';
    w.document.head.append(s);
    return [...s.sheet.cssRules].map((r) => [r.cssText, r.nameList ? [...r.nameList] : r.name]);
  },
  { jsdom: 31 },
);
