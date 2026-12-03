// Pseudo-elements in selectors, jsdom 20 to 31 (#333): measured black box
// against 20.0.3 to 31.0.1. jsdom 20 to 26 know ::before, ::after,
// ::first-line, ::first-letter (also with one colon, any case),
// ::placeholder, ::selection and ::-webkit-*, none of them functional;
// 27 to 30 add ::backdrop, ::cue, ::cue-region, ::file-selector-button,
// ::marker and ::target-text, take any of them with an argument, and
// ::part() and ::slotted(), case-sensitively, and :-webkit-* with one
// colon. An unknown one throws a SyntaxError in the DOM API (each
// generation's message), and from 27 makes a style rule style nothing.
import { parity } from './parity.js';

const NAMES = [
  'after',
  'before',
  'first-letter',
  'first-line',
  'placeholder',
  'selection',
  'backdrop',
  'cue',
  'cue-region',
  'file-selector-button',
  'marker',
  'target-text',
  'checkmark',
  'highlight',
  'view-transition',
  '-webkit-scrollbar',
  '-webkit-foo',
  '-moz-selection',
  'foo',
  'BEFORE',
  'Before',
  'Placeholder',
];

const SELECTORS = [
  ...NAMES.flatMap((n) => [`::${n}`, `:${n}`, `::${n}(x)`, `div::${n}`]),
  '.a, #x::foo',
  'a ::foo',
  'a::foo::bar',
  '::before::after',
  'a::before b',
  '::bef\\:ore',
  '::-moz-foo',
  ':foo',
  ':foo(x)',
  ':backdrop',
  ':hover',
  'div:not(.x)',
  // (U+00A0 and a hex escape's white space are part of the name; #398
  // review)
  '::foo\u00a0bar',
  ':foo\u00a0bar',
  ':foo\\61 bar',
  '::foo\\61 bar',
  '::\\66oo',
  '::foo\\ bar',
  // (::part() and ::slotted() with an argument only: without one, jsdom 27
  // to 30 throw a TypeError, children is not iterable)
  '::part(x)',
  '::slotted(x)',
];

const outcome = (f) => {
  try {
    const value = f();
    if (value !== null && typeof value === 'object') return `${value.length}`;
    return String(value);
  } catch (e) {
    // (an invalid selector's own message is not compared: warpdom writes
    // the browsers' words, jsdom 20 to 26 have no period, 27 to 30 other
    // words; #397)
    if (/ is not a valid selector\.?$/.test(e.message) || /^Invalid selector /.test(e.message)) return e.name;
    return `${e.name}: ${e.message}`;
  }
};

for (const jsdom of [20, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: pseudo-elements in querySelectorAll, matches and closest`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div id="x" class="a"></div>';
      const x = d.getElementById('x');
      return SELECTORS.map((s) => [
        s,
        outcome(() => d.querySelectorAll(s)),
        outcome(() => x.matches(s)),
        outcome(() => x.closest(s)),
      ]);
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a style rule with an unknown pseudo-element`,
    (w) => {
      const d = w.document;
      d.head.innerHTML =
        '<style>.a, #x::foo { --a: 1 } .b, #x::-webkit-foo { --b: 1 } .c, #x::marker { --c: 1 } .d, #x:before { --d: 1 } .e, #x::BEFORE { --e: 1 }</style>';
      d.body.innerHTML = '<div class="a b c d e"></div>';
      const cs = w.getComputedStyle(d.body.firstChild);
      return ['--a', '--b', '--c', '--d', '--e'].map((p) => cs.getPropertyValue(p).trim());
    },
    { jsdom },
  );
}
