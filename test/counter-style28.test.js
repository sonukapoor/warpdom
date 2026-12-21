// @counter-style in jsdom 27.1 to 28 (black box 27.4.0 and 28.1.0; #430):
// the rule keeps its body as written, comments left out, a line feed read
// as a space and runs of white space outside strings as one, trimmed
// ({  } for none); descriptors are not read (no system, symbols, ...: the
// prototype has type, cssText and parse only). The name is the rule's own
// data property, any prelude with no white space (none, "c", 1a are kept).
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

const SHEETS = [
  '@counter-style c { system: cyclic }',
  '@counter-style c { system: cyclic; }',
  '@counter-style c { SYSTEM: cyclic; bogus: 1 }',
  '@counter-style c {  system:   cyclic ;  symbols: a b  }',
  '@counter-style c { system: cyclic; /* x */ symbols: "a" }',
  '@counter-style c {}',
  '@counter-style c { }',
  '@counter-style c { system: cyclic !important }',
  '@counter-style c { x }',
  '@counter-style c { ; ; }',
  '@counter-style c {\n  system: cyclic;\n  symbols: a;\n}',
  '@counter-style c { symbols: "a  b" }',
  '@counter-style c { symbols: url(a  b) }',
  '@counter-style c { a: "}" }',
  '@counter-style c {\tsystem:\tcyclic\t}',
  '@counter-style c { a:\t\tb }',
  '@counter-style c { a:\tb;\tc: d }',
  '@counter-style c { a:\nb }',
  '@counter-style c { a:\r\nb }',
  '@counter-style c { a:\fb }',
  '@counter-style c { a:\u00a0\u00a0b }',
  '@counter-style c { a: "x\ny" }',
  '@counter-style c { a: "a \n b" }',
  '@counter-style c { a: "a\t\tb" }',
  "@counter-style c { a: 'a  b' }",
  '@counter-style c { a: /*x*/ b }',
  '@counter-style c { a:/*x*/b }',
  '@counter-style c { a: "/*x*/" }',
  // (names)
  '@counter-style C { system: cyclic }',
  '@counter-style none { system: cyclic }',
  '@counter-style "c" { system: cyclic }',
  "@counter-style 'c' { system: cyclic }",
  '@counter-style decimal { system: cyclic }',
  '@counter-style inherit { system: cyclic }',
  '@counter-style default { system: cyclic }',
  '@counter-style 1a { system: cyclic }',
  '@counter-style - { system: cyclic }',
  '@counter-style --x { system: cyclic }',
  '@counter-style c(d) { system: cyclic }',
  '@counter-style \u00e9 { system: cyclic }',
  '@counter-style  c  { system: cyclic }',
  '@counter-style c/**/d { system: cyclic }',
  '@counter-style a b { system: cyclic }',
  '@counter-style \\61 b { system: cyclic }',
  '@counter-style "a b" { system: cyclic }',
  '@counter-style { system: cyclic }',
  '@media print { @counter-style c { system: cyclic } }',
  '.a { @counter-style c { system: cyclic } }',
  // (an escaped quote does not close a string; #441 review)
  String.raw`@counter-style d { a: "a\"  b" }`,
  String.raw`@counter-style d { a: 'a\'  b' }`,
];

// parse()'s argument, matched as it is (#441 review)
const PARSED = [
  '@counter-style d { a: /* " */ b  c }',
  123,
  { toString: () => '@counter-style d { a: b }' },
  'prefix @counter-style d { a: b } suffix',
  '@counter-style d/**/e { a: b }',
  '@counter-style d { a: b',
  '@counter-style d{a:b}',
  '@counter-style\nd { a: b }',
  '@counter-style  d  {  a:  b  }',
  '@counter-style d e { a: b }',
  '@counter-style d { a: { b } }',
  '@counter-style d { a: b } @counter-style e { c: d }',
  '@COUNTER-STYLE d { a: b }',
  '@counter-style { a: b }',
  '@counter-styled { a: b }',
  'x@counter-style d { a: b }',
  '@counter-style d { a: "}" }',
  '@counter-style d { a: "x  y"  b }',
  '@counter-style d { a:\nb }',
  '@counter-style "d e" { a: b }',
  '',
  null,
  // (the name stops at a {, and a string is closed by an unescaped quote
  // of its kind: a quote starts one anywhere, after a backslash too;
  // #441 review)
  '@counter-style d{a:{b}}',
  '@counter-style e{x {y}',
  '@counter-style e{{y}',
  '@counter-style e {{y}',
  String.raw`@counter-style e { a: "a\"  b" }`,
  ...[
    String.raw`x\"  y  "z  w"`,
    String.raw`"a\\"  b  "c"`,
    String.raw`'a\'  b'`,
    String.raw`"a\"  b  c`,
    String.raw`\"  a  "  b"`,
    String.raw`"a\'  b"  "c\"  d"`,
    String.raw`"\\\"  x"  y`,
    `'a"  b'  "c'  d"`,
    String.raw`"a\"  b  'c\'  d  "e"  f`,
  ].map((body) => `@counter-style e {${body}  }`),
];

for (const jsdom of [27, 28]) {
  parity(
    `an @counter-style rule's text and name (jsdom ${jsdom})`,
    (w) =>
      SHEETS.map((css) => {
        const rule = sheetOf(w, css).cssRules[0];
        return rule === undefined ? null : [rule.cssText, rule.name, rule.system, rule.symbols];
      }),
    { jsdom },
  );

  parity(
    `an @counter-style rule's shape, name and parse() (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '@counter-style c { system: cyclic }');
      const rule = sheet.cssRules[0];
      const proto = Object.getPrototypeOf(rule);
      const parse = Object.getOwnPropertyDescriptor(proto, 'parse');
      const shape = [
        Object.getOwnPropertyNames(proto).sort(),
        Object.getOwnPropertyDescriptor(rule, 'name'),
        typeof parse.value,
        parse.value.name,
        parse.value.length,
        [parse.writable, parse.enumerable, parse.configurable],
      ];
      rule.name = 'x y';
      const named = rule.cssText;
      const parsed = [rule.parse('@counter-style d {  system:  fixed  }'), rule.name, rule.cssText];
      rule.parse('bogus');
      const bogus = [rule.name, rule.cssText];
      let missing;
      try {
        rule.parse();
      } catch (e) {
        missing = e.name;
      }
      const parsed2 = PARSED.map((text) => {
        const r = sheetOf(w, '@counter-style c { system: cyclic }').cssRules[0];
        try {
          return [r.parse(text) === undefined, r.name, r.cssText];
        } catch (e) {
          return [e.name, e.message, r.name, r.cssText];
        }
      });
      // (on a plain object too)
      const plain = {};
      proto.parse.call(plain, '@counter-style d { a: b }');
      const untouched = {};
      proto.parse.call(untouched, 'bogus');
      sheet.insertRule('@counter-style e {  SYSTEM:  cyclic  }');
      return [shape, named, parsed, bogus, missing, parsed2, plain, untouched, sheet.cssRules[0].cssText];
    },
    { jsdom },
  );
}

for (const jsdom of [27, 28]) {
  // (the body is the rule's own __props, which its text reads; #441 review)
  parity(
    `an @counter-style rule's body is its own __props (jsdom ${jsdom})`,
    (w) => {
      const make = (css = '@counter-style d { a:  b }') => sheetOf(w, css).cssRules[0];
      const rule = make();
      const own = [Object.getOwnPropertyDescriptor(rule, '__props'), Object.keys(rule).includes('__props')];
      const written = ['x: y', '', 5, null, undefined, {}, '  x  '].map((value) => {
        const r = make();
        r.__props = value;
        return [r.cssText, r.parentStyleSheet.cssRules[0].cssText];
      });
      const parsed = make();
      parsed.parse('@counter-style e { c:  d }');
      const afterParse = parsed.__props;
      parsed.__props = 'x: y';
      const removed = make();
      delete removed.__props;
      return [own, make('@counter-style d {}').__props, written, afterParse, parsed.cssText, removed.cssText];
    },
    { jsdom },
  );
}

// (unclosed blocks and strings are read in linear time; #441 review)
test('an @counter-style body with many unclosed { or quotes is read in linear time (jsdom 28)', () => {
  const w = createWindow({ jsdom: '28.1.0' });
  const rule = sheetOf(w, '@counter-style d {}').cssRules[0];
  const timed = (run) => {
    const start = performance.now();
    run();
    const ms = performance.now() - start;
    assert.ok(ms < 150, `${ms} ms`);
  };
  timed(() => rule.parse(`@counter-style a${'{'.repeat(40000)}`));
  assert.equal(rule.name, 'd');
  timed(() => rule.parse(`@counter-style e { "${'\\"'.repeat(40000)} }`));
  assert.equal(rule.name, 'e');
  timed(() => rule.parse(`@counter-style e { '${"\\'".repeat(20000)}${'\\"'.repeat(20000)}" }`));
  timed(() => sheetOf(w, `@counter-style e { a: "${'\\"  '.repeat(20000)} }`));
  // (many headers, none closed)
  timed(() => rule.parse('@counter-style x{'.repeat(8000)));
  assert.equal(rule.name, 'e');
});
