// A quote never closed in a style sheet in jsdom 27.1 to 28 (black box
// 27.4.0 and 28.1.0; #430, #441 review). A quote starts a string only if
// a quote of its kind closes it later in the sheet (across lines too); a
// quote that none closes is left out, and the sheet is read without it:
// `content: "x; top: 0` is `content: x; top: 0`, `@media "x {` is
// `@media x {`, `a"b` is `ab`. In a list of rules (the sheet's, or a group
// rule's), a style rule with such a quote in its selector after the first
// character is dropped (`.b" {}`, `.b, "c {}`); one at its start is left
// out too (`" .b {}` is `.b {}`). insertRule() throws a SyntaxError for a
// rule with one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parity } from './parity.js';
import { createWindow } from '../src/node.js';

// (jsdom also logs "Could not parse CSS stylesheet" for these sheets,
// which warpdom does not; left out here)
function quiet(scenario) {
  return (w) => {
    const original = console.error;
    console.error = () => {};
    try {
      return scenario(w);
    } finally {
      console.error = original;
    }
  };
}

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

const SHEETS = [
  // (in values and declarations)
  '.a { color: red } .b { content: "x }',
  ".a { content: 'x } .b { color: red }",
  '.a { color: red; content: "x; top: 0 } .b { left: 0 }',
  '.a { content: "ok"; color: "x } .b { top: 0 }',
  '.a { content: "x\\" } .b { top: 0 }',
  '.a { content: "x\n} .b { top: 0 }',
  '.a { font-family: a"b } .c { top: 0 }',
  '.a { font-family: "a b } .c { left: 0 }',
  '.a { font-family: a"b"c" } .c { left: 0 }',
  '.a { co"lor: red; top: 0 } .c { left: 0 }',
  '.a { --x: a"b; top: 0 } .c { left: 0 }',
  '.a { --x: "a; --y: b } .z { left: 0 }',
  '.a { background: url(a"b); top: 0 } .c { left: 0 }',
  '.a { content: "\\"" ; x: "y } .c { left: 0 }',
  '.a { content: "a" "b } .z { left: 0 }',
  // (a string closed by a later quote, the next one left open)
  '.a { content: "x } .b { content: "y" } .c { top: 0 }',
  '.a { content: \'x } .b { content: "y" } .c { top: 0 }',
  '.a { content: "x } .b { top: 0 } .c { content: "y }',
  '.a { content: "x" } .b { content: "y } .c { top: 0 }',
  '.a { top: 0 } .b { content: "x } /* " */ .c { left: 0 }',
  '.a { color: red } /* "x */ .b { top: 0 }',
  // (between rules, and at the end of the sheet)
  '.a { color: red } .b { top: 0 } "',
  '.a { color: red } " .b { top: 0 }',
  '@media print { .a { top: 0 } } "',
  // (in selectors: dropped in a list of rules, unless first)
  '.a" { color: red } .b { top: 0 }',
  '.a[title="x] { top: 0 } .b { left: 0 }',
  '.a, .b" { top: 0 } .c { left: 0 }',
  '.a { top: 0 } .b" .c { left: 0 } .d { right: 0 }',
  '.a { top: 0 } /* x */ .b" { top: 0 } .d { right: 0 }',
  '" .b { top: 1px }',
  '.a { top: 0 } " .b { top: 1px } .z { left: 0 }',
  '.a { top: 0 } ".b { top: 1px } .z { left: 0 }',
  '.a { top: 0 } "p { top: 1px } .z { left: 0 }',
  ".a { top: 0 } 'x { top: 1px } .z { left: 0 }",
  '.a { top: 0 } " { top: 1px } .z { left: 0 }',
  '.a { top: 0 } .b " { top: 1px } .z { left: 0 }',
  '.a { top: 0 } .b ".c { top: 1px } .z { left: 0 }',
  '.a { top: 0 } ."b { top: 1px } .z { left: 0 }',
  '.a { top: 0 } .b, "c { top: 1px } .z { left: 0 }',
  '.a { top: 0 } .b>"c { top: 1px } .z { left: 0 }',
  '.a { top: 0 } .b:is("c) { top: 1px } .z { left: 0 }',
  '@media print { .b" { top: 0 } .c { left: 0 } } .d { right: 0 }',
  "@media print { .b' { top: 0 } } .d { right: 0 }",
  '@media print { " .b { top: 1px } } .d { right: 0 }',
  '@scope (.x) { .b" { top: 0 } } .d { right: 0 }',
  '@layer x { .b" { top: 0 } } .d { right: 0 }',
  '.a { @media print { .b" { top: 0 } } } .d { right: 0 }',
  // (dropped as a whole, not completed by what follows: #445 review)
  '[x" { top: 0 } .z { left: 0 }',
  '.a[x" { top: 0 } .z { left: 0 }',
  '.a { top: 0 } .b[x" { top: 0 } .z { left: 0 }',
  '.a { top: 0 } .b" { content: \'x } .z { left: 0 }',
  ':is(.a" { top: 0 } .z { left: 0 }',
  '@media print { [x" { top: 0 } .c { left: 0 } } .d { right: 0 }',
  // (in an at-rule's name: the rule is dropped; #445 review)
  '@med"ia print { .b\' { top:0 } }',
  '@med"ia print { .b { top:0 } } .z { left: 0 }',
  '@media" print { .b { top:0 } } .z { left: 0 }',
  '@font"-face { font-family: x } .z { left: 0 }',
  '@media print { @supports" (x: y) { .b { top: 0 } } .c { left: 0 } } .z { left: 0 }',
  '@layer" x; .z { left: 0 }',
  '.b" { x: "y" } .z { left: 0 }',
  // (in nested selectors and keyframe selectors: left out)
  '.a { .b" { top: 0 } left: 0 } .c { left: 0 }',
  '.a { " .b { top: 1px } }',
  // (in a group rule in a style rule, or in @scope, after a declaration:
  // left out; with none before it: dropped; #445 review)
  '.a { @media screen { color: red; .b" { top: 0 } .z { left: 0 } } }',
  '.a { @media screen { .q { top: 0 } color: red; .b" { top: 0 } } }',
  '.a { @media screen { x; .b" { top: 0 } .z { left: 0 } } }',
  '.a { @media screen { .q { top: 0 } .b" { top: 0 } .z { left: 0 } } }',
  '.a { @supports (x: y) { color: red; .b" { top: 0 } } } .y { left: 0 }',
  '.a { @media screen { @media print { color: red; .b" { top: 0 } } } }',
  '@scope (.x) { color: red; .b" { top: 0 } .z { left: 0 } }',
  '@media screen { @scope (.x) { color: red; .b" { top: 0 } .z { left: 0 } } }',
  '@media screen { color: red; .q { top: 0 } .b" { top: 0 } .z { left: 0 } }',
  // (an at-rule in a style rule with a quote after a name jsdom knows:
  // dropped; after one it does not: left out)
  '.a { @media" print { .b { top: 0 } } }',
  '.a { top: 0; @media" print { .b { top: 0 } } }',
  '.a { @supports" (x: y) { .b { top: 0 } } }',
  '.a { @page" { top: 0 } }',
  '.a { @fo"o x { .b { top: 0 } } }',
  '.a { @keyframes" k { from { top: 0 } } }',
  '.a { @-webkit-keyframes" k { from { top: 0 } } }',
  '.a { @-x-keyframes" k { from { top: 0 } } }',
  '.a { @media screen { @keyframes" k { from { top: 0 } } } } .z { left: 0 }',
  '.a { @media screen { @-webkit-keyframes" k { from { top: 0 } } } }',
  '@media screen { @keyframes" k { from { top: 0 } } } .z { left: 0 }',
  '@scope (.x) { @keyframes" k { from { top: 0 } } } .z { left: 0 }',
  '@keyframes" k { from { top: 0 } } .z { left: 0 }',
  '@notkeyframes" k { from { top: 0 } } .z { left: 0 }',
  '@media screen { @notkeyframes" k { from { top: 0 } } } .z { left: 0 }',
  '@-x-keyframes" k { from { top: 0 } } .z { left: 0 }',
  '@-webkit-KEYFRAMES" k { from { top: 0 } } .z { left: 0 }',
  '.a { @media screen { @-webkit-KEYFRAMES" k { from { top: 0 } } } }',
  '.a { @media screen { @Keyframes" k { from { top: 0 } } } }',
  '.a { @media screen { @fo"o x { .b { top: 0 } } } }',
  '.a { @media screen { @supports" (x: y) { .b { top: 0 } } } }',
  '.a { @media screen { color: red; @supports" (x: y) { .b { top: 0 } } } }',
  '.a { @media screen { color: red; @supports (x: y) { .b" { top: 0 } } } }',
  '.a { @media screen { @supports" (x: y) { .b { top: 0 } } } }',
  '@keyframes k { fr"om { top: 0 } } .c { left: 0 }',
  '@keyframes k { "from { top: 0 } } .z { left: 0 }',
  // (in at-rules)
  '@media "x { .a { top: 0 } } .b { left: 0 }',
  '@media print { .a { content: "x } } .b { top: 0 }',
  '@supports (color: "red) { .a { top: 0 } } .c { left: 0 }',
  '@font-face { font-family: "x; font-style: italic } .z { left: 0 }',
  '@page { margin: "1px } .z { left: 0 }',
  '@layer a"b; .z { left: 0 }',
  '@namespace "x; .z { left: 0 }',
];

for (const jsdom of [27, 28]) {
  parity(
    `a quote never closed in a style sheet (jsdom ${jsdom})`,
    quiet((w) =>
      SHEETS.map((css) => {
        const sheet = sheetOf(w, css);
        return [css, [...sheet.cssRules].map((r) => r.cssText)];
      }),
    ),
    { jsdom },
  );

  parity(
    `replaceSync() with a quote never closed (jsdom ${jsdom})`,
    quiet((w) =>
      [
        '.a { content: "x } .b { top: 0 }',
        '.a { top: 0 } .b" { top: 0 } .c { left: 0 }',
        '.a { @media screen { color: red; .b" { top: 0 } } }',
        '.a { @media" print { .b { top: 0 } } }',
      ].map((css) => {
        const sheet = new w.CSSStyleSheet();
        sheet.replaceSync(css);
        return [...sheet.cssRules].map((r) => r.cssText);
      }),
    ),
    { jsdom },
  );

  parity(
    `insertRule() with a quote never closed (jsdom ${jsdom})`,
    quiet((w) =>
      [
        '.a { content: "x; top: 0 }',
        '.a { content: "x" }',
        '.a" { top: 0 }',
        '" .a { top: 0 }',
        '@media "x { .b { top: 0 } }',
        '@media print { .b { content: "x } }',
        '@keyframes k { "from { top: 0 } }',
        '.a { top: 0 } "',
        '& .b" { top: 0 }',
        '[x" { top: 0 }',
        '@media" print { .b { top: 0 } }',
        '@supports" (x: y) { .b { top: 0 } }',
        '@keyframes" k { from { top: 0 } }',
        '@media screen { color: red; .b" { top: 0 } }',
        'top: "1px',
      ].map((text) => {
        const sheet = sheetOf(w, '@media screen {} .s {}');
        const outer = [];
        for (const host of [sheet, sheet.cssRules[0], sheet.cssRules[1]]) {
          try {
            host.insertRule(text, 0);
            outer.push(host.cssRules[0].cssText);
          } catch (e) {
            outer.push([e.name, e.message]);
          }
        }
        return outer;
      }),
    ),
    { jsdom },
  );
}

// (read in linear time: one quote of each kind can be left open)
test('a sheet with a quote never closed is read in linear time (jsdom 28)', () => {
  const w = createWindow({ jsdom: '28.1.0' });
  for (const css of [
    `${'.a { content: "x" } '.repeat(20000)}.b { content: "y }`,
    `"${' .a { top: 0 }'.repeat(20000)}`,
    `"${"'a' ".repeat(40000)}`,
    `"'${' .a { top: 0 }'.repeat(20000)}`,
    `${'{'.repeat(40000)}"`,
  ]) {
    const start = performance.now();
    sheetOf(w, css);
    assert.ok(performance.now() - start < 500, `${css.slice(0, 30)}…`);
  }
});
