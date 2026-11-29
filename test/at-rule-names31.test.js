// At-rule names in the jsdom 31 profile, as jsdom 31 reads and writes
// them (#366): measured black box against jsdom 31.0.1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.js';
import { createWindow } from '../src/node.js';

const L = String.raw;

// (a keyframes name is an identifier or a string, read: "a b" is a\ b,
// \61 b is ab; an identifier that is a CSS-wide keyword, default or none,
// is not valid, nor an empty string; a string that is one stays one)
const KEYFRAMES_NAMES = [
  '"a b"',
  '"a"',
  "'x'",
  '"1a"',
  '""',
  '"-"',
  '"--x"',
  '"-a"',
  '"é"',
  L`"a\"b"`,
  `'a"b'`,
  L`"a\62 c"`,
  '"a\\\nb"',
  '"a\\\r\nb"',
  '"a\\\rb"',
  '"a\\\fb"',
  L`"a\n"`,
  '"none"',
  '"NONE"',
  '"initial"',
  '"inherit"',
  '"unset"',
  '"default"',
  '"revert"',
  '"revert-layer"',
  '"auto"',
  'none',
  'NONE',
  'initial',
  'inherit',
  'unset',
  'Default',
  'revert',
  'revert-layer',
  L`\6e one`,
  'auto',
  L`\61 b`,
  L`\31 a`,
  L`x\ `,
  L`a\ b`,
  L`a\,b`,
  '1a',
  '-1a',
  '-',
  '--',
  '"a" b',
  'a "b"',
  '"a b"/**/',
  '/**/"a b"',
];

parity(
  'jsdom 31: @keyframes names read from a sheet',
  (w) => {
    const d = w.document;
    return KEYFRAMES_NAMES.flatMap((n) =>
      ['keyframes', '-webkit-keyframes'].map((at) => {
        // (textContent: the HTML parser would turn a CR LF into a LF)
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = `@${at} ${n} { from { color: red } } p {}`;
        return [at, n, [...d.styleSheets[0].cssRules].map((r) => [r.cssText, r.name])];
      }),
    );
  },
  { jsdom: 31 },
);

// (a layer name's parts are identifiers, read and written as identifiers:
// \61 b is ab, a\2e b is a\.b; a CSS-wide keyword part (case-sensitive),
// a part that is no identifier and an empty name drop the rule)
const LAYER_PRELUDES = [
  L`\61 b`,
  L`\61 b, c\2e d`,
  L`a\.b`,
  L`a\.b.c`,
  L`a\2e b.c`,
  L`\31 a`,
  L`\2d a`,
  L`a\ b`,
  L`x\ `,
  L`a\,b`,
  L`é\0`,
  '1a',
  '-1a',
  '-',
  '--',
  'a.1b',
  'initial',
  'INITIAL',
  'inherit',
  'unset',
  'revert',
  'revert-layer',
  'a.revert',
  L`\69 nitial`,
  'default',
  'none',
  'auto',
  '',
  'a, , b',
  'a,',
  ', a',
  'a , b',
  'a.b.c, d',
  'a.',
  '.a',
  'a..b',
];

parity(
  'jsdom 31: @layer names read from a sheet',
  (w) => {
    const d = w.document;
    return LAYER_PRELUDES.flatMap((n) =>
      [';', ' { p {} }'].map((end) => {
        d.head.innerHTML = `<style>@layer ${n}${end} q {}</style>`;
        return [n, end, [...d.styleSheets[0].cssRules].map((r) => [r.cssText, r.name, r.nameList && [...r.nameList]])];
      }),
    );
  },
  { jsdom: 31 },
);

// (from jsdom 27.1.0: @layer {, one space; warpdom wrote two)
for (const jsdom of [27, 28, 29, 30, 31])
  parity(
    `jsdom ${jsdom}: an anonymous @layer block`,
    (w) => {
      w.document.head.innerHTML = '<style>@layer { p {} }</style>';
      return w.document.styleSheets[0].cssRules[0].cssText;
    },
    { jsdom },
  );

// (a media type, a page name and pseudo-classes are read and written as
// identifiers: x\  and \31 a stay escaped, \61 b is ab, a\,b is one name)
const MEDIA_PRELUDES = [
  L`x\ `,
  L`\70 rint`,
  L`a\,b`,
  L`\31 a`,
  L`x\ , print`,
  L`not\ all`,
  'PRINT',
  L`only \61 b and (color)`,
  L`not \2d a`,
  'é',
  '--',
  '--a and (color)',
  'not --',
  '-',
];
const PAGE_SELECTORS = [
  L`x\ `,
  L`\61 b`,
  L`a\,b`,
  L`\31 a`,
  L`\61 b:first`,
  L`a:\66 irst`,
  L`a\:b`,
  '1a',
  L`x\ :first`,
  '--',
  '-',
  ':FIRST',
  'a, b:left',
  L`a\,b, c`,
  'a ,',
  L`\2d a`,
  L`:\4c EFT`,
  L`a:first\:left`,
  L`:first\:left`,
  'a:first:left',
];

parity(
  'jsdom 31: escaped names in @media and @page, in a sheet and set',
  (w) => {
    const d = w.document;
    const media = MEDIA_PRELUDES.map((m) => {
      d.head.innerHTML = `<style>@media ${m} { p {} } q {}</style>`;
      const rule = d.styleSheets[0].cssRules[0];
      return [m, rule.cssText, rule.media?.mediaText];
    });
    const pages = PAGE_SELECTORS.map((s) => {
      d.head.innerHTML = `<style>@page ${s} { color: red } q {}</style>`;
      return [s, [...d.styleSheets[0].cssRules].map((r) => r.cssText)];
    });
    d.head.innerHTML = '<style>@page {} @media print {}</style>';
    const [page, mediaRule] = d.styleSheets[0].cssRules;
    const set = PAGE_SELECTORS.map((s) => {
      page.selectorText = s;
      mediaRule.media.mediaText = s;
      return [s, page.selectorText, mediaRule.media.mediaText];
    });
    return { media, pages, set };
  },
  { jsdom: 31 },
);

// (#367 review: a backslash before a line break is no escape, so an
// at-rule name with one does not parse; jsdom 31.0.1 drops these rules,
// and @media is not all. Not a parity test: jsdom logs a parse error.)
const BROKEN_NAMES = [
  ['@page a\\%sb {}'],
  ['@layer a\\%sb;'],
  ['@layer a\\%sb { p {} }'],
  ['@keyframes a\\%sb {}'],
  ['@import url(a\\%sb.css);'],
  ['@namespace url(a\\%sb);'],
  ['@media a\\%sb {}', '@media not all {\n}'],
];
test('jsdom 31: a backslash before a line break in an at-rule name', () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  for (const nl of ['\n', '\r', '\f']) {
    for (const [text, kept] of BROKEN_NAMES) {
      const sheet = `${text.replace('%s', nl)} q { color: red }`;
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = sheet;
      assert.deepEqual(
        [...d.styleSheets[0].cssRules].map((r) => r.cssText),
        [...(kept ? [kept] : []), 'q { color: red; }'],
        JSON.stringify(sheet),
      );
    }
  }
});

parity(
  'jsdom 31: a backslash before a line break in a set @page selector or media text',
  (w) => {
    const d = w.document;
    d.head.innerHTML = '<style>@page x {} @media print {}</style>';
    const [page, media] = d.styleSheets[0].cssRules;
    return ['\n', '\r', '\f'].map((nl) => {
      page.selectorText = `a\\${nl}b`;
      media.media.mediaText = `a\\${nl}b`;
      return [page.selectorText, media.media.mediaText];
    });
  },
  { jsdom: 31 },
);
