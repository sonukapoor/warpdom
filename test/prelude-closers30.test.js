// Rule preludes in jsdom 29 and 30 (#375): measured black box against
// jsdom 29.1.1 and 30.1.3. A ( or [ is closed only by its own closer, so
// one left open takes in the rest of the sheet; a block at-rule with no
// block, at the end of the sheet or before a ;, has an empty one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const SHEETS = [
  'q {} @media print',
  'q {} @media (a',
  'q {} @media [a) { r {} } s {}',
  'q {} @font-face x(] { a: b } s {}',
  'q {} @supports (a] { r {} } s {}',
  'q {} @media print; s {}',
  'q {} @supports (a:b); s {}',
  'q {} @font-face; s {}',
  'q {} @keyframes a',
  'q {} @-webkit-keyframes a',
  'q {} @-o-keyframes a',
  'q {} @page',
  'q {} @page :first;',
  'q {} @container (width>1px)',
  'q {} @scope (a)',
  'q {} @media print { r {} } @page',
  'q {} @media print { @media tv',
  'q {} @media print { @media tv; r {} }',
  'q {} @media print  ',
  'q {} @media print /* c */',
  'q {} @media print, (a',
  'q {} @starting-style',
  'q {} @layer a',
  'q {} @supports foo',
  'p x(]) { } q {}',
];

// (an empty @font-face is written {  } by jsdom 29 and 30, a block or
// not; #372. Compared by kind and declarations here.)
const text = (w, r) => (r instanceof w.CSSFontFaceRule ? ['@font-face', r.style.length] : r.cssText);

for (const jsdom of [29, 30]) {
  parity(
    `jsdom ${jsdom}: closers and missing blocks in rule preludes`,
    (w) => {
      const d = w.document;
      return SHEETS.map((sheet) => {
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = sheet;
        return [sheet, [...d.styleSheets[0].cssRules].map((r) => text(w, r))];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: insertRule of a block at-rule with no block`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style></style>';
      const sheet = d.styleSheets[0];
      return [
        '@media print',
        '@media print;',
        '@font-face',
        '@supports (a:b)',
        '@media (a] { r {} }',
        '@media print { @media tv }',
      ].map((ruleText) => {
        try {
          sheet.insertRule(ruleText, sheet.cssRules.length);
        } catch (e) {
          return e.name;
        }
        // (#382 review: the helper outside the catch, so a failure in it
        // fails the test)
        return text(w, sheet.cssRules[sheet.cssRules.length - 1]);
      });
    },
    { jsdom },
  );
}

// (jsdom logs a parse error for these, so the values measured are here)
test('jsdom 29 and 30: a style rule prelude left open takes in the rest of the sheet', () => {
  for (const jsdom of ['29.1.1', '30.1.3']) {
    const d = createWindow({ jsdom }).document;
    for (const text of ['p x(] { } q {}', 'p[a) { } q {}', 'q {} p x(] { } s {}']) {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = text;
      const expected = text.startsWith('q') ? ['q { }'] : [];
      assert.deepEqual(
        [...d.styleSheets[0].cssRules].map((r) => r.cssText),
        expected,
        `${jsdom} ${text}`,
      );
    }
    const sheet = ((d.head.innerHTML = '<style></style>'), d.styleSheets[0]);
    assert.throws(() => sheet.insertRule('p x(] { }'), { name: 'SyntaxError' });
  }
});
