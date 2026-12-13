// insertRule() and deleteRule() in jsdom 27.1 to 28 (black box, 27.4.0
// and 28.1.0, @acemir/cssom): their messages, the order they keep in a
// sheet, and what a rule's list takes.
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};
const attempt = (f) => {
  try {
    return f();
  } catch (err) {
    return `${err.name}: ${err.message}`;
  }
};

// A sheet's: an @import only after @import rules, an @namespace anywhere
// while only @import, @namespace and @layer statements are there, an
// @layer statement anywhere; the index checked first.
const SHEET = [
  ['', '@import url(a);', 0],
  ['@import url(a);', '@layer x;', 0],
  ['@import url(a);', '.x {}', 0],
  ['@import url(a);', '@namespace url(n);', 0],
  ['@namespace url(n);', '@import url(a);', 1],
  ['@namespace url(n);', '@import url(a);', 0],
  ['@namespace url(n);', '.x {}', 0],
  ['@namespace url(n);', '@layer x;', 0],
  ['.x {}', '@import url(a);', 1],
  ['.x {}', '@namespace url(n);', 0],
  ['.x {}', '@namespace url(n);', 1],
  ['@layer x; @import url(a);', '@layer y;', 1],
  ['@layer x; @import url(a);', '.y {}', 1],
  ['@layer x;', '@import url(a);', 1],
  ['@layer x; .y {}', '@import url(a);', 1],
  ['.y {} @layer x;', '@import url(a);', 2],
  ['@namespace url(a); @layer x;', '@namespace url(b);', 2],
  ['.x {}', '.y {}', 5],
  ['.x {}', '.y {}', -1],
  ['.x {}', 'bogus', 99],
  ['.x {}', '@namespace url(n);', 99],
  ['.x {}', '@media print { .a {} } .b {}', 0],
  ['.x {}', '.y {};', 0],
  ['.x {}', '', 0],
  ['.x {}', '  ', 0],
  ['.x {}', '/* a */', 0],
  ['.x {}', ' /* a */ .y {} /* b */ ', 0],
];
const DELETE = [
  ['@import url(a); @namespace url(n); .x {}', 1],
  ['@namespace url(n); @layer x;', 0],
  ['@namespace url(n); .x {}', 0],
  ['.x {}', 5],
  ['', 0],
];

// A rule's list: the index checked first; in the message a rule that is
// not read is trimmed, a leading comment left out; @import and @namespace
// refused, in a group rule outside style rules with a message of their
// own; an @layer statement not read; in a style rule's block (a group
// rule's in it too) a style rule's selector relative to it, an
// @font-face rule refused and an @counter-style rule not read; there and
// in an @scope rule's own, text that is no rule is declarations (up to
// the first }, items split at each ;), at least one valid, as a
// CSSNestedDeclarations whose style has no parentRule.
// (A group rule in an @scope rule reads as one outside it; @scope in a
// style rule: docs/differences.md.)
const OWNERS =
  '.a { .b {} @media screen { .c {} } } @media print { } @supports (color: red) { .x { @media print { } } } @layer L { } @scope (.s) { @media all { } }';
const TEXTS = [
  'bogus: 1',
  '',
  '  ',
  'x',
  ' x\n',
  '/* a */',
  '/*a*/ /*b*/ x',
  'x /* y */ ',
  'margin: 0 !bad',
  'color: green',
  'color: green;',
  'color: green; margin: 0',
  'color: green; bogus: 1',
  'bogus: 1; color: green',
  'color: green !important; color: red',
  '--x: 1',
  '/* c */ color: green',
  ' color : green ',
  'color: green;;margin: 0',
  'color: green}',
  'color: green; margin: "x',
  'color: green; margin: 0)',
  'margin: (0; color: green',
  'color: green; x',
  'color: green; :x',
  'color: green; x:',
  'color: green; *color: red',
  'color: green; $color: red; #x: 1; +x: 1; /x: 1',
  'color: green; .q',
  'color: /* x */ green',
  'color: green} margin: 0',
  '} color: green',
  'content: "}"; color: green',
  'color: green /* } */; margin: 0',
  'background: url(a;b); color: green',
  'color: green; margin: (0; padding: 1px)',
  'margin: 0); color: green',
  'color: red; color: green !important; color: blue',
  '--x: }',
  'color: green /* x',
  'color: "x',
  'color: green; .q {}',
  '.q { color: red; .r {} }',
  '& .q {}',
  '> .q {}',
  '.q, > .r, & .s {}',
  '.x {} .y {}',
  '.q {} color: green',
  '@import url(x.css);',
  '@namespace x url(y);',
  '@font-face { font-family: x }',
  '@font-face',
  '/* x */ @font-face {}',
  '@font/**/-face {}',
  '@font-facex {}',
  '@media print { .z { color: red } .w { .v {} } }',
  '@supports (color: red) { color: red }',
  '@supports (color: red) { @media print { .z {} } }',
  '@scope (.s) { color: red; .z {} }',
  '@layer l { .z { color: red; .y {} } }',
  '@container (width > 1px) { .z {} }',
  '@layer l;',
  '@layer l, m;',
  '@page { margin: 0 }',
  '@counter-style c { system: cyclic; }',
  '@property --p { syntax: "*"; inherits: false }',
  '@unknown x;',
];

for (const jsdom of [27, 28]) {
  parity(
    `insertRule() and deleteRule() of a sheet (jsdom ${jsdom})`,
    (w) => [
      ...SHEET.map(([css, text, index]) => {
        const sheet = sheetOf(w, css);
        const result = attempt(() => sheet.insertRule(text, index));
        return [result, [...sheet.cssRules].map((r) => r.cssText)];
      }),
      ...DELETE.map(([css, index]) => {
        const sheet = sheetOf(w, css);
        const result = attempt(() => sheet.deleteRule(index));
        return [result, [...sheet.cssRules].map((r) => r.cssText)];
      }),
    ],
    { jsdom },
  );

  parity(
    `insertRule() of grouping and style rules (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, OWNERS);
      const [style, media, supports, layer, scope] = sheet.cssRules;
      const owners = [style, style.cssRules[1], media, supports.cssRules[0], layer, scope, scope.cssRules[0]];
      const out = [];
      for (const owner of owners) {
        for (const text of TEXTS)
          out.push(
            attempt(() => {
              const i = owner.insertRule(text, 0);
              const rule = owner.cssRules[i];
              return [rule.cssText, rule.parentRule === owner, rule.parentStyleSheet === sheet];
            }),
          );
        out.push(attempt(() => owner.insertRule('.i {}', 99)));
        out.push(attempt(() => owner.insertRule('bogus', 99)));
        out.push(attempt(() => owner.deleteRule(99)));
        out.push(attempt(() => owner.insertRule()));
        out.push(attempt(() => owner.deleteRule()));
        out.push(
          owner.cssRules.length,
          attempt(() => owner.deleteRule(0)),
          owner.cssRules.length,
        );
      }
      out.push(
        attempt(() => sheet.insertRule()),
        attempt(() => sheet.deleteRule()),
      );
      return out;
    },
    { jsdom },
  );

  parity(
    `insertRule() of declarations in a style rule (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '.a { color: red; .b { color: blue } margin: 0 } .c { @media print { } }');
      const [a, c] = sheet.cssRules;
      const out = [a.insertRule('color: green', 1), a.insertRule('@media print { .z {} }', 0)];
      const declarations = a.cssRules[2];
      const media = a.cssRules[0];
      out.push(
        a.cssText,
        a.cssRules.length,
        declarations.type,
        declarations.parentRule === a,
        declarations.parentStyleSheet === sheet,
        declarations.style.parentRule === declarations,
        media.parentRule === a,
        media.cssRules[0].parentRule === media,
        media.cssRules[0].selectorText,
      );
      declarations.style.padding = '1px';
      c.cssRules[0].insertRule('color: red', 0);
      out.push(a.cssText, c.cssText);
      a.deleteRule(2);
      out.push(a.cssText);
      return out;
    },
    { jsdom },
  );
}
