// Vendor-prefixed @keyframes and MediaList.deleteMedium() across jsdom
// versions (#378): measured black box. jsdom 20 to 28 keep @-webkit-,
// @-moz- and @-o-keyframes; 29 and 30 drop @-o-keyframes, 31 also
// @-moz-keyframes. deleteMedium() removes the first matching medium
// before 31 (before 29 one written exactly so, and nothing is thrown when
// there is none) and every one from 31.
import { parity } from './parity.js';

const SHEET =
  '@-webkit-keyframes a { from { color: red } } @-moz-keyframes b { to { color: blue } } ' +
  '@-o-keyframes c { 50% { top: 1px } } @-WebKit-keyframes e { } @keyframes d { } z { }';

const RULES = [
  '@-webkit-keyframes a { from { color: red } }',
  '@-moz-keyframes b { }',
  '@-o-keyframes c { }',
  '@-MOZ-keyframes f { }',
];

// (before 29 a keyframes rule's cssText keeps from and to and the prefix
// as written, and spans lines: a documented difference, #208; left out)
const describe = (r, jsdom) => [
  r.constructor.name,
  r.type,
  jsdom >= 29 || r.type !== 7 ? r.cssText : null,
  r.name ?? null,
  r.cssRules?.length ?? null,
];

for (const jsdom of [20, 22, 24, 27, 28, 29, 31]) {
  parity(
    `jsdom ${jsdom}: vendor-prefixed @keyframes in a sheet`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style></style>';
      d.head.firstChild.textContent = SHEET;
      return [...d.styleSheets[0].cssRules].map((r) => describe(r, jsdom));
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: vendor-prefixed @keyframes in insertRule()`,
    (w) => {
      const d = w.document;
      return RULES.map((text) => {
        d.head.innerHTML = '<style></style>';
        const sheet = d.styleSheets[0];
        try {
          sheet.insertRule(text);
        } catch (e) {
          return [text, e.name];
        }
        return [text, describe(sheet.cssRules[0], jsdom)];
      });
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: deleteMedium() of a medium not in the list`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style media="screen">@media tv, print, tv { }</style>';
      const sheet = d.styleSheets[0];
      const out = [];
      // (a sheet has no media list before jsdom 27)
      const lists = jsdom >= 27 ? [sheet.cssRules[0].media, sheet.media] : [sheet.cssRules[0].media];
      for (const list of lists) {
        for (const medium of ['all', 'PRINT', 'print', '', ' ', 'tv']) {
          try {
            out.push([medium, list.deleteMedium(medium) ?? null, list.mediaText]);
          } catch (e) {
            out.push([medium, e.name, list.mediaText]);
          }
        }
      }
      return out;
    },
    { jsdom },
  );
}

// Which media deleteMedium() removes: before jsdom 31 only the first
// that matches (before 29 written exactly so), from 31 every one.
const DELETES = [
  ['tv, print, tv', 'tv'],
  ['a, tv, b, tv', 'tv'],
  ['print, x', 'PRINT'],
  ['print, x', ' print'],
  ['screen and (color), x', 'screen and (color)'],
  ['screen and (color), x', 'SCREEN AND (COLOR)'],
  ['screen and (color), x', 'screen  and (color)'],
];

for (const jsdom of [20, 24, 27, 28, 29, 31]) {
  parity(
    `jsdom ${jsdom}: deleteMedium() of a medium in the list more than once or written otherwise`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style></style>';
      return DELETES.map(([media, medium]) => {
        d.head.firstChild.textContent = `@media ${media} { }`;
        const list = d.styleSheets[0].cssRules[0].media;
        try {
          list.deleteMedium(medium);
        } catch (e) {
          return [media, medium, e.name, list.mediaText];
        }
        return [media, medium, list.mediaText];
      });
    },
    { jsdom },
  );
}
