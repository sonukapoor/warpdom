// Focus and frames (#320): measured black box against jsdom 20.0.3 to
// 31.0.1. Three generations: before 24.1.2 an element's blur() also fires
// focus and focusin at its window; before 30.1.1 a document's viewport
// focused is no focus (hasFocus() false, documentElement.focus() does
// nothing); from 30.1.1 focus moves along the chain of frames (focus at a
// frame's window as focus enters it, blur as it leaves, an iframe's own
// focus() focuses its document, its blur() does nothing).
import { parity } from './parity.js';

const setup = (w) => {
  const d = w.document;
  d.body.innerHTML = '<iframe></iframe><button id="b"></button><button id="c"></button>';
  const iframe = d.querySelector('iframe');
  const fw = iframe.contentWindow;
  const fd = iframe.contentDocument;
  fd.body.innerHTML = '<input id="i"><input id="j">';
  const input = fd.getElementById('i');
  const log = [];
  const name = (t) => {
    if (t === null) return 'null';
    if (t === fw) return 'frame window';
    if (t === w) return 'top window';
    if (t.id) return `#${t.id}`;
    return t.nodeName ? t.nodeName.toLowerCase() : String(t);
  };
  for (const type of ['focus', 'blur', 'focusin', 'focusout'])
    for (const [where, target] of [
      ['frame', fw],
      ['top', w],
    ])
      target.addEventListener(
        type,
        (e) => log.push(`${where} ${type} ${name(e.target)} ${name(e.relatedTarget)} ${e.bubbles}`),
        true,
      );
  const state = () => [name(d.activeElement), d.hasFocus(), name(fd.activeElement), fd.hasFocus()];
  const step = (label, f) => {
    log.length = 0;
    f();
    return [label, log.splice(0), state()];
  };
  return {
    d,
    iframe,
    fd,
    input,
    second: fd.getElementById('j'),
    state,
    step,
    button: d.getElementById('b'),
    other: d.getElementById('c'),
  };
};

for (const jsdom of [20, 22, 23, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: focus and blur of an element in an iframe`,
    (w) => {
      const { d, iframe, input, state, step } = setup(w);
      return [
        state(),
        step('focus', () => input.focus()),
        step('blur', () => input.blur()),
        step('iframe.blur', () => {
          input.focus();
          iframe.blur();
        }),
        step('top button', () => d.getElementById('b').focus()),
        step('focus again', () => input.focus()),
      ];
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: the viewport, and an iframe's own focus() and blur()`,
    (w) => {
      const { d, iframe, fd, state, step, button, other } = setup(w);
      return [
        state(),
        step('button blur', () => {
          button.focus();
          button.blur();
        }),
        step('documentElement.focus()', () => {
          button.focus();
          d.documentElement.focus();
        }),
        step('button to button', () => {
          button.focus();
          other.focus();
        }),
        step('iframe.focus()', () => iframe.focus()),
        step('iframe.blur()', () => iframe.blur()),
        step('frame documentElement.focus()', () => fd.documentElement.focus()),
      ];
    },
    { jsdom },
  );

  // (before 30.1.1, the parent document's focus moves to the frame only
  // when the frame's document had no element focused)
  parity(
    `jsdom ${jsdom}: focus moving between a frame's document and the top one`,
    (w) => {
      const { input, second, state, step, button } = setup(w);
      return [
        state(),
        step('button, then the frame', () => {
          button.focus();
          input.focus();
        }),
        step('within the frame', () => second.focus()),
        step('to the top button', () => button.focus()),
        step('to the element still focused in the frame', () => second.focus()),
        step('to another element in the frame', () => input.focus()),
        step('blur it', () => input.blur()),
        step('the frame again', () => second.focus()),
      ];
    },
    { jsdom },
  );
}
