// Setting a rule's cssText (black box 29.1.1, 30.1.2 and 30.1.3; #430):
// in jsdom 29 and 30 the setter converts the value to a string, then
// throws a TypeError naming the rule's implementation class
// (`Cannot set property cssText of #<CSSStyleRuleImpl> which has only a
// getter`), in strict code and sloppy code alike, and the rule is
// unchanged. jsdom 31 converts the value and does nothing else.
import { parity } from './parity.js';

const SHEET = [
  'p { top: 0 }',
  '@media print { p { top: 0 } }',
  '@supports (a: b) { p { top: 0 } }',
  '@font-face { font-family: x }',
  '@keyframes k { from { top: 0 } }',
  '@page { margin: 0 }',
  '@layer a;',
  '@layer b { p { top: 0 } }',
  '@container (width > 0) { p { top: 0 } }',
  '@scope (p) { a { top: 0 } }',
  '@counter-style c { system: cyclic }',
  'p { top: 0; & a { left: 0 } color: red }',
].join('\n');

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

// (V8 writes the rule in its own message, jsdom 27 and 28's, as
// #<CSSStyleRule> for jsdom's rules and [object CSSStyleRule] for
// warpdom's, whose constructors get their names when a window is made:
// listed in docs/differences.md)
const attempt = (f) => {
  try {
    f();
    return 'ok';
  } catch (e) {
    return [e.name, e.message.replace(/\[object (\w+)\]/, '#<$1>')];
  }
};

const rulesOf = (sheet) => {
  const rules = [...sheet.cssRules];
  rules.push(rules[4].cssRules[0], rules[11].cssRules[0], rules[11].cssRules[1]);
  return rules;
};

for (const jsdom of [27, 28, 29, 30, '30.1.3', 31]) {
  parity(
    `setting cssText on each kind of rule (jsdom ${jsdom})`,
    (w) =>
      rulesOf(sheetOf(w, SHEET)).map((rule) => {
        const before = rule.cssText;
        return [rule.constructor.name, attempt(() => (rule.cssText = 'q { left: 1px }')), rule.cssText === before];
      }),
    { jsdom },
  );
}

for (const jsdom of [29, 30, 31]) {
  parity(
    `setting cssText converts the value first (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '@import url(a.css); p { top: 0 }');
      const rule = sheet.cssRules[1];
      return [
        attempt(() => (rule.cssText = Symbol('s'))),
        attempt(
          () =>
            (rule.cssText = {
              toString() {
                throw new Error('from toString');
              },
            }),
        ),
        attempt(() => (sheet.cssRules[0].cssText = '@import url(b.css);')),
        sheet.cssRules[0].href,
        rule.cssText,
      ];
    },
    { jsdom },
  );
}

// CSSRule.prototype's own setter, called on a rule: jsdom 27.1 to 28's
// ignores the value without converting it (#449 review).
for (const jsdom of [27, 28, 29, 31]) {
  parity(
    `CSSRule.prototype's cssText setter called on a rule (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, 'p { top: 0 } @media print { p { top: 0 } }');
      const { set } = Object.getOwnPropertyDescriptor(w.CSSRule.prototype, 'cssText');
      const thrower = {
        toString() {
          throw new Error('from toString');
        },
      };
      return [
        attempt(() => set.call(sheet.cssRules[0], Symbol('s'))),
        attempt(() => set.call(sheet.cssRules[1], thrower)),
        attempt(() => set.call(sheet.cssRules[0], 'q { left: 1px }')),
        sheet.cssRules[0].cssText,
      ];
    },
    { jsdom },
  );
}
