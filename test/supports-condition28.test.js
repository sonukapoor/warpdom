// An @supports rule's condition text in jsdom 27.1 to 28 (black box
// 27.4.0 and 28.1.0; #430). jsdom writes a space after the first colon in
// each group with no parentheses inside, unless the group is a function's
// arguments: (x:y) is (x: y), (x:url(a:b)) and a(b:c) stay as written.
// Then each and, then each or, as a whole word, is written in lower case
// with one space on each side in place of the white space there, even
// none; a leading not takes one space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

const CONDITIONS = [
  '(x:y)',
  '(x: y)',
  '(x :y)',
  '(  x  :   y  )',
  '(x:\ty)',
  '(x:)',
  '(x:y z)',
  '(x:a:b)',
  '(--x:1)',
  '(x:/*c*/y)',
  '(display:grid) and (color:red)',
  '((x:y))',
  '( (x:y) )',
  '(not (x:y))',
  '(NOT  (x:y))',
  'not (x:y)',
  'NOT\t(x:y)',
  'not   ((x:y))',
  '(x:y)  AND  (z:w)',
  '(x:y)\nand\n(z:w)',
  '(x:y)  oR  (z:w)  Or  (a:b)',
  '((x:y)  AND  (z:w))',
  '(x:y) and ((z:w) or (a:b))',
  // (a colon in a string, or in brackets, counts too)
  '(x:"a:b")',
  '("a:b")',
  '([a]:b)',
  '( :y)',
  // (a group with parentheses in it, or a function's, stays)
  '(x:url(a:b))',
  '(x:a(b))',
  '(x:   a(b))',
  '(x:y "(")',
  '(x:y) and z(w:v)',
  '((x:y) and (z:a(b)))',
  'selector(a>b)',
  'selector(a:hover)',
  'font-tech(color-COLRv1)',
  // (and and or in a value or a function too)
  '(x:a  AND  b)',
  'selector(a  AND  b)',
  // (each and, then each or, as a whole word, white space or none; #439
  // review)
  '(--x:a  AND  OR  b)',
  '(--x:a  and  and  b)',
  '(--x:a\tand\tand\tb)',
  '(x:y) AND  OR  AND (z:w)',
  '(--x:a and)',
  '(--x:and b)',
  'selector(.AND)',
  '(--x:a-and-b)',
  '(--x:a_and_b)',
  '(--x:a1and2b)',
  '(--x:\u00e9and\u00e9)',
  '(x:sand  or  b)',
  '(x:y)AND (z:w)',
  '(x:y) and(z:w)',
  '(x:y)  or(z:w)',
  'not (x:y) and (z:w)',
  // (no group)
  'x',
  'x:y',
];

for (const jsdom of [27, 28]) {
  parity(
    `an @supports condition's text (jsdom ${jsdom})`,
    (w) =>
      CONDITIONS.map((c) => {
        const rule = sheetOf(w, `@supports ${c} { .a {} }`).cssRules[0];
        return [rule.conditionText, rule.cssText];
      }),
    { jsdom },
  );

  parity(
    `an @supports condition's text from insertRule() and in other rules (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '');
      sheet.insertRule('@supports (x:y)  AND  (z:w) { .a {} }');
      return [
        sheet.cssRules[0].cssText,
        sheetOf(w, '.a { @supports (x:y) { color: red } }').cssRules[0].cssRules[0].conditionText,
        sheetOf(w, '@media print { @supports (x:y) { .a {} } }').cssRules[0].cssRules[0].conditionText,
      ];
    },
    { jsdom },
  );
}

// (long runs of white space are read once; #439 review). Each case on its
// own budget: a few ms each when linear, 360 to 740 ms when it was
// quadratic, so a slow full run in parallel does not fail it.
test('an @supports condition with long runs of white space is written in linear time (jsdom 28)', () => {
  const w = createWindow({ jsdom: '28.1.0' });
  const spaces = ' '.repeat(40000);
  const timed = (css) => {
    const start = performance.now();
    const rule = sheetOf(w, css).cssRules[0];
    const ms = performance.now() - start;
    assert.ok(ms < 150, `${css.slice(0, 20)}…: ${ms} ms`);
    return rule;
  };
  const rules = [
    timed(`@supports (x:${spaces}y) { .a {} }`),
    timed(`@supports (x:y)${spaces}x { .a {} }`),
    timed(`@supports (x:y)${' and'.repeat(20000)} (z:w) { .a {} }`),
    // (a run that ends in no match: before a group, or no ))
    timed(`@supports (x:${spaces}y (z)) { .a {} }`),
    timed(`@supports (a:b) or (x:${spaces}y { .a {} }`),
  ];
  assert.equal(rules[3].conditionText, `(x:${spaces}y (z))`);
  assert.equal(rules[0].conditionText, '(x: y)');
  assert.equal(rules[1].conditionText, `(x: y)${spaces}x`);
});
