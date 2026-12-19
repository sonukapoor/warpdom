// Keyframes in jsdom 27.1 to 28 (black box 27.4.0 and 28.1.0; #430,
// #208): a keyframe's keyText is its selector as written, comments and
// white space left out, and is not checked (x, 10px and 150% are kept);
// it is the keyframe's own data property, which takes any value. A
// keyframes rule's text has one keyframe per line, indented, with the
// at-rule's vendor prefix and the name as written. findRule() and
// deleteRule() compare keys trimmed and in lower case, from as 0% and to
// as 100%; findRule() finds the last, deleteRule() removes the first.
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

const SHEETS = [
  '@keyframes k { from { color: red } }',
  '@keyframes k { from {} to { color: red } }',
  '@keyframes k { 0% { color: red } 50%,75% { top: 0 } TO { left: 0 } }',
  '@keyframes k {}',
  '@-webkit-keyframes k { from { color: red } }',
  '@-moz-keyframes k { to { color: red } }',
  '@-o-keyframes k { to { color: red } }',
  '@keyframes "k" { from { color: red } }',
  '@keyframes  k  { from { color: red } }',
  '@keyframes { from { color: red } }',
  '@keyframes k { 10% ,  20% { color: red } }',
  '@keyframes k {   From   { color: red } }',
  '@keyframes k { from/*c*/ { color: red } }',
  '@keyframes k { from /*c*/, to { color: red } }',
  '@keyframes k { 10%  20% { color: red } }',
  '@keyframes k { , 10% { color: red } }',
  '@keyframes k { 10.0% { color: red } }',
  '@keyframes k { -5% { color: red } 150% { top: 0 } x { left: 0 } 10px { right: 0 } }',
  '@keyframes k { from{color:red;top:0} }',
  '@keyframes k { from { color: red } from { top: 0 } }',
  '@media print { @keyframes k { from { color: red } } }',
  '.a { @keyframes k { from { color: red } } }',
  // (comments are read once, white space left out outside strings only;
  // #440 review)
  '@keyframes k { //**/*x*/ {color:red} }',
  '@keyframes k { /*a*/from/*b*/ {color:red} }',
  '@keyframes k { "a b" {color:red} }',
  '@keyframes k { 1\u00a02% {color:red} }',
  '@keyframes k { 10%\n20% {color:red} }',
  // (the name: white space left out, a CSS-wide keyword or none quoted)
  '@keyframes none {}',
  '@keyframes initial {}',
  '@keyframes INHERIT {}',
  '@keyframes "none" {}',
  '@keyframes revert-layer {}',
  '@keyframes unset {}',
  '@keyframes revert {}',
  '@keyframes default {}',
  '@keyframes a b {}',
  '@keyframes a/**/b {}',
  '@keyframes "a b" {}',
  '@keyframes "" {}',
  '@keyframes "initial" {}',
];

for (const jsdom of [27, 28]) {
  parity(
    `a keyframes rule's text and its keyframes' keys (jsdom ${jsdom})`,
    (w) =>
      SHEETS.map((css) => {
        const rule = sheetOf(w, css).cssRules[0];
        const keyframes = rule.cssRules ? [...rule.cssRules] : [];
        return [rule.cssText, rule.name, keyframes.map((k) => [k.keyText, k.cssText])];
      }),
    { jsdom },
  );

  parity(
    `a keyframe's keyText is its own data property (jsdom ${jsdom})`,
    (w) => {
      const rule = sheetOf(w, '@keyframes k { from { color: red } to { top: 0 } }').cssRules[0];
      const [from, to] = rule.cssRules;
      const own = Object.getOwnPropertyDescriptor(from, 'keyText');
      const proto = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(from), 'keyText');
      from.keyText = 'TO';
      const a = [from.keyText, rule.cssText];
      from.keyText = 'bogus';
      const b = [from.keyText, rule.cssText];
      to.keyText = 5;
      return [own, proto === undefined, a, b, to.keyText, typeof to.keyText, rule.cssText];
    },
    { jsdom },
  );

  parity(
    `findRule(), deleteRule() and appendRule() with keys as written (jsdom ${jsdom})`,
    (w) => {
      const find = (css, keys) => {
        const rule = sheetOf(w, css).cssRules[0];
        return keys.map((k) => rule.findRule(k)?.cssText ?? null);
      };
      const deleted = (css, keys) => {
        const rule = sheetOf(w, css).cssRules[0];
        return keys.map((k) => {
          rule.deleteRule(k);
          return rule.cssText;
        });
      };
      const appended = sheetOf(w, '@keyframes k { }').cssRules[0];
      appended.appendRule('FROM { color: blue }');
      appended.appendRule('10% , 20%{top:0}');
      appended.appendRule('x {top:0}');
      appended.appendRule('150% {top:0}');
      const renamed = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
      renamed.name = 'x y';
      const inserted = sheetOf(w, '');
      inserted.insertRule('@-webkit-keyframes k { FROM { color: red } }');
      return [
        find('@keyframes k { from { color: red } TO { top: 0 } }', ['0%', 'from', 'FROM', ' from ', '100%', 'to']),
        find('@keyframes k { from,to { color: red } }', ['0%,100%', 'from,100%', 'FROM,TO']),
        find('@keyframes k { 10% , 20% { color: red } }', ['10%,20%', '10%, 20%', '20%,10%']),
        find('@keyframes k { x { color: red } 150% { top: 0 } 10.0% { left: 0 } }', ['x', 'X', '150%', '10%', '10.0%']),
        find('@keyframes k { from { color: red } 0% { color: blue } }', ['from', '0%']),
        deleted('@keyframes k { from { color: red } 0% { color: blue } }', ['0%', 'from']),
        deleted('@keyframes k { from { color: red } TO { top: 0 } }', ['0%', 'to']),
        appended.cssText,
        renamed.cssText,
        inserted.cssRules[0].cssText,
      ];
    },
    { jsdom },
  );

  // (a falsy key is the empty one; #440 review)
  parity(
    `findRule() and deleteRule() with falsy keys (jsdom ${jsdom})`,
    (w) => {
      const empty = () => {
        const rule = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
        rule.cssRules[0].keyText = '';
        return rule;
      };
      const found = [null, undefined, 0, false, NaN, ''].map((k) => empty().findRule(k)?.cssText ?? null);
      const deleted = empty();
      deleted.deleteRule(null);
      const set = [0, false].map((v) => {
        const rule = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
        rule.cssRules[0].keyText = v;
        return [rule.findRule('')?.keyText, rule.findRule(String(v))?.keyText ?? null, rule.cssText];
      });
      const renamed = ['none', 'unset', 'INITIAL', 5].map((name) => {
        const rule = sheetOf(w, '@keyframes k {}').cssRules[0];
        rule.name = name;
        return rule.cssText;
      });
      return [found, deleted.cssText, set, renamed];
    },
    { jsdom },
  );

  // (plain objects assigned to cssRules are found and removed too)
  parity(
    `findRule() and deleteRule() with plain objects in cssRules (jsdom ${jsdom})`,
    (w) => {
      const rule = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
      rule.cssRules = [{ keyText: '10%' }, { keyText: 'from' }];
      const found = [rule.findRule('10%')?.keyText, rule.findRule('0%')?.keyText];
      rule.deleteRule('10%');
      return [found, rule.cssRules.map((k) => k.keyText)];
    },
    { jsdom },
  );

  // (its text writes each item's own cssText; #440 review)
  parity(
    `a keyframes rule's text after cssRules is replaced (jsdom ${jsdom})`,
    (w) =>
      [
        (r) => [{ keyText: '10%' }, r.cssRules[0]],
        () => [{ keyText: '10%', cssText: 'zz' }],
        () => [{}],
        () => ['x'],
        () => ({}),
        () => [null],
        // (holes skipped, an empty cssText left out; #440 review)
        () => [{ cssText: '' }, { cssText: 'zz' }],
        () => [{ cssText: 'zz' }, { cssText: '' }],
        () => Array(1),
        () => Array(2),
        () => [{ cssText: '' }],
        () => [{}, {}],
        () => [{ cssText: 'a' }, { cssText: '' }, { cssText: 'b' }],
        () => [{ cssText: 'a' }, {}, { cssText: 'b' }],
        () => [{ cssText: 0 }, { cssText: null }, { cssText: 'b' }],
        () => [, { cssText: 'b' }],
        () => [],
      ].map((make) => {
        const rule = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
        rule.cssRules = make(rule);
        try {
          return [rule.cssText, rule.parentStyleSheet.cssRules[0].cssText];
        } catch (e) {
          return e.name;
        }
      }),
    { jsdom },
  );

  parity(
    `findRule() after a keyText is set (jsdom ${jsdom})`,
    (w) => {
      const rule = sheetOf(w, '@keyframes k { from { color: red } }').cssRules[0];
      rule.cssRules[0].keyText = 'TO';
      const a = [rule.findRule('to')?.keyText, rule.findRule('100%')?.keyText, rule.findRule('from')?.keyText];
      rule.cssRules[0].keyText = 'bogus';
      return [a, rule.findRule('bogus')?.keyText, rule.findRule('0%')?.keyText ?? null];
    },
    { jsdom },
  );
}
