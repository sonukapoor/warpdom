// jsdom 31's container style() queries (#378 item 3): measured black box
// against jsdom 31.0.1. A property of the standard is written as a style
// rule reads its value, its name in lowercase; a query that is no valid
// declaration is written as given, with no space added. (A shorthand's
// value jsdom writes its own way, margin: 1px 1px and transition: 1s all;
// warpdom keeps it as written; left out here.)
import { parity } from './parity.js';

// (jsdom also logs "Could not parse CSS stylesheet" for style(color:red}),
// which warpdom does not; left out here)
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

const QUERIES = [
  'style(color:RED)',
  'style(color:  rgb(1,2,3))',
  'style(width: calc(1px  +  2px))',
  'style(font-family: a/**/b)',
  'style(width: calc(1px/**/+ 2px))',
  'style(width: calc(1px /**/+ 2px))',
  'style(color: red/**/blue)',
  'style(x:y)',
  'style(color:red\\ )',
  'style(COLOR:red)',
  'style(Color:Red)',
  'style(color:RED !important)',
  'style(color:red !IMPORTANT)',
  'style(color:red!important)',
  'style(color: inherit)',
  'style(color:INITIAL)',
  'style(width:10)',
  'style(width:0)',
  'style(width:-1px)',
  'style(width:1E3px)',
  'style(width:+1px)',
  'style(display:BLOCK)',
  'style(color:#FFF)',
  'style(font-size:12PX)',
  'style(opacity:.5)',
  'style(z-index:01)',
  'style(line-height:1.50)',
  'style(color:var(--a))',
  'style(width:var(--a, 1px))',
  "style(color:'red')",
  "style(content:'a')",
  'style(transform:rotate(90DEG))',
  'style(top:calc(1px + 10%))',
  'style(background-color:hsl(0 0% 0%))',
  'style(color:RGBA(0,0,0,.5))',
  'style(-webkit-box-flex:1)',
  'style(webkit-x:1)',
  'style(color:red;)',
  'style(color:red})',
  'style(color:)',
  'style(color: )',
  'style(--x:  a  b)',
  'style(--X:A)',
  'style(--x:)',
  'style(--x:a !important)',
  'style(--x:A!important)',
  'style(--x:a/**/!important) and style(--y:b)',
  'style(--x:a/**/ !important)',
  'style(--x:a !/**/important)',
  'style(--x:A\\!important)',
  'style(--x:A\\\\!important)',
  'style(color:red/**/!important)',
  'style(color:red\\!important)',
  'style(c\\6flor:RED)',
  'style(c\\6f lor:RED)',
  'style(COL\\4fR:RED)',
  'style(--\\78:a)',
  'style(--\\58:a)',
  'style(\\78:y)',
  'style(c\\6flor:red/**/blue)',
  'style(background-image:url(data:image/png;base64,AAA))',
  'style(background-image:url(a{b))',
  'style(--x:a;b)',
  'style(--x:url(a;b))',
  'style(color:var(--a;b))',
  'style(width:calc(1px;2px))',
  'style(COLOR)',
  'style(-webkit-transform: none)',
  'style(-WEBKIT-TRANSFORM:NONE !important)',
  'style(-\\2d: a)',
  'style(\\2d \\2d: a)',
  'style(--: a)',
  'style(-\\2d x: a)',
  'style(\\43 OLOR)',
  'style(\\43\tOLOR)',
  'style(\\63 olor)',
  'style(\\2d -x)',
  'style(-\\2d x)',
  'style(-\\2d)',
  'style(--)',
  'style(--\\2d)',
  'style(\\78 y)',
  'style(-\\43 OLOR)',
  'style(-COLOR)',
  'style(FOO)',
  'style(WEBKIT-X)',
  'style(-MOZ-X)',
  'style(CSSFLOAT)',
  'style(ALL)',
  'style(MARGIN)',
  'style(-WEBKIT-TRANSFORM)',
  'style(-WEBKIT-BOX-FLEX)',
  'style(Col\\6fr)',
  'style(--\\78)',
  'style(\\78)',
  'style(X)',
  'style(--x\\ :a)',
  'style(--\\31 :a)',
  'style(a\\:b)',
  'style(--X)',
  'style(color)',
  'style( color )',
  'style(--x)',
  'style(  )',
  'style(not (color: red))',
  'not style(color:RED)',
  'style(color:RED) and style(width: 1PX)',
  '(width>1px) and style(color:RED)',
  'a style(color:RED)',
  'STYLE(color:RED)',
];

const describe = (r) => (r ? [r.conditionText, r.containerName, r.containerQuery, r.cssText] : null);

parity(
  'jsdom 31: container style() queries, in a sheet',
  quiet((w) => {
    const d = w.document;
    return QUERIES.map((q) => {
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = `@container ${q} { }`;
      return [q, describe(d.styleSheets[0].cssRules[0])];
    });
  }),
  { jsdom: 31 },
);

parity(
  'jsdom 31: container style() queries, in insertRule()',
  (w) => {
    const d = w.document;
    return QUERIES.map((q) => {
      d.head.innerHTML = '<style></style>';
      const sheet = d.styleSheets[0];
      try {
        sheet.insertRule(`@container ${q} { }`);
      } catch (e) {
        return [q, e.name];
      }
      return [q, describe(sheet.cssRules[0])];
    });
  },
  { jsdom: 31 },
);
