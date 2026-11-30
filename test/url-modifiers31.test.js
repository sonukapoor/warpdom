// url() modifiers in @import and @namespace, as jsdom 31 reads them
// (#366): measured black box against jsdom 31.0.1. After a url()'s string,
// identifiers and functions (CSS Values: url( <string> <url-modifier>* ))
// are read and left out; anything else drops the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const L = String.raw;

const KEPT = [
  'url("a.css"x) print',
  'url("a.css"x)',
  'url("a.css" x) print',
  'url("a.css"x y) print',
  'url("a.css"x x x) print',
  'url("a.css"x(b)) print',
  'url("a.css"x(1 2)) print',
  'url("a.css"x()) print',
  'url("a.css"x("a")) print',
  'url("a.css"x((b))) print',
  'url("a.css"x(url(b))) print',
  'url("a.css"x(url(b[))) print',
  'url("a.css"x(url(b]))) print',
  L`url("a.css"x(u\72l(b[))) print`,
  'url("a.css"x(URL(b{))) print',
  'url("a.css"x(")")) print',
  'url("a.css"x(;)) print',
  'url("a.css"x({})) print',
  'url("a.css"X(a)) print',
  'url( "a.css" x ) print',
  'url("a.css"/**/x) print',
  'URL("a.css"x) print',
  'URL("a.css") print',
  'URL(a.css) print',
  'Url("a.css" x)',
  L`u\72l("a.css"x) print`,
  "url('a.css'-x) print",
  'url("a.css"--x) print',
  L`url("a.css"\61) print`,
  'url("a.css"é) print',
  L`url("a.css"x\(a) print`,
  'url("a.css"x) layer(a) supports(color:red) print',
];

parity(
  'jsdom 31: url() modifiers in @import and @namespace',
  (w) => {
    const d = w.document;
    const read = (text) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = text;
      return [...d.styleSheets[0].cssRules].map((r) => [r.cssText, r.href, r.namespaceURI, r.prefix]);
    };
    return [
      ...KEPT.map((p) => [p, read(`@import ${p}; p {}`)]),
      ...[
        'url("a"x)',
        'URL("a")',
        'uRl(a)',
        'url("a"x(1))',
        'p url("a"x)',
        'p url("a" x y(z))',
        'url("a"x(url(b[)))',
      ].map((p) => [p, read(`@namespace ${p}; p {}`)]),
    ];
  },
  { jsdom: 31 },
);

// (jsdom logs a parse error for each, so no parity test)
test("jsdom 31: anything but identifiers and functions after a url()'s string drops the rule", () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  for (const after of [
    'x,',
    'x:',
    '#x',
    '.x',
    'x 1',
    '1',
    '%',
    '!',
    'x/y',
    '+',
    'x"b"',
    '"b"',
    'url(b)',
    '(b)',
    'x [b]',
    'x{}',
    '@x',
    '1px',
  ]) {
    for (const rule of [`@import url("a.css"${after}) print;`, `@namespace url("a"${after});`]) {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `${rule} q {}`;
      assert.deepEqual(
        [...d.styleSheets[0].cssRules].map((r) => r.cssText),
        ['q { }'],
        rule,
      );
    }
  }
});
