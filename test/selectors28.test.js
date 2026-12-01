// Style rule selectors in jsdom 27.1 to 28 (#380): measured black box
// against jsdom 27.4.0 and 28.1.0. A selector in a sheet or insertRule()
// is checked, and a rule whose selector fails is dropped (insertRule()
// throws); the selectors kept are partly rewritten. The selectorText
// setter keeps any text that is not blank, trimmed.
import { parity } from './parity.js';

const NAMESPACED = [
  'ns|p',
  '\\6e s|p',
  'n\\73|p',
  '\\6es|p',
  'N\\73|p',
  '\\-ns|p',
  '\\31 ns|p',
  '  \\6e s|p',
  '\\6e s|p, a',
  'a, \\6e s|p',
  '\\6e s|p q',
  'a \\6e s|p',
  ':is(\\6e s|p)',
  'ns\\|p',
  'a ns|p',
  'a>ns|p',
  '.c ns|p',
  '.c.ns|p',
  '[a] ns|p',
  'p[ns|a] ns|q',
  'a [ns|b]',
  ':is(ns|p)',
  ':not(ns|p)',
  'a *|p',
  'a |p',
  ':is(*|p)',
  'ns|p, a ns|q',
  'ns|p a',
  'ns|p a ns|q',
  'ns|p x|q',
  'ns|p :is(ns|q)',
  '*|p a ns|q',
  '|p a x|q',
  'a, *|p x|q',
  'x|p a',
];

// (jsdom also logs "Could not parse CSS stylesheet" for each rule it
// drops, which warpdom does not; left out here)
function quiet(scenario) {
  return (w) => {
    const original = console.error;
    console.error = () => {};
    try {
      return scenario(w);
    } finally {
      console.error = original;
    }
  };
}

const SELECTORS = [
  // lists: items trimmed, empty ones dropped, joined with ", "
  'p,q',
  'p , q',
  'p,',
  ',p',
  'p,,q',
  'p, q > ',
  'p , > q',
  // comments gone, newlines read as spaces, other whitespace kept
  'a/**/b',
  'a /**/ b',
  'a, /* x */ b',
  '/* x */ a',
  '[href="/*"] a, b /* c */',
  'p\nq',
  'p \n q',
  'p\r\nq',
  'p\n>\nq',
  'a\tb',
  // ... a line break in a string drops the selector (not an escaped one);
  // a form feed is whitespace, kept as written
  '[a="x\ry"]',
  '[a="x\ny"]',
  "[a='x\r\ny']",
  '[a="x\\\ny"]',
  '[a="x\\\r\ny"]',
  '[a="x\fy"]',
  // backslashes in a value: a quoted one is written with them as read (a
  // value that would end in one, or have one before a ", drops the
  // selector), an unquoted one with them escaped; a hex escape's
  // whitespace is part of it (#384 review)
  String.raw`[a='x\\y']`,
  String.raw`[a="x\\y"]`,
  String.raw`[a='x\5c y']`,
  String.raw`[a='a\\ b']`,
  String.raw`[a='x\\\\y']`,
  String.raw`[a='\\']`,
  String.raw`[a='a\\']`,
  String.raw`[a='\\\\']`,
  String.raw`[a='\\"']`,
  String.raw`[a='x\5c']`,
  String.raw`[a='a\\' i]`,
  String.raw`[a='x\"y']`,
  String.raw`[a=x\\y]`,
  String.raw`[a=\\]`,
  String.raw`[a=a\\]`,
  String.raw`[a=x\5c]`,
  String.raw`[a=x\5cy]`,
  String.raw`[a=x\5c y]`,
  String.raw`[a=x\5c	y]`,
  String.raw`[a=x\00005c y]`,
  String.raw`[a=x\5c  y]`,
  String.raw`[a=x\5c y i]`,
  String.raw`[a=x\5c i]`,
  String.raw`[a=x\"y]`,
  String.raw`[a=x\ y]`,
  'p\fq',
  'p \f q',
  'p\f>q',
  '.a\f.b',
  '[a\f=b]',
  'a  b',
  'P  >  A',
  // names: escapes read, the name written as CSS.escape() writes it
  '#1a',
  '.1a',
  '#-1a',
  '.-1',
  '#a\\31',
  '.a\\31 b',
  '#\\31\\32',
  '.\\31',
  '.a\\2d',
  '.a\\-b',
  '.\\-',
  '.-',
  '#--',
  '.a\\:b',
  '.a\\ b',
  '.é',
  'a\\62 c',
  'A\\62',
  '\\70 a',
  '\\70.a',
  'a, \\70',
  'p#1',
  'p:hover#1',
  '#1:is(a,b)',
  // an escape alone is no selector
  '\\70',
  '\\70\\70',
  '\\61',
  // a control character escaped in a name
  'p\\fq',
  // attribute selectors: the value quoted
  '[a=b]',
  "[a='b']",
  '[a="b"]',
  '[a=b i]',
  '[a=b I]',
  '[a=b s]',
  '[a =b]',
  '[a= b]',
  '[a=b ]',
  '[a = "b"  i ]',
  '[a~=b]',
  '[a|=b]',
  '[a^=b]',
  '[a$=b]',
  '[a*=b]',
  '[a=1]',
  '[a=-b]',
  '[a=b\\31]',
  '[a=b\\ c]',
  '[a=b\\]]',
  '[a\\]=b]',
  '[a\\62=c]',
  "[a='b\"c']",
  '[a="a\\\\b"]',
  '[a=""]',
  "[a='']",
  '[a=b][c=d]',
  '[a=b]c',
  '[a=\n b]',
  // ... not where the name is not right after the [ or has a namespace
  '[ a=b]',
  '[ a = "b" ]',
  '[a]',
  '[ a ]',
  '[a  ]',
  '[A]',
  '[*|a=b]',
  '[|a=b]',
  '[a|b=c]',
  '[a\\|b=c]',
  // ... and dropped where the value or flag is not one
  '[a="b"i]',
  '[a=b x]',
  '[a=b\\ i]',
  '[a="\\a"]',
  'p[a="]"]',
  '[a',
  // :is(), :where(), :not() and :has(): their lists as the top one
  'p:is(a,b)',
  'p:is( a )',
  'p:is(a,)',
  'p:is(,a)',
  'p:not( a , b )',
  'p:not(a,,b)',
  'p:where(a /* x */ , b)',
  'p:has( > a , + b)',
  'p:is(a, :is(b,c))',
  'p:is(a,b):is(c,d)',
  'p:is(a,b)::before',
  'p:nth-child(2n):is(a,b)',
  '[a=b]:is(c,d)',
  'p:is(.a\\31,b)',
  '.a:is(#1)',
  'p:is(a /* ) */)',
  'p:is(> a, + b)',
  'p:not(.a.)',
  // ... also in an attribute value
  `[title=':is()']`,
  '[title=":is()" i]',
  '[title=":is()"]',
  '[title=":not( )"]',
  // ... after another pseudo-class without (), its name taken in
  'p:hover:is(a,b)',
  'p:hover:not(a,b)',
  'p::before:is(a,b)',
  'p:hover:is(!)',
  'p::before:is(!)',
  // ... in other case, or other functions, kept as written
  'p:IS(a,b)',
  'p:IS()',
  'p:IS(!)',
  'p:nth-child(2n of a,b)',
  'p:nth-child( 2n + 1 )',
  'p:nth-child(\n2n)',
  'p:current(a,b)',
  'p::slotted(a,b)',
  'p:foo()',
  'p:foo(!)',
  'p:a(:is(!))',
  ':nth-child(x)',
  // ... empty or invalid: dropped
  'p:is()',
  'p:is( )',
  ':has()',
  ':where()',
  'p:not()',
  'p:hover:is()',
  'p::before:not()',
  ':is(!)',
  'p:where(!)',
  ':not(!)',
  'p:has(> > a)',
  ':not(#)',
  ':not(.)',
  // combinators: one between compounds, at an end too
  'p > q',
  '>a',
  'a>',
  'a+',
  '~a',
  'p > > q',
  'p > + q',
  'p ~ ~ q',
  'p >> q',
  'a || b',
  // pseudo-classes and elements kept as written
  'p:HOVER',
  'p::BEFORE',
  'p::before::after',
  'p:hover:focus',
  'p:',
  'p::',
  'p:::a',
  'p:1',
  'p:-a',
  'a::b::c(d)',
  'p:a(b)c',
  'p:a(b)#1',
  'p:a(',
  'p:a(b))',
  // namespaces: only * and none without an @namespace
  '*|p',
  '|p',
  '*|*',
  'ns|p',
  'p:is(a, ns|b)',
  'p:foo(ns|b)',
  '*|',
  'a|',
  // others
  '*',
  'p *',
  '&',
  'a &',
  '&.a',
  'p#',
  '.a.',
  'p..a',
  '#',
  '.',
  'p x(]',
  'p x(a)',
  'p[a)',
  'p "a"',
  'p ]',
  'p )',
  'p x(',
  '!p',
  'p !important',
  'p@x',
  'p$',
  'p%',
  'p;',
];

// (left out in a sheet: there an escape alone takes in the next rule's
// selector, \70 { } z {} is the rule pz { }, and an open ( or [ is
// closed at the {; not modeled)
const NOT_IN_SHEET = new Set(['\\70', '\\70\\70', '\\61', '[a', 'p:a(', 'p x(']);
const IN_SHEET = SELECTORS.filter((s) => !NOT_IN_SHEET.has(s));

function sheetSelector(d, selector) {
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = `${selector} { } z {}`;
  const rules = [...d.styleSheets[0].cssRules];
  return rules.map((r) => r.selectorText);
}

function insertedSelector(d, selector) {
  d.head.innerHTML = '<style></style>';
  const sheet = d.styleSheets[0];
  try {
    sheet.insertRule(`${selector} {}`);
  } catch (e) {
    return e.name;
  }
  return sheet.cssRules[0].selectorText;
}

for (const jsdom of [27, 28]) {
  parity(
    `jsdom ${jsdom}: style rule selectors in a sheet`,
    quiet((w) => IN_SHEET.map((s) => [s, sheetSelector(w.document, s)])),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: style rule selectors in insertRule()`,
    (w) => SELECTORS.map((s) => [s, insertedSelector(w.document, s)]),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: the selectorText setter keeps any selector that is not blank`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>z {}</style>';
      const rule = d.styleSheets[0].cssRules[0];
      return [...SELECTORS, '', '  ', ' p '].map((s) => {
        rule.selectorText = s;
        return [s, rule.selectorText];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a namespace prefix the sheet declares`,
    quiet((w) => {
      const d = w.document;
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = '@namespace ns url(x); ns|p { } nz|p { } @media print { ns|q { } nz|q { } } z {}';
      const sheet = d.styleSheets[0];
      const out = [...sheet.cssRules].map((r) => r.cssText);
      for (const text of ['ns|r {}', 'nz|r {}']) {
        try {
          sheet.insertRule(text, sheet.cssRules.length);
          out.push(sheet.cssRules[sheet.cssRules.length - 1].cssText);
        } catch (e) {
          out.push(e.name);
        }
      }
      return out;
    }),
    { jsdom },
  );

  // (the prefix is read with its escapes; only one at the start of an item
  // is checked, and one anywhere else in an item that starts without one
  // drops the rule, also *| and |; #384 review)
  parity(
    `jsdom ${jsdom}: where a namespace prefix may be, and escaped`,
    quiet((w) => {
      const d = w.document;
      const out = [];
      for (const head of ['', '@namespace ns url(x);', '@namespace s url(x);']) {
        for (const selector of NAMESPACED) {
          d.head.innerHTML = '<style></style>';
          d.head.firstChild.textContent = `${head} ${selector} { }`;
          const rule = [...d.styleSheets[0].cssRules].find((r) => r.selectorText !== undefined);
          out.push([head, selector, rule ? rule.selectorText : null]);
        }
      }
      return out;
    }),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a selector nested too deeply is dropped`,
    quiet((w) => {
      const d = w.document;
      const selector = `p${':is('.repeat(20000)}a${')'.repeat(20000)}`;
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `${selector} { } z { }`;
      const out = [d.styleSheets[0].cssRules.length];
      try {
        d.styleSheets[0].insertRule(`${selector} { }`);
        out.push('inserted');
      } catch (e) {
        out.push(e.name);
      }
      return out;
    }),
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a rewritten selector matches as written`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<p id="1a" class="1b" title="x">t</p>';
      d.head.innerHTML = '<style>#1a { color: red } .1b[title=x] { background-color: blue }</style>';
      const style = w.getComputedStyle(d.querySelector('p'));
      return [style.color, style.backgroundColor];
    },
    { jsdom },
  );
}
