// @page in jsdom 27.1 to 30 (black box 27.4.0, 28.1.0, 29.1.1, 30.1.2 and
// 30.1.3; #430): the block holds the declarations a style rule's would,
// properties and not the page descriptors (color and top are kept, size,
// marks and bleed dropped), and margin rules (@top-left { ... }) are
// dropped with the declarations around them kept. jsdom 31 has page
// descriptors and margin rules.
import { parity } from './parity.js';

const PAGES = [
  '@page { color: red; @top-left { color: blue } }',
  '@page { @top-left { color: blue } color: red }',
  '@page { margin: 1cm; @top-left { content: "x" } @bottom-right { color: red } padding: 0 }',
  '@page :first { margin: 0; @top-center { color: red } }',
  '@page { @top-left { color: blue } }',
  '@page { margin: 0; @TOP-LEFT { color: blue } padding: 0 }',
  '@page { color: red; @foo { color: blue } margin: 0 }',
  '@page { size: a4; margin: 0; @top-left { color: blue } }',
  '@page { top: 0; font-size: 10px; display: none; --x: 1; content: "x" }',
  '@page { size: a4; bleed: 1cm; page-orientation: upright; bogus: 1 }',
  // (!important on a var() value: dropped in 27.1 to 29, kept in 30, as
  // in a style rule; #450 review)
  '@page { color: var(--c) !important; top: 1px !important; --c: red !important }',
];
// (not in jsdom 27.1 to 28, which also report "Could not parse CSS
// stylesheet" for a ; after a margin rule, and drop marks in any block,
// where warpdom keeps it: both listed in docs/differences.md)
const PAGES30 = ['@page { margin: 0; @top-left { color: blue }; padding: 0 }', '@page { marks: crop; top: 0 }'];

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

for (const jsdom of [27, 28, 29, 30, '30.1.3', 31]) {
  parity(
    `@page rules with margin rules and properties (jsdom ${jsdom})`,
    (w) =>
      [...PAGES, ...(jsdom === 27 || jsdom === 28 ? [] : PAGES30)].map((css) => {
        const rule = sheetOf(w, `${css} p { top: 0 }`).cssRules[0];
        const { style } = rule;
        const color = [style.getPropertyValue('color'), style.getPropertyPriority('color'), style.color];
        return [css, rule.cssText, ...color, style.size, rule.cssRules?.length];
      }),
    { jsdom },
  );

  parity(
    `an @page rule's style object (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '@page { color: red } p { top: 0 }');
      const [page, p] = sheet.cssRules;
      const proto = Object.getPrototypeOf(page.style);
      return [proto === Object.getPrototypeOf(p.style), proto === w.CSSStyleDeclaration.prototype, String(page.style)];
    },
    { jsdom },
  );

  parity(
    `insertRule() of an @page rule with a margin rule (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '');
      sheet.insertRule('@page { margin: 0; @top-left { color: blue } color: red }', 0);
      return [sheet.cssRules[0].cssText, sheet.cssRules[0].cssRules?.length];
    },
    { jsdom },
  );
}
