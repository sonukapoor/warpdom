// CSS Nesting in the jsdom 20 to 26 profiles: their CSS parser (cssom)
// fails on it and jsdom leaves the whole sheet out. Checked against jsdom
// (black box) with its console silenced: jsdom reports "Could not parse CSS
// stylesheet", which warpdom does not (docs/differences.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createWindow } from '../src/node.js';

const require = createRequire(import.meta.url);
const VERSIONS = [
  ['jsdom20', '20.0.3', '2.3.0'],
  ['jsdom22', '22.1.0', '3.0.0'],
  ['jsdom23', '23.2.0', '4.6.0'],
  ['jsdom24', '24.1.3', '4.6.0'],
  ['jsdom25', '25.0.1', '4.1.0'],
  ['jsdom26', '26.1.0', undefined],
];

const PAGE = '<!doctype html><html><head></head><body><div class="a"><p class="b"></p></div></body></html>';
function jsdomWindow(alias) {
  const { JSDOM, VirtualConsole } = require(alias);
  return new JSDOM(PAGE, { virtualConsole: new VirtualConsole(), pretendToBeVisual: true }).window;
}
function warpdomWindow(jsdom, cssstyle) {
  const w = createWindow({ jsdom, ...(cssstyle ? { cssstyle } : {}) });
  w.document.documentElement.innerHTML = PAGE.replace(/^<!doctype html><html>|<\/html>$/g, '');
  return w;
}
// Errors as name and message: jsdom's are cssom's, from outside the window.
const attempt = (f) => {
  try {
    return f();
  } catch (err) {
    return `${err.name}: ${err.message}`;
  }
};
function compare(name, scenario) {
  for (const [alias, jsdom, cssstyle] of VERSIONS) {
    test(`${name} (jsdom ${jsdom})`, () => {
      assert.deepEqual(scenario(warpdomWindow(jsdom, cssstyle)), scenario(jsdomWindow(alias)));
    });
  }
}

// The sheets a style element gets for each text: none where cssom fails
// (a { or } it cannot place), with the rules' count otherwise, and the
// color the cascade then gives .a.
const SHEETS = [
  '.a { color: red; .b { color: blue } }',
  '.a { color: red } .x { .b { } }',
  '.a { color: red; &:hover { color: blue } }',
  '.a { color: red; @media screen { color: blue } }',
  '@media screen { .a { color: red; .b { } } }',
  '@supports (color: red) { .a { color: red; .b { } } }',
  '.a { --x: { a } }',
  '.a { --x: {a}; color: red }',
  '.a { x: a{b}c }',
  '.a { color: red; ;{ } }',
  '.a { color: red; } }',
  '.a{color:red}}',
  '}',
  '{ } .a { color: red }',
  '.a:not(}) { color: red }',
  '@page { @top-left { content: "x" } }',
  '@font-face { font-family: x; { } }',
  '@keyframes k { from { color: red; { } } }',
  '@layer x { .a { color: red } }',
  '@container (min-width: 1px) { .a { color: red } }',
  '@starting-style { .a { color: red } }',
  '@scope (.a) { .b { color: red } }',
  '@document url(x) { .a { color: red } }',
  // (a string runs to its quote, over newlines; one left open fails too)
  '.a { --x: "open; } .b { color: red }',
  '.a { content: "x\n} .b { color: red }',
  // (kept: an unclosed nested rule, braces in strings, url() and
  // parentheses, comments, and nested group rules)
  '.a { color: red; .b { color: blue }',
  '.a { color: red; .b { color: blue } .c { color: green }',
  '.a { b: f(}) } .c { color: red }',
  '.a { b: f(; }) } .c { color: red }',
  '.a { a(b: c; width: 1px } .c { color: red }',
  '.a { content: "x\\\n} .b" } .c { color: red }',
  '.a { content: "x\\\r\n} .b" } .c { color: red }',
  '.a { background: url(}) } .c { color: red }',
  '.a { content: "}" } .c { color: red }',
  '.a { color: red /* { */ }',
  '.a { color: red; } /* } */ .b { }',
  '@media (x: "}") { .a { color: red } }',
  '@media screen { @media print { .a { color: red } } }',
  '@keyframes k { from { color: red } to { color: blue } }',
  '.a { color: red }',
  // (comments before a rule are skipped: the group rule still holds rules)
  '/* lead */ @media screen { .a { color: red } }',
  '.x { } /* a */ /* b */ @supports (color: red) { .a { color: red } }',
  '@media screen { /* c */ @media print { .a { color: red } } }',
  '/* x */ .a { .b { } }',
  // (a comment left open fails too, wherever it is, url() included; one
  // in a string is text; #427)
  '.a { color: red } /* open',
  '.a { color: red /* open',
  '@media screen { .a { color: red } /* open',
  '.a { color: red } /* a */ /* b',
  '.a { background: url(/* x) } .c { color: red }',
  '.a { content: "/*" } .c { color: red }',
  '.a { color: red } } /* open',
  // (outside strings a \ escapes nothing: the quote or } after it is read;
  // #435 review)
  '.a { \\"/*" } }',
  '.a { \\"/*" } .c { color: red }',
  '.a \\"x" { } }',
  '.a { b: c\\} } .c { color: red }',
];
compare('CSS Nesting before jsdom 27: style sheets cssom cannot parse', (w) => {
  const out = [];
  const d = w.document;
  const div = d.querySelector('.a');
  for (const css of SHEETS) {
    const style = d.createElement('style');
    style.textContent = css;
    d.head.append(style);
    const { sheet } = style;
    // (jsdom 24 to 26 keep an @starting-style rule, which warpdom drops in
    // their profiles: only whether there is a sheet)
    let rules = sheet === null ? null : sheet.cssRules.length;
    if (rules !== null && css.startsWith('@starting-style')) rules = 'sheet';
    out.push([css, rules, d.styleSheets.length, w.getComputedStyle(div).color]);
    style.remove();
  }
  return out;
});

// A style element's sheet follows its text: none while cssom fails on it.
compare('CSS Nesting before jsdom 27: a style element whose text changes', (w) => {
  const d = w.document;
  const style = d.createElement('style');
  d.head.append(style);
  const div = d.querySelector('.a');
  const out = [];
  for (const css of ['.a { color: red }', '.a { color: red; .b { } }', '.a { color: blue }', '.a { color: red } }']) {
    style.textContent = css;
    out.push([style.sheet === null, d.styleSheets.length, w.getComputedStyle(div).color]);
  }
  style.remove();
  d.head.append(style);
  out.push([style.sheet === null, d.styleSheets.length]);
  return out;
});

// insertRule() throws cssom's Error, from outside the window, for a } it
// cannot place, with its line and column; the rest is inserted.
compare('CSS Nesting before jsdom 27: insertRule()', (w) => {
  const style = w.document.createElement('style');
  w.document.head.append(style);
  const { sheet } = style;
  const out = [];
  for (const text of [
    '.a { .b { } }',
    '.a {\n  .b { }\n}',
    '\n\n  .a { x: 1; } }',
    '{ }',
    '.a { } { }',
    '@media screen { .a { .b { } } }',
    '.a { b: f(}) }',
    '@layer x { .a { } }',
    '@container (min-width: 1px) { .a {} }',
    '}',
    '/* c */ @media screen { .a { color: red } }',
    // (a string left open: cssom's Unmatched)
    '.a { content: "open',
    ".a { content: 'open }",
    '.a {\n  content: "x\n" } .b { c: "open',
    '.a /* "x */ { content: "open',
    // (a comment left open: cssom's Missing */, at the column after /*)
    '.a { color: red } /* open',
    '/* open',
    '  /* open',
    '.a {\n  color: red /* open',
    '@media screen { .a { } /* open',
    '.a { b: url(/* x) }',
    '.a { content: "/*" }',
    '.a { } } /* open',
    '/* open "x',
    '.a { content: "x /* open',
    // (what is left open first wins, in url() too; #435 review)
    '.a { b: url(a"b) } /* open',
    '.a { b: url(/* x) } /* open',
    // (outside strings a \\ escapes nothing to cssom: the quote or /*
    // after it still opens; #435 review)
    '.a { b: url(\\"/* x") } /* open',
    '.a { b: url(\\"x) }',
    '.a { b: \\"x }',
    '.a\\" { b: c }',
    '.a { b: url(\\/* x) }',
    '.a { b: c\\/* x }',
    '.a { \\"/*" } }',
    '.a { \\"/*" }',
    '.a \\"/*" { } }',
    '.a { b: c\\} }',
  ]) {
    // (inserted or not: their serializations differ, docs/differences.md)
    out.push(attempt(() => sheet.insertRule(text, 0)));
  }
  try {
    sheet.insertRule('.a { .b { } }', 0);
  } catch (err) {
    out.push(err instanceof w.DOMException, err instanceof Error);
  }
  return out;
});
