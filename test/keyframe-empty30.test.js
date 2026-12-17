// An empty keyframe's text in jsdom 29 and 30 (black box 29.1.1 and
// 30.1.3; #430): {  }, with two spaces, as an empty @font-face (#372).
// jsdom 31 writes { }. (Keyframes text before jsdom 29 is a listed
// difference, #208.)
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

const scenario = (w) => {
  const empty = sheetOf(w, '@keyframes a { from {} to { color: red } }').cssRules[0];
  const blank = sheetOf(w, '@keyframes b { from { /* c */ } }').cssRules[0];
  // (no declaration kept)
  const invalid = sheetOf(w, '@keyframes c { from { x: 1 } }').cssRules[0];
  // (emptied after the fact)
  const emptied = sheetOf(w, '@keyframes d { from { color: red } }').cssRules[0];
  emptied.cssRules[0].style.color = '';
  const appended = sheetOf(w, '@keyframes e {}').cssRules[0];
  appended.appendRule('to {}');
  return [empty, blank, invalid, emptied, appended].flatMap((r) => [r.cssText, r.cssRules[0].cssText]);
};

for (const jsdom of [29, 30, 31]) parity(`an empty keyframe's text (jsdom ${jsdom})`, scenario, { jsdom });
