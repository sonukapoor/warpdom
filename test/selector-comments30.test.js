// Comments in a style rule's selector in jsdom 29 and 30 (black box
// 29.1.1 and 30.1.3; #430): selectorText keeps them as written, with the
// white space around them (`p /* c */ a`, `p/**/a`, `b /* c */`); one
// before the selector is left out, as the space before a rule is. They
// do not change what the rule matches (jsdom 30.1.2 matches no element
// with some of them, listed in docs/differences.md; 30.1.3 does).
import { parity } from './parity.js';

const SELECTORS = [
  'p /* c */ a',
  '/* x */p a/* y */',
  'p/**/a, b /* c */',
  ':is(p /* c */ a)',
  'p /* c */',
  'p/* c */a',
  'p /* c */ /* d */ a',
  '[a="/* x */"] /* y */ b',
  '/* x */ /* y */ p',
  'p   a  >  b',
];

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

for (const jsdom of [29, 30, '30.1.3', 31]) {
  parity(
    `comments in a style rule's selector (jsdom ${jsdom})`,
    (w) =>
      SELECTORS.map((selector) => {
        const rule = sheetOf(w, `${selector} { top: 0 }`).cssRules[0];
        return [selector, rule?.selectorText, rule?.cssText];
      }),
    { jsdom },
  );

  parity(
    `comments in a selector in a group rule and in insertRule() (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '@media print { p /* c */ a { top: 0 } }');
      sheet.insertRule('p /* c */ a, b /* d */ { top: 0 }');
      sheet.cssRules[1].insertRule('a /* e */ b { left: 0 }');
      return [...sheet.cssRules].map((r) => r.cssText);
    },
    { jsdom },
  );

  if (jsdom === 30) continue;
  parity(
    `a selector with comments matches as without them (jsdom ${jsdom})`,
    (w) => {
      w.document.body.innerHTML = '<p><a id="x"></a></p><b id="y"></b>';
      sheetOf(w, 'p /* c */ a { color: red } b /* c */ { color: blue } /* x */ p a { top: 1px }');
      const x = w.getComputedStyle(w.document.getElementById('x'));
      return [x.color, x.top, w.getComputedStyle(w.document.getElementById('y')).color];
    },
    { jsdom },
  );

  parity(
    `setting the selectorText of a rule read with comments (jsdom ${jsdom})`,
    (w) => {
      w.document.body.innerHTML = '<p><a id="x"></a></p><b id="y"></b>';
      const rule = sheetOf(w, 'p /* c */ a { color: red }').cssRules[0];
      rule.selectorText = 'b';
      const color = (id) => w.getComputedStyle(w.document.getElementById(id)).color;
      return [rule.selectorText, color('x'), color('y')];
    },
    { jsdom },
  );
}
