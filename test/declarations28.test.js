// A block's declarations in jsdom 27.1 to 28 (black box, 27.4.0 and
// 28.1.0, @acemir/cssom; #430): a name is read up to its colon, so an
// item with none (x; or 1px;) runs on into the next one, and that one is
// lost: .a { color: red; x; margin: 0; top: 0 } has no margin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

// The item between color: red and margin: 0.
const ITEMS = [
  'x',
  'x y',
  '1px',
  ': 1',
  '!x',
  '#x',
  '-',
  '(x)',
  'x(1)',
  '[x]',
  'url(a)',
  'x; y',
  'x; ',
  'x; /* c */',
  // (declarations, valid or not: the next one is kept)
  'x: 1',
  'bogus: 1',
  '-1x: 2',
  '1x: 1',
  '*color: red',
  'x y: 1',
  'x (y): 1',
  'a\\78: 1',
  '\\78: 1',
  'x: 1 (; margin: 9)',
];
// (these log "Could not parse CSS stylesheet" in jsdom, which warpdom
// does not, so they are compared with its results: a string alone, and
// an empty item, lose nothing)
const LOGGED = ['"x"', '"x" "y"', "'x'", '"a:b"', '"a\nb"', ''];

for (const jsdom of [27, 28]) {
  parity(
    `an item with no colon loses the next declaration (jsdom ${jsdom})`,
    (w) => [
      ...ITEMS.map((item) => sheetOf(w, `.a { color: red; ${item}; margin: 0; top: 0 }`).cssRules[0].cssText),
      sheetOf(w, '.a { x; margin: 0; top: 0 }').cssRules[0].cssText,
      sheetOf(w, '.a { color: red; x }').cssRules[0].cssText,
      // (empty items and comments between: still the next declaration)
      sheetOf(w, '.a {:1;;margin:0;top:0}').cssRules[0].cssText,
      sheetOf(w, '.a {\\78:1;;margin:0;top:0}').cssRules[0].cssText,
      sheetOf(w, '.a { : 1; /* c */; margin: 0; top: 0 }').cssRules[0].cssText,
      sheetOf(w, '.a { x; /* c */; margin: 0; top: 0 }').cssRules[0].cssText,
      sheetOf(w, '.a { color: red; x; }').cssRules[0].cssText,
      sheetOf(w, '.a { color: red;x;margin:0;top:0 }').cssRules[0].cssText,
      sheetOf(w, '.a { color: red; x; margin: 0 !important; top: 0 }').cssRules[0].cssText,
      sheetOf(w, '.a { color: red; x; margin: 0; top: 0 }').cssRules[0].style.length,
      // (a custom property's name runs on too: one named --x; margin)
      Array.from(sheetOf(w, '.a { color: red; --x; margin: 0; top: 0 }').cssRules[0].style),
      // (a colon in a string ends nothing)
      Array.from(sheetOf(w, '.a {--x;"a:b";margin:0;top:0}').cssRules[0].style),
      sheetOf(w, '.a {--x;"a:b";margin:0;top:0}').cssRules[0].cssText,
      sheetOf(w, '.a { color: red; x; "a:b"; margin: 0; top: 0 }').cssRules[0].cssText,
      // (nor one in a string with a line feed in it; #436 review)
      sheetOf(w, '.a {x;"a\nb";margin:0;top:0}').cssRules[0].cssText,
      sheetOf(w, '.a {x;"a\nb:c";margin:0;top:0}').cssRules[0].cssText,
      sheetOf(w, ".a {x;'a\nb:c';margin:0;top:0}").cssRules[0].cssText,
      sheetOf(w, '.a {color:red;"a\nb" x;margin:0;top:0}').cssRules[0].cssText,
      [...sheetOf(w, '.a { x; left: 0 } .b { y; right: 0; top: 0 }').cssRules].map((r) => r.cssText),
      sheetOf(w, '@media print { .a { color: red; x; margin: 0; top: 0 } }').cssRules[0].cssRules[0].cssText,
      sheetOf(w, '@keyframes k { 0% { color: red; x; margin: 0; top: 0 } }').cssRules[0].cssRules[0].cssText,
      sheetOf(w, '@font-face { font-family: a; x; font-style: italic; font-weight: bold }').cssRules[0].cssText,
    ],
    { jsdom },
  );

  parity(
    `insertRule() reads an item with no colon the same way (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '');
      sheet.insertRule('.a { color: red; x; margin: 0; top: 0 }');
      sheet.insertRule('@media print { .b { x; margin: 0; top: 0 } }');
      return [...sheet.cssRules].map((r) => r.cssText);
    },
    { jsdom },
  );

  // (only a sheet's text: style attributes and cssText setters keep it)
  parity(
    `a style attribute and cssText keep the declaration after x (jsdom ${jsdom})`,
    (w) => {
      const div = w.document.createElement('div');
      div.setAttribute('style', 'color: red; x; margin: 0; top: 0');
      const span = w.document.createElement('span');
      span.style.cssText = 'color: red; x; margin: 0; top: 0';
      const rule = sheetOf(w, '.a {}').cssRules[0];
      rule.style.cssText = 'color: red; x; margin: 0; top: 0';
      return [div.style.cssText, span.style.cssText, rule.cssText];
    },
    { jsdom },
  );
}

// (a long run of items with no colon is read once; #436 review)
test('a run of 40,000 items with no colon is read in linear time (jsdom 28)', () => {
  const w = createWindow({ jsdom: '28.1.0' });
  const start = performance.now();
  const rule = sheetOf(w, `.a { ${'x;'.repeat(40000)} margin: 0; top: 0 }`).cssRules[0];
  assert.equal(rule.cssText, '.a { top: 0px; }');
  assert.ok(performance.now() - start < 200, `${performance.now() - start} ms`);
});

test('a string alone or an empty item loses nothing (jsdom 27, 28)', () => {
  for (const jsdom of ['27.4.0', '28.1.0']) {
    const w = createWindow({ jsdom });
    for (const item of LOGGED)
      assert.equal(
        sheetOf(w, `.a { color: red; ${item}; margin: 0; top: 0 }`).cssRules[0].cssText,
        '.a { color: red; margin: 0px; top: 0px; }',
        `${jsdom}: ${item}`,
      );
  }
});
