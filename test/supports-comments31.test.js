// Comments and white space in @supports conditions, as jsdom 31 writes
// them (#366): measured black box against jsdom 31.0.1. A supported
// declaration is written as it is (its strings as jsdom writes strings);
// anything else from its tokens: comments dropped, white space runs as one
// space, none just inside the parentheses.
import { parity } from './parity.js';

const L = String.raw;

const CONDITIONS = [
  L`(color:/**/red)`,
  L`(/**/color:red)`,
  L`(color/**/:red)`,
  L`(color:red/**/)`,
  L`(color: red /**/ )`,
  L`( color:red)`,
  L`(color:   red)`,
  L`(COLOR:/**/RED)`,
  L`(color:red/**/!important)`,
  L`(color:rgb(1,/**/2,3))`,
  L`(color:rgb(1/**/2 3))`,
  L`(--x:/**/1)`,
  L`(--x:a/**/b)`,
  L`(--y:/**/a   b)`,
  L`(--x:a  b)`,
  L`(color:"a/**/b")`,
  L`(color:"a\9 b")`,
  L`(color:/*x*/red/*y*/blue)`,
  L`(color:/**/nonsense)`,
  L`(x:/**/y)`,
  L`(foo/**/bar)`,
  L`(foo /**/ bar)`,
  L`(foo/**/ bar)`,
  L`(foo   bar)`,
  L`(x:   y)`,
  L`( x:y)`,
  L`(x:y )`,
  L`(x : y)`,
  L`(x:y /**/ )`,
  L`(x:y/**/  /**/z)`,
  L`(x:a/**/(b))`,
  L`(x:a/**/-b)`,
  L`(x:[a/**/b])`,
  L`(x:{a/**/b})`,
  L`(x:"a  b")`,
  L`(x:"a/**/b")`,
  L`(x:a\  b)`,
  L`(x:1/**/px)`,
  L`(width:1/**/px)`,
  L`(x:url(a/**/b))`,
  L`(x:url( a/**/b ))`,
  L`(x:URL( a/**/b ))`,
  L`(x:u\72l( a ))`,
  L`(x:url(/**/))`,
  L`(x:url("a")/**/b)`,
  L`(x/**/)`,
  L`(/**/)`,
  L`(color:red /**/ and)`,
  L`((color:/**/red))`,
  L`not (color:/**/red)`,
  L`not/**/(color:red)`,
  L`/**/(color:red)`,
  L`(color:red)/**/`,
  L`(color:red) and (color:/**/blue)`,
  L`(color:/**/red) or (x:/**/y)`,
  L`(x:a/**/b) and (color:/**/red)`,
  L`((color:red)/**/or (x:y))`,
  L`(color:red)/**/and/**/(width:1px)`,
  L`selector(a/**/b)`,
  L`selector(a /**/ b)`,
  L`selector(/**/a)`,
  L`selector(a/**/)`,
  L`selector(a/**/ b)`,
  L`selector(a  b)`,
  L`selector(a/**/>b)`,
  L`selector(a>b)`,
  L`selector(a  >  b)`,
  L`selector(A>B)`,
  L`selector(a~b+c)`,
  L`selector(a:foo>b)`,
  L`selector(a>>b)`,
  L`selector(a  ,  b)`,
  L`selector(a  b) or (x:y)`,
  L`func(/**/a)`,
  L`func(a/**/b)`,
  L`func(a  b)`,
  L`func( a )`,
  L`func(/**/a /**/ )`,
  L`font-tech(/**/color-COLRv1)`,
  L`font-tech( color-COLRv1 )`,
  L`font-format(/**/woff)`,
  L`at-rule(/**/@media)`,
  '(x:"a\tb")',
  '(color:"a\tb")',
  '(x:a\tb)',
  // (#368 review: an unquoted url is one token, brackets in it close
  // nothing; #url( and 1url( are a block, not a url; no white space just
  // inside a block)
  L`(--x:url(a/*[*/b))`,
  L`(--x:url(a/*]*/b))`,
  L`(background:url(a/*]*/b))`,
  L`(background:url(a/*[*/b))`,
  L`(color:url(a/*]*/b))`,
  L`(--x:url(a]b))`,
  L`(--x:url(a[b))`,
  L`func(#url(a/**/b))`,
  L`func(url(a/**/b))`,
  L`(x:#url(a/**/b))`,
  L`(x:#URL( a ))`,
  L`(x:@url(a/**/b))`,
  L`(x:aurl(b))`,
  L`(x:a( b ))`,
  L`(x:( b ))`,
  L`(x:[ a ])`,
  L`(x:{ a })`,
  L`(x:F( a , b ))`,
  L`(x:( /**/ b /**/ ))`,
  L`(x:"( a )")`,
  // (#368 review: a name written as it reads, its own white space kept;
  // an escaped url name is a url)
  L`(x:[a\ ])`,
  L`(x:(a\ ))`,
  L`(x:a\ )`,
  L`(x:a\ /**/ )`,
  L`(x:[a\31 ])`,
  L`(x:[a\31  ])`,
  L`func(a\ )`,
  L`(x:\31 a)`,
  L`(x:A\42 c)`,
  L`(x:\])`,
  L`(--x:u\72l(a/*]*/b))`,
  L`(--x:\75rl(a]b))`,
  L`(x:u\72l(a/**/b))`,
];

parity(
  'jsdom 31: comments and white space in @supports conditions',
  (w) => {
    const d = w.document;
    return CONDITIONS.map((c) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@supports ${c} { p { color: red } } q {}`;
      const rules = [...d.styleSheets[0].cssRules];
      return [c, rules.map((r) => r.cssText), rules[0].conditionText];
    });
  },
  { jsdom: 31 },
);

// (a comment is part of an unquoted url, and ends a token in a selector:
// selector(a/**/b) is two type selectors, unsupported)
const EVALUATED = [
  L`(background:url(a/**/b))`,
  L`(background:url( a/**/b ))`,
  L`(color:/**/red)`,
  L`(color:re/**/d)`,
  L`(--x:url(a/**/;))`,
  L`selector(a/**/b)`,
  L`selector(a/*,*/b)`,
  L`selector(a/*,*/ b)`,
  L`selector(a/**/.b)`,
  L`selector(/**/a)`,
  L`selector(a/**/ b)`,
  L`selector(a /**/b)`,
  L`selector(a/**/>b)`,
  L`selector(a:/**/hover)`,
  L`selector(a/**/:hover)`,
];

parity(
  'jsdom 31: comments in @supports conditions, evaluated',
  (w) => {
    const d = w.document;
    d.body.innerHTML = '<p></p>';
    const p = d.querySelector('p');
    return [
      EVALUATED.map((c) => {
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = `@supports ${c} { p { color: red } }`;
        return [c, w.CSS.supports(c), w.getComputedStyle(p).color, d.styleSheets[0].cssRules[0].conditionText];
      }),
      w.CSS.supports('background', 'url(a/**/b)'),
      // (#368 review)
      [
        ['--x', 'url(a/*]*/b)'],
        ['--x', 'url(a/*[*/b);x'],
        ['--x', 'url(a]b)'],
        ['--x', 'url(a[b);x'],
        ['background', 'url(a]b)'],
        ['--x', L`u\72l(a/*]*/b)`],
        ['--x', L`u\72l(a/*[*/b);x`],
        ['--x', L`\75rl(a]b)`],
      ].map(([p, v]) => w.CSS.supports(p, v)),
      [L`(--x:url(a/*]*/b))`, L`(--x:url(a[b);x)`].map((c) => w.CSS.supports(c)),
    ];
  },
  { jsdom: 31 },
);

// (#368 review: an unquoted url in a media query is one token too)
parity(
  'jsdom 31: brackets in an unquoted url in a media query',
  (w) => {
    const d = w.document;
    return ['(x:url(a]b))', '(x:url(a[b))', '(x:url(a}b))'].map((q) => {
      d.head.innerHTML = `<style>@media ${q} { p {} }</style>`;
      return d.styleSheets[0].cssRules[0].cssText;
    });
  },
  { jsdom: 31 },
);
