// Comments in at-rule preludes in jsdom 29 and 30 (#366): measured black
// box against jsdom 29.1.1 and 30.1.2. Those of @media, @supports,
// @container and @keyframes are kept as written (the ones before the
// first token left out); a medium with one is read with it as a space
// and matches nothing; in @scope a comment is a space.
import { parity } from './parity.js';

const SHEETS = [
  '@media print/**/and/**/(color) {}',
  '@media print /**/ and (color), /**/screen/**/ {}',
  '@media print\t/**/\tand (color) {}',
  '@media (min-width:/**/1px) {}',
  '@media print/*  x  */ {}',
  '@media PRINT/**/ {}',
  '@media foo/**/bar {}',
  '@media print/**/and {}',
  '@media print, /**/ {}',
  '@media /**/, print {}',
  '@media /**/print {}',
  '@media print/**/   , screen {}',
  '@supports (color:/**/red)/**/and/**/(x:y) {}',
  '@supports (color:red/*  x  */) {}',
  '@supports (content:"a  b")/**/ {}',
  '@container a/**/(width > 1px) {}',
  '@container a/**/b (width>1px) {}',
  '@container /**/(width>1px)/**/and/**/(height>1px) {}',
  '@container a/**/ {}',
  '@container a /**/ {}',
  '@keyframes a/**/b {}',
  '@keyframes a /**/ {}',
  '@keyframes "a/**/" {}',
  '@keyframes a/**/ b {}',
  '@-webkit-keyframes a/**/b {}',
  '@-moz-keyframes /**/d/**/ {}',
  '@scope (.a)/**/to/**/(.b) {}',
];

const MEDIA = [
  'screen',
  'screen/**/',
  '/**/screen',
  'screen/**/and/**/(min-width:1px)',
  'screen and (min-width:/**/1px)',
  'print/**/,/**/screen',
  'not/**/print',
  'print, screen/**/',
  'SCREEN/**/',
];

for (const jsdom of [29, 30]) {
  parity(
    `jsdom ${jsdom}: comments in at-rule preludes`,
    (w) => {
      const d = w.document;
      return SHEETS.map((text) => {
        d.head.innerHTML = `<style>${text} q {}</style>`;
        return [
          text,
          [...d.styleSheets[0].cssRules].map((r) => [
            r.cssText,
            r.media && [...r.media],
            r.conditionText,
            r.containerName,
            r.containerQuery,
            r.name,
          ]),
        ];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: an @supports condition's comments read as spaces`,
    (w) => {
      const d = w.document;
      const conditions = [
        '(color:red)',
        '(color:/**/red)',
        '(color:red)/**/and/**/(display:block)',
        'not/**/(color:foo)',
        '(font-family: a /* ) */)',
        '(co/**/lor:red)',
        '(color:re/**/d)',
        '(color:red)/**/',
      ];
      d.head.innerHTML = `<style>${conditions.map((c) => `@supports ${c} {}`).join('')}</style>`;
      return [...d.styleSheets[0].cssRules].map((r) => [r.conditionText, r.matches]);
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a medium with a comment matches nothing`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = `<style>${MEDIA.map((q, i) => `@media ${q} { .c${i} { color: red } }`).join('')}</style>`;
      d.body.innerHTML = MEDIA.map((q, i) => `<p class=c${i}></p>`).join('');
      const rule = d.styleSheets[0].cssRules[0];
      const set = ['screen/**/', '/**/screen', 'print/**/, /**/screen', 'foo/**/bar', 'PRINT/* X */'].map((t) => {
        rule.media.mediaText = t;
        return rule.media.mediaText;
      });
      return [
        MEDIA.map((q, i) => [q, w.getComputedStyle(d.querySelector(`.c${i}`)).color]),
        [...d.styleSheets[0].cssRules].slice(1).map((r) => r.matches),
        set,
      ];
    },
    { jsdom },
  );

  // (appendMedium and deleteMedium compare queries with comments as
  // spaces; #373 review)
  parity(
    `jsdom ${jsdom}: appendMedium and deleteMedium read comments as spaces`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@media tv {}</style>';
      const media = d.styleSheets[0].cssRules[0].media;
      const out = [];
      const step = (text, f) => {
        media.mediaText = text;
        try {
          f();
          out.push(media.mediaText);
        } catch (e) {
          out.push(e.name);
        }
      };
      step('screen/**/', () => media.appendMedium('screen'));
      step('screen/**/', () => media.deleteMedium('screen'));
      step('screen /**/, print', () => media.appendMedium('PRINT/**/'));
      step('screen /**/, print', () => media.deleteMedium('print'));
      step('(color/**/)', () => media.appendMedium('(color)'));
      step('( color )', () => media.appendMedium('(/**/color)'));
      step('tv', () => media.appendMedium('screen/**/'));
      step('print', () => media.deleteMedium('print/**/'));
      step('print', () => media.deleteMedium('screen/**/'));
      return out;
    },
    { jsdom },
  );
}

// (before 29 a medium with a comment is kept as written too, and the
// comment is part of the query when comparing; #373 review)
for (const jsdom of [26, 28]) {
  parity(
    `jsdom ${jsdom}: a medium with a comment is kept as written`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>@media tv {}</style>';
      const media = d.styleSheets[0].cssRules[0].media;
      media.mediaText = 'screen/**/';
      const set = media.mediaText;
      media.appendMedium('screen');
      const appended = [media.mediaText, media.length];
      media.deleteMedium('screen');
      return [set, appended, media.mediaText];
    },
    { jsdom },
  );
}

// (the conditionText setter keeps comments as given in jsdom 26, where it
// sets the text without checking it; #373 review)
parity(
  'jsdom 26: the @container conditionText setter keeps comments',
  (w) => {
    const d = w.document;
    d.head.innerHTML = '<style>@container a (min-width: 1px) { p {} }</style>';
    const rule = d.styleSheets[0].cssRules[0];
    return ['a/**/', 'b /**/(x)', '/**/', 'c (y)'].map((t) => {
      rule.conditionText = t;
      return rule.conditionText;
    });
  },
  { jsdom: 26 },
);
