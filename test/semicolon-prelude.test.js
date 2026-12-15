// A ; in a style rule's prelude (#381): measured black box against jsdom
// 20.0.3 to 31.0.1. As in CSS Syntax, only { ends a qualified rule's
// prelude, so the ; is part of the selector: jsdom 20 to 26 and 29 to 30
// keep the rule as written (20 to 26 without the whitespace right after a
// leading ;), 27.1, 28 and 31 drop it as an invalid selector. Only inside
// a block in jsdom 31 does a ; end the prelude, as in nested parsing: the
// rule after it is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

// (selectors, and the rules in blocks: grouping rules' cssText differs in
// ways of its own before jsdom 27.1)
const describe = (r) => r.selectorText ?? [r.type, r.cssRules ? [...r.cssRules].map(describe) : null];

const SHEETS = [
  'p ;a { } q {}',
  'q {} p ; s {}',
  '; p {} q {}',
  ';  p {} q {}',
  ';;p {} q {}',
  '; ;p {} q {}',
  ';p ; a {} q {}',
  'q {} ; p {}',
  'a{} ;\n p {}',
  'a { } ; b { } c {}',
  'p; {} q {}',
  'p;;a {} q {}',
  'p;  a{} q {}',
  'p\n;\n a {} q {}',
  'p ;a { color: red } q {}',
  'p ;a { } @media print {} q {}',
  '@import url("x") ; p {} q {}',
  '@media print { p ; a {} q {} }',
  '@media print { ; p {} q {} }',
  '@supports (a:b) { p ; a {} q {} }',
  '@media print { @media tv { p ; a {} } }',
  // (an at-rule after the ;: read in jsdom 20 to 28; #389 review)
  '; @media print { p {} } q {}',
  ';@media print { p {} } q {}',
  'q {} ; @media print { p {} } r {}',
  'p ; @media print { a {} } q {}',
  '; ; @media print {} q {}',
  '; @font-face { a: b } q {}',
  '@media tv { ; @media print { p {} } }',
];
// Comments between the ; and the at-rule are skipped too (#427). Not in
// jsdom 29 and 30, which keep a comment in a selector as written (p /* c
// */ a; docs/differences.md).
const COMMENTED = [
  'p ; /* c */ @media print { a {} } q {}',
  '; /* c */ @media print { p {} } q {}',
  'p ;/* c */; /* d */@media print { a {} } q {}',
  'p ; /* c */ a {} q {}',
  'p ; /* @media */ a {} q {}',
];

const INSERTED = ['p ; a {}', '; a {}', 'p; {}'];

for (const jsdom of [20, 22, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: a ; in a style rule's prelude, in a sheet`,
    (w) => {
      const d = w.document;
      const original = console.error;
      console.error = () => {};
      try {
        return [...SHEETS, ...(jsdom === 29 || jsdom === 30 ? [] : COMMENTED)].map((text) => {
          d.head.innerHTML = '<style></style>';
          d.head.firstChild.textContent = text;
          return [text, [...d.styleSheets[0].cssRules].map(describe)];
        });
      } finally {
        console.error = original;
      }
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a ; in a style rule's prelude, in insertRule()`,
    (w) => {
      const d = w.document;
      const out = [];
      // (jsdom 20's CSSMediaRule.insertRule() throws a TypeError for any rule)
      const targets = jsdom === 20 ? ['sheet'] : ['sheet', 'media'];
      for (const where of targets) {
        for (const text of INSERTED) {
          d.head.innerHTML = '<style>@media print {}</style>';
          const sheet = d.styleSheets[0];
          const target = where === 'sheet' ? sheet : sheet.cssRules[0];
          try {
            target.insertRule(text, 0);
            out.push([where, text, describe(target.cssRules[0])]);
          } catch (e) {
            out.push([where, text, e.name]);
          }
        }
      }
      return out;
    },
    { jsdom },
  );
}

// (in a @keyframes block too, jsdom 31 ends a keyframe's prelude at the ;;
// jsdom 20 to 30 keep it in the key text, not modeled)
parity(
  "jsdom 31: a ; in a keyframe's prelude",
  (w) => {
    const d = w.document;
    return [
      '@keyframes k { from ; to { color: red } }',
      '@keyframes k { ; to {} }',
      '@keyframes k { from {} ; 50% {} }',
    ].map((text) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = text;
      return [text, [...d.styleSheets[0].cssRules[0].cssRules].map((r) => r.keyText)];
    });
  },
  { jsdom: 31 },
);

// A long run of ;s, spaces and comments in a prelude is read once, not
// again at each ; (#435 review: 20,000 of them took seconds).
test('a long run of ;s and comments in a prelude is read quickly (jsdom 26 and 28)', () => {
  for (const jsdom of ['26.1.0', '28.1.0']) {
    const d = createWindow({ jsdom }).document;
    for (const separator of [';/**/', '; ', ';']) {
      const style = d.createElement('style');
      style.textContent = `p${separator.repeat(20000)}a {} q {}`;
      d.head.append(style);
      const start = performance.now();
      const rules = style.sheet.cssRules.length;
      const elapsed = performance.now() - start;
      assert.ok(rules >= 1, `${jsdom} ${separator}`);
      assert.ok(elapsed < 200, `${jsdom} ${JSON.stringify(separator)}: ${elapsed} ms`);
      style.remove();
    }
  }
});
