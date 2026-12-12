// CSS Nesting 1 in style sheets, checked against jsdom (black box).
import { parity } from './parity.js';

// A rule as a tree: its interface, selector or condition, declarations
// and nested rules, with its cssText at the top. (names: false leaves the
// interface out, for jsdom 27 and 28, whose rules are [object Object];
// docs/differences.md)
const tree = (rule, names = true) => {
  const out = [names ? Object.prototype.toString.call(rule).slice(8, -1) : '', rule.type];
  if ('selectorText' in rule) out.push(rule.selectorText);
  if ('conditionText' in rule) out.push(rule.conditionText);
  if (rule.style) out.push(rule.style.cssText);
  if (rule.parentRule)
    out.push(names ? Object.prototype.toString.call(rule.parentRule).slice(8, -1) : rule.parentRule.type);
  if (rule.cssRules) out.push([...rule.cssRules].map((r) => tree(r, names)));
  return out;
};
const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};
const rulesOf = (w, css, names = true) => [...sheetOf(w, css).cssRules].map((r) => [r.cssText, tree(r, names)]);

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

// getComputedStyle() with nested rules (jsdom 31): a nested rule's & is
// :is() of its parent's selectors; declarations after a nested rule apply
// with the parent's selectors, each with its own specificity; group rules
// in a style rule apply where they hold; an @scope rule's own declarations
// apply to its root, and a nested @scope's start is relative to its
// parent.
const CASCADE_PAGE =
  '<div id="x" class="a"><p class="b"><span class="c"></span></p></div><p class="c"></p><div class="b"><div class="a"><p class="b"></p></div></div>';
const colors = (w) =>
  [...w.document.body.querySelectorAll('*')].map((el) => w.getComputedStyle(el).color).join(' ') +
  ` ${w.getComputedStyle(w.document.querySelector('.a'), '::before').color}`;
const CASCADE31 = [
  '.a { color: red; .b { color: blue } }',
  '.a { color: red; .b { } color: green }',
  '.a { .b { color: blue } } .b { color: red }',
  '.b { color: red } .a { .b { color: blue } }',
  '.a, #x { .b { color: blue } } .a .b { color: red }',
  '.a { color: red; .x { } color: green } .a.a { color: blue }',
  '.a, #x { color: red; .q {} color: green } .a.a { color: blue }',
  '.a, #x { color: red; .q {} color: green } #x.a { color: blue }',
  '.a { .b, #x { color: blue } } .b.b.b { color: red }',
  '.a { @media screen { color: blue } @media print { color: red } }',
  '.a { @media screen { @supports (color: red) { .b { color: blue } color: green } } }',
  '.a { .b & { color: blue } } .c { .b & { color: green } }',
  '.a { & { color: blue } } .b { && { color: green } }',
  '.a { > .b { color: blue } + .c { color: green } }',
  '.a { .b { .c { color: blue } } }',
  '.a { .b { & & { color: blue } } } .b { .a & { color: green } }',
  '.a { color: red !important; .x {} color: blue }',
  '.a { .b { color: blue !important } } .b { color: red !important }',
  '.a { &.a { color: blue } } .a.a { color: red }',
  '.a { :is(&) { color: blue } } .c { :not(&) { color: green } }',
  '@scope (.a) { color: blue } @scope (.c) { .b { color: green } }',
  '@scope (.a) { .b { & .c { color: blue } } }',
  '.a { @scope (.b) { color: blue } }',
  '.a { @scope (& > .b) { color: blue } } .b { @scope (.c) to (.c) { color: green } }',
  '.a { --v: red; .b { color: var(--v) } }',
  '.a { @layer x { color: blue } color: red } .b { @layer y { .c { color: blue } } } .b .c { color: green }',
  '.a { &::before { color: blue } }',
  '.a::before { .b { color: blue } }',
  '.a { @starting-style { color: blue } @container (min-width: 1px) { color: green } }',
  '& { color: red } & .b { color: blue }',
];
for (const css of CASCADE31)
  parity(
    `CSS Nesting (jsdom 31): getComputedStyle() with ${css}`,
    (w) => {
      w.document.body.innerHTML = CASCADE_PAGE;
      sheetOf(w, css);
      return colors(w);
    },
    { jsdom: 31 },
  );

// The computed values follow the nested rules as the CSSOM changes them.
parity(
  'CSS Nesting (jsdom 31): getComputedStyle() after nested rules change',
  (w) => {
    w.document.body.innerHTML = CASCADE_PAGE;
    const [rule] = sheetOf(w, '.a { }').cssRules;
    const out = [colors(w)];
    rule.insertRule('.b { color: blue }', 0);
    out.push(colors(w));
    rule.insertRule('color: green', 1);
    out.push(colors(w));
    rule.cssRules[0].selectorText = '.c';
    out.push(colors(w));
    rule.cssRules[1].style.color = 'red';
    out.push(colors(w));
    rule.deleteRule(0);
    out.push(colors(w));
    rule.selectorText = '.b';
    out.push(colors(w));
    return out;
  },
  { jsdom: 31 },
);

// jsdom 29 and 30 (29.1.1, 30.1.x): nested style rules relative to their
// parent as written (& before each selector with none, once the list is
// taken; otherwise before the whole text), declarations after a rule as
// two CSSNestedDeclarations at most (the first one, then the others up to
// the next rule, also when none is valid), @keyframes, @page and
// @counter-style kept there, statements of the group rules as rules with
// an empty block. Their cascade applies no nested rule.
const NESTED30 = [
  '.a { color: red; .b { color: blue; } }',
  '.a { color: red; &.b { color: blue; } margin: 0 }',
  '.a { .b & { color: blue } > .c { color: blue } + .d {} ~ .e {} }',
  '.a { div {} div:hover {} :hover {} ::before {} &::before {} && {} }',
  // (a list taken: each selector trimmed of white space and comments;
  // one refused: & before the whole text)
  '.a { .b ,.c,  .d {} & .b , .c & {} .b/* x */,.c {} .b, {} .b,.c, {} }',
  '.a { .b!!, .c {} &!! {} .b!! /* x */ {} .b, /* x */ {} , &.c {} .d,,.e {} }',
  '.a { /* c */ .b {} .c /* d */ {} .b/*&*/.c {} /*&*/.b {} [x="&"] {} .c\\& {} }',
  '.a { .b   >   .c {} > > .b, .c {} .b >, .c {} #1, .c {} a|b|c, .c {} [x=y z], .c {} }',
  '.a { 1.b, .c {} -.b, .c {} "s", .c {} .b 5px, .c {} [x!=y], .c {} [], .c {} .b:, .c {} }',
  '.a { :is(), .c {} :is(.b!!), .c {} :not(.b, .c), .c {} :hover(.b!!), .c {} :has(> .b), .c {} }',
  '.a { :nth-child(2n of .b), .c {} :nth-child( 2n + 1 ), .c {} :nth-child(2 n), .c {} :nth-child(foo), .c {} }',
  '.a { :lang(en), .c {} :lang(!), .c {} :is(.b, ), .c {} :not(.b,,.c), .c {} }',
  // (before the first rule, a name and a colon start a declaration, up to
  // its ;: with a {} block, a rule of that block's declarations, the rest
  // dropped)
  '.a { color:hover { x: y } font: { family: x } } .b { div:hover {} .c {} } .d { color :hover {} @media screen {} .c {} }',
  '.a { color: { a } .c {} ; .d {} } .b { color:hover {} "x;" .c {}; .d {} } .e { --x:hover {} .c {} }',
  '.a { color:hover { color: red; .x {} margin: 0 } } .b { color: red; font: { family: x } .c {} }',
  '.a { color:hover {} margin: 0; padding: 0 } .b { color:hover {} .c {} margin: 0; padding: 0 } .c { color:hover {} margin: 0 .c {} }',
  '.a { color:hover {} bogus: 1 } .b { color:hover {} margin: 0 !important } .c { color:hover {} @media screen; margin: 0 }',
  '.a { @media screen { color:hover {} .c {} } } .b { .c {} --x: { a } } .d { .e {} color:hover {} .c {}; .d {} }',
  // (declarations after a rule)
  '.a { color: red; .b { color: blue } margin: 0; .c { color: green } padding: 0 }',
  '.a { .b {} margin: 0; padding: 0; color: red }',
  '.a { .b {} margin: 0; bogus: 1; padding: 0 }',
  '.a { .b {} bogus: 1; margin: 0; bogus: 2; padding: 0 }',
  '.a { .b {} x: 1; y: 2; z: 3 } .c { .d {} bogus: 1 }',
  '.a { .b {} bogus; margin: 0 } .c { .d {} ; ; bogus ; } .e { .f {} : 1 }',
  '.a { .b {} ; margin: 0; padding: 0 } .c { .d {} margin: 0 padding: 0; top: 0 } .e { .f {} /* x */ margin: 0; padding: 0 }',
  '.a { .b {} bogus; margin: 0; padding: 0 } .c { .d {} ;; margin: 0; padding: 0; .e {} ; top: 0; left: 0 }',
  '.a { @media screen { .b {} ; margin: 0; padding: 0 } } .c { @layer x; color: red; margin: 0 }',
  '.a { @media screen {} color: red; margin: 0 } .b { .c {} @layer x; color: red; margin: 0 }',
  '.a { .b {} color: red; @font-face { font-family: x } margin: 0; padding: 0 }',
  '.a { color: red; bogus: 1; margin: 0; .b {} } .c { color: red; @font-face { font-family: x } margin: 0 }',
  '.a { color: red !important; .b { color: blue } color: green !important }',
  '.a { --x: 1; .b { --y: 2 } --z: 3; --w: { .b { } }; .c { color: blue } }',
  // (group rules in a style rule, and what they keep)
  '.a { color: red; @media (min-width: 1px) { padding: 1px; .b { color: blue; } } }',
  '.a { @media screen { margin: 0; bogus: 1; padding: 0 } @media print { bogus: 1 } }',
  '.a { @media screen { .b {} margin: 0; padding: 0 } @media screen { color: red; @font-face {} margin: 0 } }',
  '.a { @supports (display: grid) { color: blue } @container x (min-width: 1px) { .b { } } }',
  '.a { @layer x { color: blue } @layer { color: red } @layer x, y; color: red; @layer y { } }',
  '.a { @media screen { .b { @media print { color: red } } } @media screen { } }',
  '.a { @keyframes k { from { color: red } } @page { margin: 0 } @counter-style x { system: cyclic } }',
  '.a { @keyframes k; @page; @counter-style x; @-webkit-keyframes k { } @-moz-keyframes k { } @-o-keyframes k { } }',
  '.a { @media screen; @supports (color: red); @container x; @scope; @scope (.b); @media; @layer; @font-face; color: red }',
  '.a { @font-face { font-family: x } @import url(x.css); @namespace x url(y); @property --x { syntax: "*"; inherits: false } }',
  '.a { @starting-style { color: red } @font-feature-values x { @swash { a: 1 } } @position-try --x { top: 0 } @unknown x { } }',
  '.a { @media screen { @font-face { font-family: x } @page { } } }',
  // (@scope: its block a nesting context in a style rule only)
  '.a { @scope (.b) to (.c) { color: red; .d { } & .e { } } }',
  '.a { @scope (.b) { @font-face { font-family: x } @keyframes k { } @layer x; @starting-style { } color: red } }',
  '@scope (.a) { color: red; .b { color: blue } margin: 0 } @scope (.a) { .b { .c {} } & .d {} }',
  '@scope (.a) { @media screen { color: red; .b {} } } .a { @media screen { @scope (.b) { color: red } } }',
  '@media screen { .a { .b { color: blue } color: red } } @media screen { color: red; .a { } margin: 0 }',
  '& { color: red } & .b { color: blue } .a { .b { color: blue }',
  '.a { .b { color: red; .c { } margin: 0 } }',
  // (#429 review: an @scope rule between, comments and white space before
  // the colon, a priority after a rule, a block left open, url() tokens,
  // comments in a selector, |= outside an attribute)
  '.a { @scope (.b) { @media screen { color:red; .c {} } } } .d { @scope (.e) { .f {} } }',
  `.a { color${' '.repeat(252)}:red; .b {} } .c { color/**/: red; .d {} }`,
  '.a { .b {} color: red !bad; margin:0 } .c { --x: url(data:/*); .d {} }',
  '.a { .b/* a /* b */, .c {} :hover(x/*)*/), .c {} a |= b {} .c {} }',
  '.a { @container (width > 1px); @container x; @layer x; }',
  '.a { a:hover {color:red',
  // (old hacks before a name in a tail: a declaration there, not valid)
  '.a { .b {} *color: red; margin: 0 } .c { .d {} #x: 1; +y: 2; /z: 3; top: 0 } .e { .f {} **x: 1; top: 0 }',
];
// (jsdom 29 and 30 report "Could not parse CSS stylesheet" for most of
// these, which warpdom does not: docs/differences.md; other messages are
// still compared)
const quiet = (f) => {
  const log = console.error;
  console.error = (...args) => {
    if (!String(args[0]).startsWith('Could not parse CSS stylesheet')) log(...args);
  };
  try {
    return f();
  } finally {
    console.error = log;
  }
};
for (const jsdom of [29, 30])
  for (const css of NESTED30)
    parity(`CSS Nesting (jsdom ${jsdom}): ${css}`, (w) => quiet(() => rulesOf(w, css)), { jsdom });
// Selector lists through replaceSync(), where a line break can be CRLF,
// and one nested past the call stack's depth (refused, as in jsdom).
for (const jsdom of [29, 30])
  parity(
    `CSS Nesting (jsdom ${jsdom}): nested selector lists in replaceSync()`,
    (w) => {
      const deep = `${':is('.repeat(3000)}.b${')'.repeat(3000)}`;
      return ['.a { [x="a\\\r\nb"], .c {} }', `.a { ${deep}, .c {} }`].map((css) => {
        const sheet = new w.CSSStyleSheet();
        quiet(() => sheet.replaceSync(css));
        return sheet.cssRules[0].cssRules[0].selectorText.slice(-20);
      });
    },
    { jsdom },
  );

// jsdom 27.1 to 28 (27.4.0, 28.1.0; @acemir/cssom): nested style rules
// relative to their parent (& before each selector with none), the
// declarations after a rule as CSSNestedDeclarations unless the rule's
// selector starts with ., : or a backslash (after & and white space),
// which drops the declarations after it; in a group rule there, a
// selector made relative after declarations or when it does not start
// with ., #, [ or *. Their cascade applies no nested rule.
const NESTED28 = [
  '.a { color: red; .b { color: blue; } } .c { color: red; & .b { color: blue; } }',
  '.a { color: red; &.b { color: blue; } margin: 0 }',
  '.a { .b & { color: blue } > .c { color: blue } + .d {} ~ .e {} }',
  '.a { div {} div:hover {} :hover {} ::before {} &::before {} && {} }',
  '.a { .b ,.c,  .d {} & .b , .c & {} .b/* x */,.c {} .b, {} .b,.c, {} , &.c {} .d,,.e {} }',
  '.a { .b!!, .c {} &!! {} 1.b {} |b {} "a,b" {} .b ) {} :is(.b {} }',
  '.a { /* c */ .b {} .c /* d */ {} .b/*&*/.c {} /*&*/.b {} [x="&"] {} .c\\& {} }',
  '.a { .b   >   .c {} :is(.b, .c) {} [x=","] {} .b\\, .c {} .b & .c, .d {} }',
  // (declarations after a rule: kept after one whose selector does not
  // start with ., : or \, dropped after one that does, up to an @media,
  // @supports, @container, @layer, @starting-style or @scope block)
  '.a { &.b {} margin: 0; .c {} padding: 0 } .d { .e & {} margin: 0 } .f { > .g {} margin: 0 }',
  '.a { div {} margin: 0 } .b { :hover {} margin: 0 } .c { & .d {} margin: 0 } .e { & div {} margin: 0 }',
  '.a { #b {} margin: 0 } .c { [x] {} margin: 0 } .d { * {} margin: 0 } .e { -x {} margin: 0 }',
  '.a { &  .b {} margin: 0 } .c { & /*x*/ .d {} margin: 0 } .e { \\.f {} margin: 0 } .g { & ::before {} margin: 0 }',
  '.a { .b, div {} margin: 0 } .c { div, .d {} margin: 0 } .e { &:hover {} margin: 0 } .f { && .g {} margin: 0 }',
  '.a { .b {} .c {} margin: 0 } .d { &.b {} &.c {} margin: 0 } .e { .b {} &.c {} margin: 0 }',
  '.a { .b {} margin: 0; .c {} .d {} top: 0 } .e { .b {} x .c {} margin: 0 } .f { .b {} x; .c {} .d {} }',
  '.a { .b {} margin: 0 .c {} } .d { .b {} @media screen { color: red } top: 0 } .e { .b {} margin: 0; @media screen { } top: 0 }',
  '.a { .b {} @layer x { } margin: 0 } .c { .b {} @layer x; margin: 0 } .e { .b {} @font-face { } margin: 0 }',
  '.a { @media x {} color: red } .b { @page {} color: red } .c { @page {} .b {} color: red }',
  '.a { &.b {} margin: 0; bogus: 1; padding: 0 } .c { &.b {} bogus: 1 } .d { &.b {} margin: 0 !important; color: red }',
  '.a { &.b {} margin: 0; @media screen { } padding: 0 } .c { &.b {} margin: 0; @font-face { } padding: 0 } .d { &.b {} margin: 0; @layer x; padding: 0 }',
  '.a { &.b {} margin: 0; .c!! {} padding: 0 } .d { .b!! { color: blue } .c { color: green } }',
  '.a { color: red !important; .b { color: blue } color: green !important } .c { --x: 1; &.b { --y: 2 } --z: 3 }',
  // (an item that is no declaration, or an empty one right after a rule:
  // the next item dropped)
  '.a { &.b {} x; padding: 0 } .c { &.b {} x; y; padding: 0 } .d { &.b {} margin: 0; x; padding: 0 } .e { &.b {} : 1; margin: 0 }',
  '.b { color: red; x; margin: 0; .c {} } .d { color: red; x; margin: 0; &.c {} top: 0 }',
  '.a { x; .b {} margin: 0 } .c { x; margin: 0; .b {} } .d { color: red; x; div {} margin: 0 } .e { x; @media screen {} margin: 0 }',
  '.a { &.b {}; } .c { &.b {}; margin: 0 } .d { &.b {} ; ; margin: 0 } .e { &.b {} margin: 0;; top: 0 } .f { &.b {}; .c {} .d {} }',
  '.a { color: red; ; margin: 0; .d {} } .b { ; color: red; .d {} } .e { color: red; bogus: 1; margin: 0; .f {} }',
  // (group rules in a style rule)
  '.a { color: red; @media (min-width: 1px) { padding: 1px; .b { color: blue; } } }',
  '.a { @media screen { .b {} .c {} } } .d { @media screen { color: red; .b {} .c {} } } .e { @media screen { .b {} color: red; .c {} } }',
  '.a { @media screen { color: red; .b {} margin: 0; .c {} } } .d { @media screen { &.b {} .c {} } } .e { @media screen { div {} .c {} } }',
  '.a { @media screen { #b {} [x] {} * {} > .b {} :hover {} -x {} _x {} \\.b {} ::before {} } }',
  '.a { @media screen { .b, div {} div, .b {} } } .c { @media screen { x; .b {} } } .d { @media screen { color: red; x; .b {} .c {} } }',
  '.a { @media screen { .b {} x; .c {} .d {} } } .e { @media screen { color: red; x; margin: 0 } } .f { @media screen { color: red } margin: 0 }',
  '.a { @media screen { margin: 0; bogus: 1; padding: 0 } @media print { bogus: 1 } } .b { @media screen { .c {} bogus: 1 } }',
  '.a { @media screen { .b {} margin: 0; padding: 0 } @media screen { color: red; @font-face {} margin: 0 } }',
  '.a { @supports (display: grid) { color: blue } @container x (min-width: 1px) { .b { } } }',
  '.a { @layer x { color: blue; .b {} } @layer { color: red } @layer x, y; color: red; @layer y { } }',
  '.a { @container (width > 1px) { color: red; .b {} } }',
  '.a { @media screen { .b { @media print { color: red } } } @media screen { } @media screen { @media print { .b {} } } }',
  '.a { @page { margin: 0 } @counter-style x { system: cyclic } } .b { @page; @counter-style x; color: red }',
  '.a { @media; @layer; @layer x y; @font-face; color: red } .b { @import url(x.css); @namespace x url(y); color: red }',
  '.a { @font-face { font-family: x } @property --x { syntax: "*"; inherits: false } @function --f() { result: 1 } @unknown x { } }',
  '.a { @media screen { @font-face { font-family: x } @page { } } }',
  // (@scope in a style rule: its selectors as written)
  '.a { @scope (.b) to (.c) { color: red; .d { } & .e { } div {} } }',
  '.a { @scope (.s) { color: red; .b {} } } .c { @scope (.b) { .c { color: red } } }',
  // (a style rule in a style rule is dropped when a group rule in it holds a style rule)
  '.a { .x { @media screen { .b {} } } } .c { div { @media screen { color: red } } } .d { .x { @supports (x: y) { color: red } } }',
  '.a { .x { @media screen { @media print { .b {} } } } } .c { .x { .y { @media screen { .b {} } } } }',
  '.a { .x { @media screen { color: red; @supports (x: y) { } } } } .c { @media screen { .x { @media print { } } } }',
  '@media screen { .a { @media print { color: red } } } @media screen { .a { .b { @media print { color: red } } } }',
  '.a { .b { .c { color: blue } } } .d { div { .y { } } } .e { .b { color: red; .c { } margin: 0 } }',
  '.a { --x: { .b { } }; .c { color: blue } } .d { color:hover { x: y } } .e { font: { family: x } }',
  '.a { .b { color: blue } ; ; color: red ; } .c { .b { color: blue }',
  // (#432 review: @scope outside style rules, which keeps @font-face and
  // @layer statements and leaves out a run an at-rule ends)
  '@scope (.a) { color: red; @layer x; } @scope (.a) { color: red; @font-face { font-family: x } margin: 0 }',
  '@scope (.a) { color: red; .b { color: blue } margin: 0 } @scope (.a) { div {} color: red; div {} }',
  '@scope (.a) { .b { color: red; .c {} margin: 0 } } @scope (.a) { color: red; @layer x {} margin: 0 }',
];
// (#432 review: deleteRule() leaving only empty CSSNestedDeclarations)
for (const jsdom of [27, 28])
  parity(
    `CSS Nesting (jsdom ${jsdom}): deleteRule() down to empty declarations`,
    (w) =>
      ['.a { &.b {} bogus: 1 }', '.a { color: red; &.b {} bogus: 1 }', '.a { &.b {} }'].map((css) => {
        const rule = quiet(() => sheetOf(w, css)).cssRules[0];
        rule.deleteRule(0);
        return [rule.cssRules.length, rule.cssText];
      }),
    { jsdom },
  );
for (const jsdom of [27, 28])
  for (const css of NESTED28)
    parity(`CSS Nesting (jsdom ${jsdom}): ${css}`, (w) => quiet(() => rulesOf(w, css, false)), { jsdom });

// The rule's own declarations are those before its first rule, and the
// nested rules do not apply (jsdom 27.1 to 30).
const CASCADE30 = [
  '.a { color: red; .b { color: blue } }',
  '.a { .b { color: blue } ; ; color: red ; }',
  '.a { @media screen; color: red }',
  '.a { color: red; @font-face { font-family: x } margin: 0 }',
  '.a { color: red; .b { } color: green }',
  '.a { @media screen { color: blue } }',
];
// (jsdom 27.1 to 28 read an @media statement there to the next {:
// docs/differences.md)
for (const jsdom of [27, 28, 29, 30])
  for (const css of jsdom < 29 ? CASCADE30.filter((c) => !c.includes('@media screen;')) : CASCADE30)
    parity(
      `CSS Nesting (jsdom ${jsdom}): getComputedStyle() with ${css}`,
      (w) => {
        w.document.body.innerHTML = CASCADE_PAGE;
        const style = quiet(() => sheetOf(w, css)).cssRules[0].style.cssText;
        return [style, colors(w)];
      },
      { jsdom },
    );
