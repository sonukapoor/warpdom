// At-rule preludes jsdom 29 and 30 take as written (#372): measured black
// box against jsdom 29.1.1 and 30.1.3. @page and @counter-style preludes
// are not checked (a counter style's name is written escaped, or as a
// string where it is a keyword); @container drops a name with no query and
// writes one space after the name; an empty @font-face, @counter-style or
// unnamed @keyframes is written as jsdom writes it; a media query whose (
// or [ is closed by the other closer is not all.
import { parity } from './parity.js';

const SHEETS = [
  '@page :FIRST { margin: 1px }',
  '@page a:foo { }',
  '@page a :first { }',
  '@page :foo { }',
  '@page   a   b   { }',
  '@page a/**/:foo { }',
  '@page 1a { }',
  '@page ! { }',
  '@counter-style 1a { }',
  '@counter-style a b { }',
  '@counter-style   a   { }',
  '@counter-style 1a/**/ { }',
  '@counter-style "x" { }',
  '@counter-style a\\62 { }',
  '@counter-style { }',
  '@counter-style x { }',
  '@counter-style x { system: cyclic; symbols: a }',
  '@counter-style foo { }',
  '@counter-style lower-roman { }',
  '@counter-style auto { }',
  '@counter-style none { }',
  '@counter-style NONE { }',
  '@counter-style Decimal { }',
  '@counter-style disc { }',
  '@counter-style square { }',
  '@counter-style circle { }',
  '@counter-style disclosure-open { }',
  '@counter-style disclosure-closed { }',
  '@counter-style inherit { }',
  '@counter-style initial { }',
  '@counter-style unset { }',
  '@counter-style revert { }',
  '@counter-style revert-layer { }',
  '@counter-style default { }',
  '@container a { }',
  '@container a   (width>1px) { }',
  '@container a   (width>1px) and  (height>1px) { }',
  '@container a   b { }',
  '@container   (width>1px) { }',
  '@container (width>1px) a { }',
  '@container none (width>1px) { }',
  '@container NONE (width>1px) { }',
  '@container A (width>1px) { }',
  '@container a/**/(width>1px) { }',
  '@keyframes { }',
  '@keyframes  { from { top: 1px } }',
  '@keyframes a { }',
  '@font-face { }',
  '@font-face { font-family: a }',
  '@media (a]) { r { } }',
  '@media (a]), print { }',
  '@media print, (a]) { }',
  '@media (a) { }',
];

const describe = (r) => [
  r.cssText,
  r.name ?? r.selectorText ?? r.conditionText ?? null,
  r.containerName ?? null,
  r.containerQuery ?? null,
];

for (const jsdom of [29, 30]) {
  parity(
    `jsdom ${jsdom}: at-rule preludes taken as written`,
    (w) => {
      const d = w.document;
      return SHEETS.map((sheet) => {
        d.head.innerHTML = '<style></style>';
        d.head.firstChild.textContent = `${sheet} z { }`;
        return [sheet, [...d.styleSheets[0].cssRules].map(describe)];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: at-rule preludes taken as written, in insertRule()`,
    (w) => {
      const d = w.document;
      return SHEETS.map((text) => {
        d.head.innerHTML = '<style></style>';
        const sheet = d.styleSheets[0];
        try {
          sheet.insertRule(text);
        } catch (e) {
          return [text, e.name];
        }
        return [text, describe(sheet.cssRules[0])];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a media query with a mismatched closer, set, appended and deleted`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@media print { }</style>';
      const list = d.styleSheets[0].cssRules[0].media;
      const out = [];
      list.mediaText = '(a]), tv';
      out.push(list.mediaText);
      list.appendMedium('[b)');
      list.appendMedium('(c])');
      out.push(list.mediaText);
      for (const medium of ['(a])', 'tv']) {
        list.mediaText = '(a]), tv';
        try {
          list.deleteMedium(medium);
          out.push(list.mediaText);
        } catch (e) {
          out.push(e.name);
        }
      }
      return out;
    },
    { jsdom },
  );
}

for (const jsdom of [27, 28]) {
  parity(
    `jsdom ${jsdom}: an empty @counter-style`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@counter-style x { } @counter-style y { system: cyclic; symbols: a }</style>';
      return [...d.styleSheets[0].cssRules].map((r) => [
        r.name,
        r.cssText.startsWith('@counter-style x') ? r.cssText : null,
      ]);
    },
    { jsdom },
  );
}
