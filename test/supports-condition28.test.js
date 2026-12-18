// An @supports rule's condition text in jsdom 27.1 to 28 (black box
// 27.4.0 and 28.1.0; #430). jsdom writes a space after the first colon in
// each group with no parentheses inside, unless the group is a function's
// arguments: (x:y) is (x: y), (x:url(a:b)) and a(b:c) stay as written. Any
// white space around and/or becomes one space, with the keyword in lower
// case, as does a leading not's.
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
