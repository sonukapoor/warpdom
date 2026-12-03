// Media queries as jsdom 29 and 30 read them (#394): measured black box
// against jsdom 29.1.1 and 30.1.3, which behave the same. A query is made
// of identifiers and parenthesized groups (a function or anything else
// at the top level makes it not all); one that starts with a group, or
// with not and a group, takes anything after it; otherwise an optional
// not or only, a media type (any identifier but not), then nothing, a
// group, or and with something after it. Commas split the list also
// inside parentheses. An @import drops its rule for an invalid query
// that does not start with a group (a later one: with a group or a
// function), and for an empty one; a last empty one is left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.js';
import { createWindow } from '../src/node.js';

const QUERIES = [
  'screen',
  'SCREEN',
  'screen and (color)',
  'screen and color',
  'screen and (color) and (width: 1px)',
  'screen and (color) or (width: 1px)',
  'screen or (color)',
  'screen (color)',
  'not screen',
  'not screen and (color)',
  'only screen and (color)',
  'not (color)',
  'not color',
  'not not (color)',
  '(color) and (width: 1px)',
  '(color) and width',
  '(color) and',
  '(color) or',
  '(color) or (width: 1px) and (x)',
  '(color) (width: 1px)',
  '(color) and not (width: 1px)',
  'and',
  'or',
  'not',
  'only',
  'layer',
  'not and',
  'not or',
  'only and',
  'screen and',
  'screen and and',
  'screen screen',
  'a b c',
  '-webkit-foo',
  '--x',
  '1px',
  '1',
  '#x',
  '"print"',
  'foo(1)',
  'foo()',
  '(foo(1))',
  '(color), foo(1)',
  'foo(1), screen',
  '(color) and foo(1)',
  'screen and foo(1)',
  '[x]',
  '(x]',
  'print !important',
  'print;',
  'print/**/',
  '(min-width: 100px)',
  '(100px < width)',
  '( color )',
  '(color)and(width: 1px)',
  'screen and(color)',
  'screen (color) and x',
  'screen (color) x',
  'screen and x y z',
  'screen and x 1px',
  'not only screen',
  'only only',
  'only not screen',
  'not only',
  '(color) x',
  '(color) 1px',
  '(color) "x"',
  '(color) #x',
  'screen and 1px',
  'screen and x(1)',
  'not (color) and (x)',
  'not (color) or x',
  'not (color) x',
  'screen and (color) foo(1)',
  'screen and (color) 1',
  '-webkit-x and y',
  '_x',
  'x_y-z',
  '\\61 b',
  'screen\\ x',
  '(color) and (foo(1))',
  '((color))',
  '(a) and ((b))',
  'screen and [x]',
  'screen, , print',
  'screen,print',
  ' screen , print ',
  'not screen, only print',
  'NOT SCREEN',
  'ONLY screen',
  'screen AND (COLOR)',
  'screen and NOT (color)',
  '(color) AND x',
  '(a: "x")',
  '(a: #fff)',
  '(a: 1px/2)',
  '(a: [x])',
  '(a: {x})',
  '(a: url(x))',
  '(a: url("x"))',
  '(a: !)',
  '(a: calc(1px))',
  '(a; b)',
  '(a, b)',
  '(a: 1px)) ',
  '((a)',
  'screen and (a: x(1))',
  '(a) and [b]',
  'x !',
  'x;y',
];

const IMPORTED = [
  // (not all with any white space; #395 review)
  'not  all',
  'not\tall',
  'NOT ALL',
  // (#366: supports() before layer, which is then media)
  'supports(display:block) layer(x) print',
  'supports(display:block) layer',
  'supports(display:block) layer(x)',
  'supports(display:block) layer print',
  'layer(x) supports(display:block) layer(y)',
  'supports(display:block) print, layer(x)',
  'layer(x) bogus(1)',
  'layer(x) print, bogus(1)',
  '(width: 1px',
  'print, (width: 1px',
  '(a: "x")',
  '(a: "x"), print',
  'print, (a: "x")',
  'screen, , print',
  'print,',
  'print,,',
  ', print',
  'not all',
  'not all, bogus(1)',
  '(foo(1))',
  'foo(1)',
  '"x"',
  '1px, print',
  'print, 1px',
  'print, 1px, screen',
  '[x]',
  '(x]',
  'print and',
  'print and, screen',
  '(a, b)',
  'print, bogus(1) x',
  'print, x bogus(1)',
  'print, x and',
  'print, x (y)',
  'print, x y',
  'print, and',
  'print, "x"',
  'print, [x]',
  'print, (x]',
  'print, x]',
  'print, x)',
  'x), print',
  'x(, print',
  'not, print',
  'print, not',
  '(a) b c, print',
  'print, (a) b c',
  'screen and color, print',
  'print, screen and color',
  'bogus(1) print',
  '1px',
  'not',
  'only',
  'x y',
  '(width: 1px) and bogus',
  'and',
  'screen, bogus(1)',
  'bogus(1), print',
  ',print',
  'layer',
  'print',
];

const quiet = (scenario) => (w) => {
  const original = console.error;
  console.error = () => {};
  try {
    return scenario(w);
  } finally {
    console.error = original;
  }
};

for (const jsdom of [29, 30]) {
  parity(
    `jsdom ${jsdom}: media queries in @media`,
    quiet((w) => {
      const d = w.document;
      return QUERIES.map((q) => {
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = `@media ${q} {}`;
        const rule = d.styleSheets[0].cssRules[0];
        return [q, rule ? rule.media.mediaText : null];
      });
    }),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: media queries in @import`,
    quiet((w) => {
      const d = w.document;
      return IMPORTED.map((q) => {
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = `@import "a.css" ${q};`;
        const rule = d.styleSheets[0].cssRules[0];
        return [q, rule ? rule.media.mediaText : null];
      });
    }),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: media queries in the mediaText setter`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@media print {}</style>';
      const { media } = d.styleSheets[0].cssRules[0];
      return QUERIES.map((q) => {
        media.mediaText = q;
        return [q, media.mediaText];
      });
    },
    { jsdom },
  );
}

// appendMedium() takes its whole argument as one query in jsdom 29 and 30:
// a, b and (a, b) append not all (#395 review).
for (const jsdom of [29, 30]) {
  parity(
    `jsdom ${jsdom}: appendMedium() with a comma`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@media screen {}</style>';
      const { media } = d.styleSheets[0].cssRules[0];
      const out = [];
      for (const medium of ['(a, b)', '(color)', 'a, b', 'a,', 'print']) {
        media.appendMedium(medium);
        out.push(media.mediaText);
      }
      return out;
    },
    { jsdom },
  );
}

// Deeply nested media text is read without the call stack (#395 review).
// (jsdom's own reading recurses: from a depth that depends on its stack,
// about 1,400 in 29 and over 2,000 in 30, it gives not all; not modeled.)
test('jsdom 30 profile: deeply nested media text does not exhaust the stack', () => {
  const d = createWindow({ jsdom: '30.1.3' }).document;
  d.head.innerHTML = '<style>@media screen {}</style>';
  const { media } = d.styleSheets[0].cssRules[0];
  const text = `${'('.repeat(100000)}a${')'.repeat(100000)}`;
  media.mediaText = text;
  assert.equal(media.mediaText, text);
});
