// CSS Nesting 1 in style sheets, checked against jsdom (black box).
import { parity } from './parity.js';

// A rule as a tree: its interface, selector or condition, declarations
// and nested rules, with its cssText at the top.
const tree = (rule) => {
  const out = [Object.prototype.toString.call(rule).slice(8, -1), rule.type];
  if ('selectorText' in rule) out.push(rule.selectorText);
  if ('conditionText' in rule) out.push(rule.conditionText);
  if (rule.style) out.push(rule.style.cssText);
  if (rule.parentRule) out.push(Object.prototype.toString.call(rule.parentRule).slice(8, -1));
  if (rule.cssRules) out.push([...rule.cssRules].map(tree));
  return out;
};
const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};
const rulesOf = (w, css) => [...sheetOf(w, css).cssRules].map((r) => [r.cssText, tree(r)]);

// jsdom 31 (31.0.1): nested style rules relative to their parent (& before
// a selector with none), runs of declarations after a rule as
// CSSNestedDeclarations, the conditional group rules nested with their
// declarations, other at-rules dropped.
const NESTED31 = [
  '.a { color: red; .b { color: blue; } }',
  '.a { color: red; &.b { color: blue; } margin: 0 }',
  '.a { .b & { color: blue } > .c { color: blue } + .d {} ~ .e {} }',
  '.a { div { color: blue } div:hover {} :hover {} ::before {} &::before {} }',
  '.a { .b, .c { color: blue } & .b , .c & {} }',
  // (commas in comments, strings and brackets split nothing; an empty
  // entry drops the rule)
  '.a { .b/*,*/ & {} .b/**/ & {} .b/*x*/, .c {} [x=","], .c {} }',
  '.a { .b, {} , .b {} .b,, .c {} .d {} }',
  '.a, .x { .b { color: blue } & {} && {} .b:is(&) {} }',
  '.a { color: red; .b { color: blue } margin: 0; .c { color: green } padding: 0 }',
  '.a { .b { .c { color: blue } } }',
  '.a { .b   >   .c   { color: blue } .b/* c */.c {} *.b {} |b {} #b {} [x] {} }',
  '.a { color: red; @media (min-width: 1px) { padding: 1px; .b { color: blue; } } }',
  '.a { @supports (display: grid) { color: blue } @container (min-width: 1px) { color: blue } }',
  '.a { @layer x { color: blue } @layer { color: red } @layer x, y; @starting-style { color: red } }',
  '.a { @scope (.b) { .c { color: red } } }',
  '.a { @media screen { .b { @media print { color: red } } } @media screen { } }',
  '.a { color: red; @font-face { font-family: x } @keyframes k { from { color: red } } margin: 0 }',
  '.a { @page { margin: 0 } @property --x { syntax: "*"; inherits: false } @import url(x.css); }',
  '.a { color: red; .b!! { } margin: 0; -.b {} 1.b {} }',
  '.a { color: red; @media screen; .b; margin: 0 }',
  '.a { color: red; .b { } bogus: 1; margin: 0; .c {} ; ; }',
  '.a { @media screen { color: red; .b!! {} margin: 0 } @media screen { .b {} bogus: 1 } }',
  '.a { color:hover { x: y } font: { family: x } }',
  '.a { color: red !important; .b { color: blue } color: green !important }',
  '.a { --x: 1; .b { --y: 2 } --z: 3; --w: { .b { } }; .c { color: blue } }',
  '@media screen { .a { .b { color: blue } color: red } }',
  '@scope (.a) { color: red; @media screen { color: red; .b { } } margin: 0; .b { .c { } } }',
  '@scope (.a) { @keyframes k { from { color: red } } @font-face { font-family: x } @layer x; @page { } }',
  '@media screen { @scope (.a) { color: red; .b!! {} } }',
  '@starting-style { color: red; .b { color: blue } } & { color: red } & .a {}',
];
for (const css of NESTED31) parity(`CSS Nesting (jsdom 31): ${css}`, (w) => rulesOf(w, css), { jsdom: 31 });

// (a nested rule left open at the end of the sheet is read so too, but
// jsdom 31 reports "Could not parse CSS stylesheet", which warpdom does not:
// docs/differences.md)

// The rules of a style rule through the CSSOM: insertRule() takes a
// relative selector, or declarations (a CSSNestedDeclarations) where no
// rule reads; other at-rules than the conditional group rules are a
// HierarchyRequestError there, but not in an @scope rule's block.
parity(
  'CSS Nesting (jsdom 31): insertRule() and deleteRule() of nested rules',
  (w) => {
    const sheet = sheetOf(
      w,
      '.a { .b {} @media screen { .c {} } } @scope (.s) { } @media print { } @supports (color: red) { .x { @media print { } } }',
    );
    const [style, scope, media, supports] = sheet.cssRules;
    const owners = [style, style.cssRules[1], scope, media, supports.cssRules[0].cssRules[0]];
    const out = [];
    for (const owner of owners) {
      for (const text of [
        'color: green',
        'bogus: 1',
        '',
        'color: green; margin: 0',
        'color: green; .q {}',
        '.q {} color: green',
        '.q { color: green }',
        '@font-face { font-family: x }',
        '@keyframes k {}',
        '@layer x;',
        '@page {}',
        '@media print { color: red }',
      ]) {
        try {
          const i = owner.insertRule(text, 0);
          out.push(owner.cssRules[i].cssText);
        } catch (err) {
          out.push(`${err.name}: ${err.message}`);
        }
      }
    }
    style.deleteRule(0);
    out.push(style.cssText, style.cssRules.length);
    try {
      style.deleteRule(99);
    } catch (err) {
      out.push(`${err.name}: ${err.message}`);
    }
    return out;
  },
  { jsdom: 31 },
);

parity(
  'CSS Nesting (jsdom 31): a nested rule and its declarations through the CSSOM',
  (w) => {
    const sheet = sheetOf(w, '.a { color: red; .b { color: blue } margin: 0 }');
    const [rule] = sheet.cssRules;
    const [inner, declarations] = rule.cssRules;
    const out = [
      rule.cssRules === rule.cssRules,
      declarations.cssText,
      declarations.type,
      declarations.parentRule === rule,
      declarations.parentStyleSheet === sheet,
      declarations.style.parentRule === declarations,
    ];
    inner.style.color = 'pink';
    declarations.style.padding = '1px';
    out.push(rule.cssText);
    declarations.style = 'color: green';
    out.push(rule.cssText);
    inner.selectorText = '.q';
    out.push(inner.selectorText);
    inner.selectorText = '& > .r';
    out.push(inner.selectorText, rule.cssText);
    // (an empty entry is refused, the selector kept)
    for (const text of ['', '  ', '.s,', ',.s', '.s/*,*/ &', '.t']) {
      inner.selectorText = text;
      out.push(inner.selectorText);
    }
    const i = sheet.insertRule('.p { .q { color: red } }', 0);
    out.push(sheet.cssRules[i].cssText);
    const constructed = new w.CSSStyleSheet();
    constructed.replaceSync('.a { .b { color: red } color: blue }');
    out.push(constructed.cssRules[0].cssText);
    return out;
  },
  { jsdom: 31 },
);
