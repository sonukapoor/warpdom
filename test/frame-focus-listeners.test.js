// Focus and frames (#320, #406 review): state seen inside focus listeners,
// and listeners that move focus while it crosses a frame. Measured black
// box against jsdom 20.0.3 to 31.0.1.
import { parity } from './parity.js';

const setup = (w) => {
  const d = w.document;
  d.body.innerHTML = '<iframe></iframe><button id="b"></button><button id="c"></button>';
  const iframe = d.querySelector('iframe');
  const fw = iframe.contentWindow;
  const fd = iframe.contentDocument;
  fd.body.innerHTML = '<input id="i"><input id="j">';
  const name = (t) => {
    if (t === null) return 'null';
    if (t === fw) return 'frame window';
    if (t === w) return 'top window';
    if (t.id) return `#${t.id}`;
    return t.nodeName ? t.nodeName.toLowerCase() : String(t);
  };
  const log = [];
  for (const type of ['focus', 'blur', 'focusin', 'focusout'])
    for (const [where, target] of [
      ['frame', fw],
      ['top', w],
    ])
      target.addEventListener(type, (e) => log.push(`${where} ${type} ${name(e.target)}`), true);
  const state = () => [name(d.activeElement), d.hasFocus(), name(fd.activeElement), fd.hasFocus()];
  return {
    d,
    fw,
    fd,
    log,
    state,
    input: fd.getElementById('i'),
    button: d.getElementById('b'),
    other: d.getElementById('c'),
  };
};

for (const jsdom of [20, 22, 23, 24, 26, 27, 28, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: the state a frame element's blur listener sees as focus leaves the frame`,
    (w) => {
      const { input, button, state, log } = setup(w);
      input.focus();
      const seen = [];
      input.addEventListener('blur', () => seen.push(['blur', ...state()]));
      input.addEventListener('focusout', () => seen.push(['focusout', ...state()]));
      log.length = 0;
      button.focus();
      return [seen, log, state()];
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: a frame element's blur listener that focuses a top-level element`,
    (w) => {
      const { input, button, other, state, log } = setup(w);
      input.focus();
      input.addEventListener('blur', () => other.focus(), { once: true });
      log.length = 0;
      button.focus();
      return [log, state()];
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: the state the frame window's focus listener sees as focus enters the frame`,
    (w) => {
      const { fw, input, state, log } = setup(w);
      const seen = [];
      fw.addEventListener('focus', (e) => {
        if (e.target === fw) seen.push(state());
      });
      input.focus();
      return [seen, log, state()];
    },
    { jsdom },
  );

  parity(
    `jsdom ${jsdom}: the frame window's focus listener that focuses a top-level element`,
    (w) => {
      const { fw, input, other, state, log } = setup(w);
      fw.addEventListener(
        'focus',
        (e) => {
          if (e.target === fw) other.focus();
        },
        { once: true },
      );
      input.focus();
      return [log, state()];
    },
    { jsdom },
  );
}
