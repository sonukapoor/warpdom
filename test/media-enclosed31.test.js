// General enclosed text in media queries, and numbers in text written from
// tokens, as jsdom 31 writes them (#366): measured black box against jsdom
// 31.0.1. Text that is no media feature is written from its tokens:
// comments dropped, white space runs as one space and none just inside
// brackets, names and urls from what they read, numbers as JavaScript
// numbers of six significant digits, units lowercased.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const L = String.raw;

const QUERIES = [
  '(x:URL( a ))',
  L`(x:a\31 )`,
  '(x:url(/*))',
  L`(x:u\72l(/*)), screen`,
  L`(x:u\72l(/*)) , screen`,
  'url(a), print',
  L`u\72l(a), print`,
  'URL(a)',
  'not url(a)',
  'url("a"), print',
  '(x:URL("a"))',
  '(x:Url( "a" ))',
  L`(x:U\52 L("a"))`,
  'URL("a")',
  '(x:FOO(a))',
  '(x:VAR(--a))',
  '(x:#URL(a))',
  '(x:@URL("a"))',
  '(x:a/**/b)',
  '(x:a/*,*/b), print',
  'foo( a/**/b )',
  L`f\6f o(a)`,
  'screen and (x:a/**/b), print',
  'not (x:a/**/b)',
  '((x:a/**/b) and (color))',
  '(x:a ( b ) [ c ] { d })',
  '(x:url( "a" ))',
  L`(x:a\0)`,
  L`(x:\41 B)`,
  L`(x:\2d -a)`,
  L`(x:u\72l(a))`,
  L`(x:#a\31 )`,
  L`(x:1px\31 )`,
  L`(x:@a\31 b)`,
  '(--x:a/**/b)',
  '(width:/**/1px)',
  '(x:a  /**/  b)',
  // numbers
  '(x:1E3)',
  '(x:1URL(a))',
  '(x:1.50)',
  '(x:+1)',
  '(x:1e-3px)',
  '(x:.5)',
  '(x:01)',
  '(x:1.0e2%)',
  '(x:-0)',
  '(x:1e400)',
  '(x:-1e400)',
  '(x:0.1e-5)',
  '(x:1E3a)',
  '(x:a1E3)',
  '(x:#1E3)',
  '(x:#-1E3)',
  L`(x:#\31 a)`,
  // (a hash whose name is no identifier: its name as it reads; #369 review)
  L`(x:#1\31 1E3)`,
  L`(x:#1\31  b)`,
  L`(x:#1\.a)`,
  L`(x:#1\20 a)`,
  L`(x:#1\e9 )`,
  L`(x:#-\31 a)`,
  L`(x:#1\"ab)`,
  L`(x:#1\'a)`,
  '(x:#1 "a\tb")',
  '(x:#-1)',
  '(x:#--1)',
  '(x:1e)',
  '(x:1e+)',
  '(x:1.e2)',
  '(x:12345678901234567890)',
  '(x:1.23456789012)',
  '(x:2147483648)',
  '(x:1e21)',
  '(x:1e-7)',
  '(x:1px1E3)',
  L`(x:1\45 3)`,
  L`(x:1\31 a)`,
  L`(x:1\%)`,
  L`(x:1PX\31 )`,
  '(x:1--A)',
  '(x:+-1)',
  '(x:url(1E3) "1E3")',
  'foo(1.50PX)',
];

parity(
  'jsdom 31: general enclosed text in @media, @import and MediaList',
  (w) => {
    const d = w.document;
    return QUERIES.map((q) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@import url(a.css) ${q}; @media ${q} { p { color: red } }`;
      const rules = [...d.styleSheets[0].cssRules];
      const list = rules[1].media;
      list.mediaText = q;
      const set = list.mediaText;
      // (appended to a list without it, so it is added: a list of two
      // queries would append nothing; #369 review)
      list.mediaText = 'tv';
      list.appendMedium(q);
      return [q, rules.map((r) => r.cssText), set, list.mediaText];
    });
  },
  { jsdom: 31 },
);

// (a quote in a comment starts no string, and an unquoted url() is one
// token, where a url( with escapes in its name is read; #369 review)
parity(
  'jsdom 31: comments around url( in mediaText',
  (w) => {
    const d = w.document;
    d.head.innerHTML = '<style>@media print { p {} }</style>';
    const list = d.styleSheets[0].cssRules[0].media;
    return [
      L`/*"*/ (x:u\72l(/*)), screen`,
      L`/* " */ (x:"U\52 L(a)")`,
      L`/*'*/ (x:u\72l(a)), print`,
      L`(x:url(/*)), (x:u\72l(a))`,
      L`(x:url("/*")), (x:u\72l(a))`,
      L`/*"*/ screen, print`,
    ].map((t) => {
      list.mediaText = t;
      return [t, list.mediaText];
    });
  },
  { jsdom: 31 },
);

// (an @import's media from its text with their comments, after a layer or
// supports() with comments of their own; #369 review)
parity(
  'jsdom 31: comments in @import media',
  (w) => {
    const d = w.document;
    return [
      '"a.css" layer(a/**/.b) screen',
      '"a.css" layer(a/**/.b)',
      '"a.css" (x:a/**/b)/**/',
      '"a.css" /**/(x:a/**/b)',
      'url(a.css) supports(color:red)/**/(x:a/**/b) /**/ ',
      '"a.css" layer(x)/**/supports(color:red)/**/(x:a/**/b)',
      L`url(a.css) (x:u\72l(a)/**/b)`,
      'url(a/**/.css) (x:a/**/b)',
      'url(a.css) layer /**/ print/**/',
      '"a.css" supports(/**/color:red) (x:a/**/b)',
      '"a.css"/**/layer/**/(x:a/**/b)',
      '"a.css" layer(a/**/.b) (x:a/**/b)',
      L`"a.css" (x:a/**/b u\72l(c))`,
      L`"a.css" (x:u\72l(/*)), screen`,
      'url("a)b.css") (x:a/**/b)',
    ].map((p) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@import ${p};`;
      return [p, d.styleSheets[0].cssRules[0]?.cssText];
    });
  },
  { jsdom: 31 },
);

// (a comment ends a token: one inside a feature's value makes general
// enclosed text, which matches nothing; one between tokens does not; #369
// review)
parity(
  'jsdom 31: comments in media features, text and matches',
  (w) => {
    const d = w.document;
    const queries = [
      '(min-width: 1px)',
      '(min-width: 1/**/px)',
      '(min-width:1/**/px)',
      '(min-width:/**/1px)',
      '(min-width:1/**/00px)',
      '(min-width:1/**/.5px)',
      '(min-width:1/**/e3px)',
      '(min-width:1.5/**/px)',
      '(orientation: landscape)',
      '(orientation: land/**/scape)',
      L`(orient\61 tion: landscape)`,
      L`(orient\61 /**/tion: landscape)`,
      '((min-width:/**/1px) and (orientation: landscape))',
      '/**/',
      '/**/ , print',
    ];
    d.head.innerHTML = `<style>${queries.map((q) => `@media ${q} { p { color: red } }`).join('')}</style>`;
    return [...d.styleSheets[0].cssRules].map((r, i) => [queries[i], r.media.mediaText, r.media.length, r.matches]);
  },
  { jsdom: 31 },
);

// (a container query's general enclosed text is kept as written, its
// comments and white space too; comments elsewhere separate tokens)
const CONTAINERS = [
  '(x:1E3)',
  '(x:URL( a ))',
  '(x:1.50PX)',
  '(x:a/**/b)',
  '( x:a )',
  L`(x:a\31 )`,
  'a/**/(x:a/**/b)',
  'a (x:a /**/ b)',
  '(x:a/**/b) and (y:c)',
  'not (x:a/**/b)',
  '((x:a/**/b))',
  '(width/**/>/**/1px)',
  'foo( a/**/b )',
  '(x:url(/*))',
  'style(--x:/**/a)',
  'a (x:a), b (y:/**/b)',
  '/**/a/**/ , /**/b/**/(x:/**/c)',
  'style(--x:"a/**/") and (x:a/**/b)',
  'a (x:a/**/b) and style(--y: 1/**/)',
  '(x:"a,b"/**/)',
  L`(x:a\,b), (y)`,
  '(x:a\tb)',
  'a/**/b',
  // (a comment in a feature's value: general enclosed, as written)
  '(min-width: 1/**/px)',
  '(width > 1/**/px)',
  'a (orient/**/ation: landscape)',
  '(inline/**/-size > 1px)',
  L`(x:#1\31 1E3)`,
  // (a comment inside a style() value is kept, those around it are not;
  // #377 review)
  'style(--x:a/**/b)',
  'style(--x: a /**/ b)',
  'n style(--x:a/**/  b) and style(--y:/**/c)',
  'style(/**/--x/**/: a/**/b/**/)',
  'style(--x: a/**/(b)), b style(--y:c/**/d)',
  'style(color: red/**/blue)',
  'style(width: calc(1px/**/+ 2px)) and (x:a/**/b)',
  // (an escaped space at the end stays; #377 review)
  L`style(--x:a\ )`,
  L`style(--x:a\  /**/)`,
  L`style(--x\ )`,
  L`style(--x:a\\ )`,
];

parity(
  'jsdom 31: container query text as written',
  (w) => {
    const d = w.document;
    return CONTAINERS.map((q) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@container ${q} { p { color: red } }`;
      const sheet = d.styleSheets[0];
      const rule = sheet.cssRules[0];
      const read = rule && [rule.cssText, rule.conditionText, rule.containerName, rule.containerQuery];
      let inserted;
      try {
        sheet.insertRule(`@container ${q} { q {} }`, 0);
        inserted = sheet.cssRules[0].cssText;
      } catch (error) {
        inserted = error.name;
      }
      return [q, read, inserted];
    });
  },
  { jsdom: 31 },
);

// (jsdom logs a parse error for a bad url, so no parity test)
test('jsdom 31: a bad url in a container query drops the rule', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = '@container (x:url(a b)) { p { color: red } } q {}';
  assert.deepEqual(
    [...d.styleSheets[0].cssRules].map((r) => r.cssText),
    ['q { }'],
  );
});

parity(
  'jsdom 31: numbers in @supports conditions written from tokens',
  (w) => {
    const d = w.document;
    return [
      '(x:1E3)',
      '(color:1E3)',
      'foo(1.50PX)',
      L`(x:#1E3 1\31 a 1e-0 1.e2)`,
      '(--x:1E3)',
      '(width:1E3px)',
      'not (x:+1)',
      '(x:1e1000) or (y:01)',
      'selector(a:nth-child(+2N+1E3))',
    ].map((c) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@supports ${c} { p { color: red } }`;
      const rule = d.styleSheets[0].cssRules[0];
      return [c, rule?.cssText, rule?.conditionText];
    });
  },
  { jsdom: 31 },
);

// (jsdom logs a parse error for a bad url, so no parity test)
test('jsdom 31: a bad url in a media query is not all', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = '@media (x:url(a b)), print { p { color: red } }';
  assert.equal(d.styleSheets[0].cssRules[0].media.mediaText, 'not all, print');
});
