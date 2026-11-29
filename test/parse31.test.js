// jsdom 31's declaration lists (parse31.js), checked against jsdom 31.0.1:
// CSS Syntax 3's tokens and "parse a list of declarations" for the style
// attribute, cssText, setProperty() and a style sheet's rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.js';
import { createWindow } from '../src/node.js';

// Each text as a style attribute, then as cssText: the block's cssText and
// its property names.
const attribute = (texts) => (w) => {
  const e = w.document.createElement('div');
  return texts.map((text) => {
    e.setAttribute('style', text);
    const fromAttribute = [e.style.cssText, Array.from(e.style).join(' ')];
    e.removeAttribute('style');
    e.style.cssText = text;
    return [text, ...fromAttribute, e.style.cssText];
  });
};

// Each [name, value] set through setProperty(): the block's cssText and the
// value read back.
const set = (pairs) => (w) => {
  const e = w.document.createElement('div');
  return pairs.map(([name, value]) => {
    e.removeAttribute('style');
    e.style.setProperty(name, value);
    return [name, value, e.style.cssText, e.style.getPropertyValue(name)];
  });
};

parity(
  'jsdom 31: bad strings and bad urls in a declaration list',
  attribute([
    '--x: url("c\nx.png"); width: 1px',
    'width: 1px; content: "a\nb"; color: red',
    'width: 1px; background-image: url(a b.png); color: red',
    'width: 1px; --x: url(a b.png); color: red',
    'width: 1px; background-image: url(a"b.png); color: red',
    'width: 1px; background-image: url(a(b.png); color: red',
    'background-image: u\\72l(a b.png); left: 1px',
    'background: URL(a.png); left: 1px',
    'font-family: "a\\"b"; left: 1px',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: priorities and a ! in a declaration list',
  attribute([
    'color: red !b; left: 1px',
    'color: red !important!important; left: 1px',
    'color: var(--c) !important !important; left: 1px',
    'color: red ! IMPORTANT; left: 1px',
    'color: red !important x; left: 1px',
    'color: var(--c) !foo; left: 1px',
    '--x: a !b; left: 1px',
    '--x: a ! b; left: 1px',
    '--x: [a !b]; left: 1px',
    '--x: {a !b}; left: 1px',
    'color: var(--c, (a !b)); left: 1px',
    'color: var(--c, a !b); left: 1px',
    '--x: var(--c, a !b); left: 1px',
    'color: var(--c) [a !b]; left: 1px',
    'color: var(--c, a !important); left: 1px',
    'margin: 1px; margin-top: 2px !important',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: comments, empty values and names in a declaration list',
  attribute([
    'color: /*a*/red/*b*/; left: 1px',
    'margin: 1px/**/2px',
    'font-family: a/**/b',
    '--x: /*a*/ a  b /*b*/; left: 1px',
    '--x: a/**/b',
    '--x:;color:red',
    '--x:   ;color:red',
    'color: red; /* left: 1px',
    '--\\61 b: 1; width: 1px',
    'COLOR: red',
    'color : red',
    'col or: red; left: 1px',
    'color: red;;; left: 1px',
    '@media x { color: red }; left: 1px',
    '{ a } left: 1px; color: red',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: blocks in a declaration list',
  attribute([
    'color: red; --v: (a; b]; c); left: 1px',
    'color: red; --v: [a; left: 1px',
    '--v: [a; !important',
    '--v: (a !important',
    '--v: "a  b',
    '--v: a  "b',
    'background-image: var(--a',
    'background-image: var(--a) (',
    'background-image: var(--a))',
    'background-image: var(--a) ]',
    'background-image: VAR(--a); top: 1px',
    'background-image: vAr(--a) red',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: escapes in names of a value',
  attribute([
    'color: \\72 ed',
    'color: r\\65 d',
    'width: 1p\\78',
    'width: 1\\65 m',
    'width: 1\\45 M',
    'width: 2px; width: 1\\65+3px',
    'width: 2px; width: 1\\65 +3px',
    'margin: 1\\65 m +3px',
    'display: \\62 lock',
    'font-family: \\61 b',
    'content: "\\61 b"',
    'background-image: url(\\61 .png)',
    '--x: \\61 b',
    'width: \\31 0px',
    'width: c\\61lc(1px + 2px)',
    'width: 1\\65 3px',
    'margin: -\\31 px',
    'color: \\#fff',
    'color: #\\66 ff',
    'width: 1.5e3px; height: -.5em; opacity: +1',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: values given to setProperty()',
  set([
    ['color', '"bad\n/**/; color: blue'],
    ['color', 'red; color: blue'],
    ['color', 'red /* c */'],
    ['color', 'red !important'],
    ['color', '\\72 ed'],
    ['width', '1\\65+3px'],
    ['margin', '1px/**/2px'],
    ['content', '"a;b"'],
    ['background', 'NONE /**/'],
    ['background-image', 'var(--a) )'],
    ['background-image', 'var(--a'],
    ['background-image', 'var(--a) ('],
    ['background-image', 'var(--a, url(v-a b.png))'],
    ['background-image', 'url(var(--a)n-.png)'],
    ['background-image', 'VAR(--a)'],
    ['font-family', 'a\\31\r\nb'],
    ['--x', '/*a*/ a  b /*b*/'],
    ['--x', 'a; b'],
    ['--x', '(a; b)'],
    ['--x', ' '],
    ['--x', '(a'],
    ['--x', '"a'],
    ['--x', 'a /*b'],
    ['--x', 'a /*/'],
    ['--x', '(a /*b'],
    ['--v', '[a; !important'],
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: an empty custom property read and written',
  (w) => {
    const s = w.document.createElement('div').style;
    const out = [];
    s.cssText = '--x:;';
    out.push(s.cssText, JSON.stringify(s.getPropertyValue('--x')));
    s.cssText = s.cssText;
    out.push(s.cssText);
    s.setProperty('--x', ' ');
    out.push(s.cssText);
    s.cssText = s.cssText;
    out.push(s.cssText);
    return out;
  },
  { jsdom: 31 },
);

parity(
  'jsdom 31: declaration lists in a style sheet',
  (w) => {
    const sheet = w.document.createElement('style');
    // (a bad string, a bad url, a closer of nothing or a block left open
    // in a rule: the rule as here, but jsdom 31 also logs that it could
    // not parse the sheet, which warpdom does not; PLAN.md)
    sheet.textContent = [
      '.b { color: red !b; left: 1px }',
      '.e { color: \\72 ed; --\\61 b: 1 }',
      '.f { margin: 1px/**/2px; --x: /*a*/ a  b /*b*/ }',
    ].join('\n');
    w.document.head.append(sheet);
    return Array.from(sheet.sheet.cssRules, (rule) => rule.cssText);
  },
  { jsdom: 31 },
);

// Many tokens (more than the arrays start with) and deep blocks parse in
// linear time.
test('jsdom 31: long and deeply nested declaration lists', () => {
  const w = createWindow({ jsdom: '31.0.1' });
  const e = w.document.createElement('div');
  const many = Array.from({ length: 3000 }, (_, i) => `--v${i}: a b c`).join('; ');
  const deep = `--d: ${'('.repeat(5000)}a${')'.repeat(5000)}; width: 1px`;
  const start = performance.now();
  e.setAttribute('style', many);
  assert.equal(e.style.length, 3000);
  assert.equal(e.style.getPropertyValue('--v2999'), 'a b c');
  e.setAttribute('style', deep);
  assert.equal(e.style.width, '1px');
  assert.equal(e.style.getPropertyValue('--d').length, 10001);
  e.setAttribute('style', `--o: ${'['.repeat(5000)}`);
  assert.equal(e.style.getPropertyValue('--o').length, 10000);
  assert.ok(performance.now() - start < 2000);
});

// #327 review: an unknown property with VAR(), an empty custom property
// after an important one, an at-rule ending at its block, a run of
// comments.
parity(
  'jsdom 31: review cases of declaration lists',
  attribute([
    'not-a-property: VAR(--x); left: 1px',
    'background-image: VAR(--a); top: 1px',
    '--x: red !important; --x:;',
    '--x:; --x: red',
    '@unknown {} color: red; width: 1px',
    '@media x { color: red } left: 1px; color: blue',
    '@unknown; color: red',
    '@x (a; b) { c } color: red',
    '@x [a { b } ] color: red; left: 1px',
    'margin: 1px/**//**/2px',
    'margin: 1px/**/ /**/2px',
    'color: /**//**/red',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: review cases of setProperty() values',
  set([
    ['not-a-property', 'VAR(--x)'],
    ['margin', '1px/**//**/2px'],
  ]),
  { jsdom: 31 },
);

// Many short declarations parse in linear time (no search to the end of
// the text per name).
test('jsdom 31: many short declarations', () => {
  const w = createWindow({ jsdom: '31.0.1' });
  const e = w.document.createElement('div');
  const text = Array.from({ length: 20000 }, (_, i) => `--v${i}: a`).join(';');
  const start = performance.now();
  e.setAttribute('style', text);
  assert.equal(e.style.length, 20000);
  assert.ok(performance.now() - start < 2000);
});

// #327 review, second round: custom property names serialized as
// identifiers, an unquoted url(), a string ending in a backslash and a
// comment closed at the end, non-printables in url(), an escaped CRLF in
// a string, \- in a value.
parity(
  'jsdom 31: names, closing and escapes read again',
  (w) => {
    const s = w.document.createElement('div').style;
    const again = (text) => {
      s.cssText = text;
      const first = s.cssText;
      s.cssText = s.cssText;
      return [text, first, s.cssText];
    };
    const out = [
      again('--a\\3a b: red; left: 1px'),
      again('--\\31 a: 1'),
      again('--\\-: 1'),
      again('--a\\ b: 1'),
      again('--x: url(a.png'),
      again('background-image: url(a.png'),
      again('--x: "a\\'),
      again('--x: "a\\\\'),
      again('--x: url(a\u0001b); left: 1px'),
      again('background-image: url(a\u0001b); left: 1px'),
      again('font-family: \\-'),
      again('font-family: \\-a'),
    ];
    s.cssText = '';
    s.setProperty('--x', 'url(a.png');
    s.setProperty('color', 'red');
    s.setProperty('--y', '"a\\');
    s.setProperty('font-family', '\\-');
    out.push(s.cssText);
    s.cssText = '';
    s.content = '"a\\\r\nb"';
    out.push(s.cssText);
    return out;
  },
  { jsdom: 31 },
);

// #327 review, closer look: whitespace and comments at the end of a block
// left open are the block's, a backslash at the very end is an escape for
// U+FFFD.
parity(
  'jsdom 31: the end of a value left open',
  attribute([
    '--x: (a ',
    '--x: (a  /*c*/  ',
    '--x: (a /* b',
    '--x: [a /**/',
    '--x: (a\\',
    '--x: a\\',
    '--x: a \\',
    '--x: "a" \\',
    '--x: url(a\\',
    'font-family: a\\',
    'font-family: a \\',
    'font-family: \\e9 t\\e9',
    'background-image: var(--a ',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: a custom property set with a block left open',
  set([
    ['--x', '(a '],
    ['--x', '(a /* b'],
    ['--x', 'a\\'],
    ['--x', '"a  '],
    ['--x', 'a /* b  '],
    ['--x', '  a  '],
  ]),
  { jsdom: 31 },
);

// #327 review: comments in a value with var(), and a comment left open
// where comments are not kept.
parity(
  'jsdom 31: comments in a value with var()',
  attribute([
    'background-image: var(--a /*b',
    'color: var(--a /*b*/ c)',
    'color: var(--a/*b*/c)',
    'color: var(--a) /*b*/ c',
    'color: var(--a /*b*/)',
    'color: var(--a)/*b*/ red',
    'color: var(--a) /*b*/',
    'color: var(--a)/*x*/',
    'color: /*a*/var(--a)',
    'color: var(--a, /*b',
    'margin: calc(1px /*b',
    'margin: 1px /*b',
  ]),
  { jsdom: 31 },
);

parity(
  'jsdom 31: comments in a value with var() set by a script',
  (w) => {
    const s = w.document.createElement('div').style;
    s.setProperty('background-image', 'var(--a /*b');
    s.setProperty('color', 'var(--a) /*x*/');
    const set = s.cssText;
    s.cssText = '';
    s.color = 'var(--a)/*x*/';
    return [set, s.cssText];
  },
  { jsdom: 31 },
);

// Escaped url names (#358): jsdom 31's tokenizer reads u\72l(, U\52L( and
// \75rl( as url(, so an unquoted one is one token in a sheet (its
// brackets, braces and ; are no blocks or separators) and a value has a
// url; a custom property keeps it as written; xu\72l( is no url.
const ESCAPED_URL_SHEETS = [
  'p { --x: u\\72l(a[b.png) } q { color: red }',
  'p { background: u\\72l(a{b.png) } q { color: red }',
  'p { background: U\\52L(a}b.png) } q { color: red }',
  'p { background: \\75rl(a;b.png) } q { color: red }',
  'p { background: u\\72 l(a{b.png) } q { color: red }',
  'p { background: \\75\\72\\6c(a{b.png) } q { color: red }',
  'p { background: xu\\72l(a.png) } q { color: red }',
  'p { background: u\\72l( "a{b.png") } q { color: red }',
  'p { background: u\\72l(a\\)b{.png) } q { color: red }',
  '@media print { p { background: u\\72l(a}b.png) } } q { color: red }',
  '@function --f(--a: u\\72l(a[b.png)) {} q { color: red }',
  'p { list-style-image: u\\72l(a.png); cursor: u\\72l(a.png), auto; content: u\\72l(a.png) }',
  'p { border-image: u\\72l(a.png) 30; mask-image: u\\72l(a.png); background: image-set(u\\72l(a.png) 1x) }',
  '@font-face { src: u\\72l(a.woff) }',
  '@import u\\72l(x.css) print;',
  '@import u\\72l("x.css") print;',
  '@import u\\72l( "x.css");',
  '@import xu\\72l(x.css);',
  '@import "u\\72l(x.css)";',
  '@import "a\\62.css";',
  '@namespace a u\\72l(x);',
  '@namespace u\\72l("x");',
  // (#365 review: six-digit escapes ended by CR LF, a url inside the 128
  // depth guard, a margin rule after one in @page, comments inside one)
  'p { --x: \\000075\r\n\\000072\r\n\\00006c\r\n(a[b.png) } q { color: red }',
  `p { --x: u\\72l(a${'['.repeat(130)}.png) } q { color: red }`,
  '@page { background-image: u\\72l(a[b.png); @top-left { color: red } } q { color: red }',
  '@import u\\72l(a/*x*/b.css); q { color: red }',
  '@import u\\72l(a/*b.css); q { color: red }',
  '@namespace u\\72l(a/*x*/b); q { color: red }',
  // (an escaped ) or quote does not end an @import or @namespace url)
  '@import u\\72l(a\\)b.css) print; q { color: red }',
  '@import url(a\\)b.css) print; q { color: red }',
  '@import u\\72l("a\\")b.css") print; q { color: red }',
  '@import "a\\"b.css" print; q { color: red }',
  '@import url(a\\62 .css) print; q { color: red }',
  '@import u\\72l(a\\62\r\n.css) print; q { color: red }',
  '@namespace p url(a\\62 c); q { color: red }',
  '@namespace u\\72l(a\\)b); q { color: red }',
  '@namespace p "a\\62"; q { color: red }',
  '@namespace p url( "a\\"b" ); q { color: red }',
];
parity(
  'jsdom 31: escaped url names in a sheet, a value and @import or @namespace',
  (w) => {
    const d = w.document;
    const sheets = ESCAPED_URL_SHEETS.map((text) => {
      d.head.innerHTML = `<style>${text}</style>`;
      return [text, [...d.styleSheets[0].cssRules].map((r) => [r.cssText, r.href, r.media?.mediaText, r.namespaceURI])];
    });
    const e = d.createElement('p');
    const values = ['u\\72l(a.png)', 'u\\72l(a{b.png)', 'u\\72l(a;b.png)', 'U\\52L(a b)', 'u\\72l(a\\)b.png)'].map(
      (v) => {
        e.style.cssText = '';
        e.style.background = v;
        const set = e.style.background;
        e.style.cssText = `background: ${v}; --y: ${v}; color: red`;
        return [v, set, e.style.cssText];
      },
    );
    return { sheets, values };
  },
  { jsdom: 31 },
);

// (jsdom 31 drops these and logs "Could not parse CSS stylesheet", which
// warpdom does not log)
test('jsdom 31: white space inside an unquoted @import or @namespace url drops the rule', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  for (const text of ['@import url(a b) print; q { color: red }', '@namespace url(a b); q { color: red }']) {
    d.head.innerHTML = `<style>${text}</style>`;
    assert.deepEqual(
      [...d.styleSheets[0].cssRules].map((r) => r.cssText),
      ['q { color: red; }'],
    );
  }
});

// (#365 review: a run of hex escapes in a malformed url or layer name
// has one reading, so a failed match does not backtrack through 2^n)
test('jsdom 31: a malformed url or layer name with many escapes fails fast', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  const run = '\\61'.repeat(40);
  for (const text of [
    `@namespace url(${run}' x); q {}`,
    `@import url(${run}' x); q {}`,
    `@layer a${run}'; q {}`,
    `@layer a${run}' {} q {}`,
  ]) {
    const start = performance.now();
    d.head.innerHTML = `<style>${text}</style>`;
    assert.ok(d.styleSheets[0].cssRules.length >= 0);
    assert.ok(performance.now() - start < 2000);
  }
});

test('jsdom 31: escaped url names are found in linear time', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  for (const text of [
    `p { --x: ${'u\\72 '.repeat(20000)}(a) } q {}`,
    `p { --x: ${'(\\72'.repeat(20000)} } q {}`,
    `p { background: ${'u\\72l(a) '.repeat(20000)} } q {}`,
  ]) {
    const start = performance.now();
    d.head.innerHTML = `<style>${text}</style>`;
    // (the sheet is parsed when it is first read; an unclosed ( has no rules)
    assert.ok(d.styleSheets[0].cssRules.length >= 0);
    assert.ok(performance.now() - start < 2000);
  }
});
