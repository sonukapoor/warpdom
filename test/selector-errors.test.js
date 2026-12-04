// Invalid selectors in the DOM API (#397): measured black box against
// jsdom 20.0.3 to 31.0.1. What is left open at a selector's end is closed,
// as CSS Syntax closes it at the end of the input (a[b, :not(a, a string),
// in every version. A SyntaxError's message is the profile's jsdom's: 31
// says Invalid selector; 27 to 30 Invalid selector and the selector as
// given; 20 to 26 quote it, with no period. jsdom 23 reads selectors as
// 27 to 30 do, but closes neither a string nor an attribute selector with
// no operator, and takes an empty :is() as invalid; its messages are its
// parser's own (not modeled: compared by name only; #401).
import { parity } from './parity.js';

// (left out: [a="] throws in jsdom 30, a:not(:is(b and a[b='c (an open
// string in single quotes) in 27 to 30)
const CLOSED = [
  'a[b',
  'a[b=c',
  'a[b="c',
  ':not(a',
  ':not(a, b',
  ':is(',
  ':is( ',
  ':is()',
  ':where(',
  ':where()',
  // (in jsdom 23, in an item of another too; #402 review)
  ':is(:is(), a)',
  ':where(:where(), a)',
  ':is(a, :is())',
  'a[b]:is(',
  ':is(a',
  'a[b ',
  'a[ b',
  'a[b="',
  'a[b=c i',
  ':nth-child(2',
  ':nth-child(2n+1',
  'div:has(a',
  'a[b]:not(c',
  ':has(>a',
  'a\\',
  // (a comment's text closes nothing; jsdom 27 to 30 take a comment as
  // nothing, 31 as a separator, 20 to 26 not at all; #399 review)
  'a/*[*/',
  'a/**/',
  'a/*x*/b',
  'div/**/>/**/a',
  'a/**/,b',
  '[b=/**/c]',
  'a:not(/**/b)',
  '.x/**/a',
  'a/*',
  'a/*(*/',
  'a /*"*/',
  'a[b/*]*/',
];

// (left out, where jsdom 20 to 26 write something else: #1, .1, 1, 1a, a
// blank one ('' for them), a, and :has() (no quotes), :not( (''), a + + b
// (a++ b), :nth-child(x) and :lang() (unknown pseudo-class); and those
// that are valid in some versions: ,a, a,,b, -, :nth-child(2n+), :has(> ))
const INVALID = [
  'a[',
  '[',
  ']',
  'a]',
  'a)',
  '(',
  '#',
  '.',
  '>a',
  'a>',
  'a >> b',
  '!',
  'a!',
  '@',
  '{',
  'a{}',
  '"x"',
  "'x'",
  'a b ~',
  '*|',
  '|',
  'a|',
  'ns|a',
  '[a=]',
  '[=b]',
  '[a b]',
  '[a=b c]',
  '[a!=b]',
  ':',
  '::',
  'a:',
  ':nth-child()',
  '#a#',
  '..a',
  'a..b',
  'a b c d e f g h ++ i',
  // (line breaks: as preprocessed, and in 20 to 26 as one space, trimmed;
  // #399 review)
  'a[\r=]',
  'a\r[',
  '#\r',
  'a\n[',
  'a\f[',
  'a\r\n[',
  'a  [',
  'a\t[',
  ' a[',
  'a[ ',
];

// (jsdom 23 throws a TypeError for these, Cannot read properties of
// undefined)
const CRASH23 = ['a>', 'a b ~'];

// (a NodeList as its length, an element as its tag name, a boolean or null
// as itself; an error as its name and message, or its name alone; #399
// review)
const outcome = (f, nameOnly = false) => {
  try {
    const value = f();
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value.length === 'number') return value.length;
    return value.localName;
  } catch (e) {
    return nameOnly ? e.name : `${e.name}: ${e.message}`;
  }
};

for (const jsdom of [20, 23, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: what is left open at a selector's end is closed`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div><a b="c"></a><p></p></div>';
      const a = d.querySelector('a');
      const named = jsdom === 23;
      return CLOSED.map((s) => [
        s,
        outcome(() => d.querySelectorAll(s), named),
        outcome(() => d.querySelector(s), named),
        outcome(() => a.matches(s), named),
        outcome(() => a.closest(s), named),
      ]);
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: an invalid selector's message`,
    (w) => {
      const d = w.document;
      const div = d.createElement('div');
      const named = jsdom === 23;
      return INVALID.filter((s) => !named || !CRASH23.includes(s)).map((s) => [
        s,
        outcome(() => d.querySelectorAll(s), named),
        outcome(() => d.querySelector(s), named),
        outcome(() => div.matches(s), named),
        outcome(() => div.closest(s), named),
      ]);
    },
    { jsdom },
  );
}
