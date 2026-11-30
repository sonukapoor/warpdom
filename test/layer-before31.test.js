// @layer rules and comments after an at-keyword in the profiles before
// jsdom 31 (#366): measured black box against jsdom 20.0.3, 26.1.0,
// 27.4.0, 28.1.0, 29.1.1 and 30.1.2. Before 27.1 there is no layer
// statement; from 27.1 a layer name is dotted identifiers (ASCII ones in
// 27.1 and 28, whose comments are gone first; any in 29 and 30, where a
// comment after the first name drops the rule), and a comment ends the
// at-keyword (@media/**/print is @media).
import { parity } from './parity.js';

const L = String.raw;

const SHEETS = [
  '@layer a;',
  '@layer a, b;',
  '@layer theme, base, components, utilities;',
  '@layer 1a;',
  '@layer a b;',
  '@layer a,;',
  '@layer ,a;',
  '@layer a,,b;',
  '@layer , ;',
  '@layer a . b;',
  '@layer a.b;',
  '@layer a.;',
  '@layer -a;',
  '@layer --a;',
  '@layer A;',
  '@layer a,b ;',
  '@layer é;',
  '@layer initial;',
  '@layer "a";',
  L`@layer a\ b;`,
  L`@layer a\.b;`,
  L`@layer \61;`,
  '@layer a/**/b;',
  '@layer a/**/;',
  '@layer /**/a;',
  '@layer a /**/;',
  '@layer a,/**/b;',
  '@layer a.b { p { color: red } }',
  '@layer { p { color: red } }',
  '@media/**/print { p { color: red } }',
  '@supports/**/(color:red) { p { color: red } }',
  '@keyframes/**/a { from { color: red } }',
  '@font-face/**/{ font-family: a }',
];

const scenario = (w) => {
  const d = w.document;
  return SHEETS.map((text) => {
    d.head.innerHTML = `<style>${text} q {}</style>`;
    return [
      text,
      // (rule types and names: 27 and 28 write @supports and @keyframes
      // text their own way, which is not this test's)
      [...d.styleSheets[0].cssRules].map((r) => [r.constructor.name, r.nameList && [...r.nameList], r.name]),
    ];
  });
};

for (const jsdom of [27, 28, 29, 30])
  parity(`jsdom ${jsdom}: @layer names and comments after an at-keyword`, scenario, { jsdom });

// (a layer block whose name does not read is dropped, as is an at-rule
// whose keyword a comment ends; jsdom 27 and 28 keep the rules inside
// them, not modeled)
const BLOCKS = [
  '@layer a, { p { color: red } }',
  '@layer , { p { color: red } }',
  '@layer ,a { p { color: red } }',
  '@med/**/ia print { p { color: red } }',
  '@layer a b { p { color: red } }',
  '@layer 1a { p { color: red } }',
  '@layer a/**/b { p { color: red } }',
  '@layer a, b { p { color: red } }',
];
for (const jsdom of [29, 30])
  parity(
    `jsdom ${jsdom}: a layer block whose name does not read`,
    (w) => {
      const d = w.document;
      return BLOCKS.map((text) => {
        d.head.innerHTML = `<style>${text} q {}</style>`;
        return [text, [...d.styleSheets[0].cssRules].map((r) => r.cssText)];
      });
    },
    { jsdom },
  );

// (before 27.1: no layer statement; followed by an at-rule, as Tailwind
// writes them. One followed by a style rule becomes part of it in jsdom
// 20 to 26, a rule that matches nothing, not modeled)
for (const jsdom of [20, 26])
  parity(
    `jsdom ${jsdom}: @layer statements are no rule`,
    (w) => {
      const d = w.document;
      return ['@layer a;', '@layer a, b;', '@layer theme, base, components, utilities;', '@layer a b;'].map((text) => {
        d.head.innerHTML = `<style>${text} @media print { q {} }</style>`;
        return [text, [...d.styleSheets[0].cssRules].map((r) => [r.constructor.name, r.type])];
      });
    },
    { jsdom },
  );
