// Unknown pseudo-classes in style rules, jsdom 20 to 31 (#397): measured
// black box against 20.0.3 to 31.0.1. In the DOM API an unknown
// pseudo-class throws. In the cascade before 31 it matches no element
// (jsdom 20 to 22, 24 to 26, 29 and 30; :not() of one matches every
// element), or matching stops where it is reached and the rule applies to
// that element through none of its selectors (23, 27 and 28). jsdom 31
// drops the rule. jsdom 23, 27, 28 and 29's cascade, and 27 to 30's DOM
// API, know the names in lower case only.
import { parity } from './parity.js';

const RULES = [
  '.k, #x:foo',
  '#x:foo, .k',
  'div:not(:foo)',
  ':not(:foo)',
  'div:is(:foo)',
  'div:is(.k, :foo)',
  'div:where(:foo, .k)',
  'div:has(:foo)',
  '.k:foo(bar)',
  '.k, :foo(bar)',
  '.k, ::foo',
  '.k, :hover:foo',
  '.k:not(.z, :foo)',
  '.k:-webkit-foo',
  '.k, :-moz-foo',
  'div:not(:foo) , .z',
  // (where matching stops: jsdom 23, 27 and 28 throw only once the unknown
  // pseudo-class is reached, compounds right to left, a compound's tests
  // in order)
  '.k, #k:foo',
  '.k, #zz:foo',
  '.k, .k:foo',
  '.k, span:foo',
  '.k, div:foo',
  '.k, :foo:hover',
  '.k, :first-child:foo',
  '.k, [title]:foo',
  '.k, #zz :foo',
  '.k, :foo #zz',
  '.k:foo, #k',
  '.k, #x:not(:foo)',
  // (names: functional, with an argument, prefixed, in other cases)
  '.k, :foo()',
  '.k, :hover(x)',
  '.k, :-foo',
  '.k, :FOO',
  '.k, :Hover',
  '.k, :First-Child',
  '.k, :NOT(.zz)',
  '.k, :nth-CHILD(1)',
  '.k, :Is(.zz)',
  '.k, :-webkit-autofill',
  '.k, :focus-visible',
  // (inside other pseudo-classes)
  '#x, :has(:foo)',
  '#x, :has(> :foo)',
  '#x, div:has(:foo)',
  '#x, :is(:foo)',
  '#x, :where(.zz, :foo)',
  '#x, :not(:is(:foo))',
  '#x, :is(p :foo)',
  '#x, :foo:is(.zz)',
  '#x, :nth-child(2n of :foo)',
  '#x, :not(.zz, :foo)',
  // (pseudo-elements: jsdom 23 drops a rule with one 27 to 30 do not know)
  '.k, #x::before',
  '.k, #x::marker',
  '.k, #x::foo',
  '.k, #zz::foo',
  '.k, #x::BEFORE',
  '.k, #x::part(x)',
];

for (const jsdom of [20, 22, 23, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: a style rule with an unknown pseudo-class`,
    (w) => {
      // (one rule at a time. jsdom 28 can throw a TypeError in
      // getComputedStyle, Specificity.max, for every rule after
      // :nth-child(2n of :foo) once a garbage collection has run between
      // them: 1 in 40 runs, 3 in 10 with a collection after each rule, none
      // without that rule; so 28 goes without it)
      const d = w.document;
      d.body.innerHTML = '<div class="k" id="k"></div><div id="x"><p id="p"></p></div>';
      const styled = { k: [], x: [], p: [] };
      for (const rule of RULES) {
        if (jsdom === 28 && rule.includes(' of :foo')) continue;
        d.head.innerHTML = `<style>${rule} { --r: 1 }</style>`;
        for (const id of ['k', 'x', 'p'])
          if (w.getComputedStyle(d.getElementById(id)).getPropertyValue('--r').trim() === '1') styled[id].push(rule);
      }
      return [styled.k, styled.x, styled.p];
    },
    { jsdom },
  );
}

// (jsdom 31 throws a TypeError in getComputedStyle for this one)
for (const jsdom of [20, 23, 26, 27, 28, 29, 30]) {
  parity(
    `jsdom ${jsdom}: an unknown pseudo-class in :not() in :is()`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>#x, :is(:not(:foo)) { --a: 1 } #x, :is(.zz:not(:foo)) { --b: 1 }</style>';
      d.body.innerHTML = '<div id="k"></div><div id="x"></div>';
      return ['k', 'x'].map((id) => {
        const cs = w.getComputedStyle(d.getElementById(id));
        return [cs.getPropertyValue('--a').trim(), cs.getPropertyValue('--b').trim()];
      });
    },
    { jsdom },
  );
}

const outcome = (f) => {
  try {
    return f();
  } catch (e) {
    return `${e.name}: ${e.message}`;
  }
};

// (querySelectorAll: jsdom 30's matches() and closest() take :First-Child
// and the others but :HOVER, and jsdom 20's matches('DIV') is false; not
// modeled)
for (const jsdom of [20, 23, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: pseudo-class names in other cases in the DOM API`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div id="k"></div>';
      return [':HOVER', ':First-Child', ':NOT(.a)', ':Is(div)', ':nth-CHILD(1)', ':hover', ':first-child'].map((s) => [
        s,
        outcome(() => d.querySelectorAll(s).length),
      ]);
    },
    { jsdom },
  );
}
