// Computed values per jsdom version (#84, #76): system and named colors,
// zero lengths, box shorthands, font sizes and weights, font-family,
// vertical-align, :link on SVG links and the dialog's user agent styles.
// Parity with jsdom 20, 22, 25, 26, 27, 28, 29 and 30; the boundaries
// between them (black box, measured on every release from 20.0.0 to 30.1.3
// and on cssstyle 2.3.0 to 6.2.0) as plain tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/index.js';
import { S } from '../src/internal.js';
import { parity } from './parity.js';

const JSDOMS = [20, 22, 25, 26, 27, 28, 29, 30];
const read = (w, el, props) => {
  const cs = w.getComputedStyle(el);
  return props.map((p) => cs.getPropertyValue(p));
};
const COLORS = ['color', 'background-color', 'border-top-color', 'border-left-color', 'outline-color'];

// --- colors ------------------------------------------------------------------------

function colors(w) {
  const d = w.document;
  d.head.innerHTML = `<style>
    .s { color: Red; background-color: Transparent; border: 1px solid ButtonFace }
    .t { color: GrayText; background: ThreeDFace; outline-color: Highlight }
    .u { color: Canvas; outline-color: currentColor; border-top: 1px solid InfoBackground }
    .v { border-left: 2px solid #F00; color: rgba(0,0,0,.1234); background-color: #ff000080 }
    .w { border-color: Red #F00 ButtonFace; color: hsl(120, 50%, 50%) }
  </style>`;
  const out = {};
  for (const cls of ['s', 't', 'u', 'v', 'w']) {
    const el = d.body.appendChild(d.createElement('div'));
    el.className = cls;
    out[cls] = read(w, el, COLORS);
  }
  const el = d.body.appendChild(d.createElement('div'));
  for (const value of [
    'Red',
    'ButtonFace',
    'Canvas',
    'threedface',
    'Mark',
    '#ff000080',
    '#F00F',
    'rgba(0,0,0,.1234)',
    'rgba(0,0,0,50%)',
    'RGB(1, 2, 3)',
    'rgb(1.5, 2, 3)',
    'currentColor',
    'Transparent',
    'hsl(0.5turn, 100%, 50%)',
    'hsl(1rad 100% 50%)',
    'hsla(-100grad, 100%, 50%, 0.5)',
  ]) {
    el.style.color = '';
    el.style.color = value;
    el.style.background = '';
    el.style.background = value;
    out[value] = [el.style.color, el.style.backgroundColor, ...read(w, el, ['color', 'background-color'])];
  }
  for (const tag of ['button', 'fieldset', 'dialog', 'mark', 'select', 'input', 'textarea', 'hr']) {
    out[tag] = read(w, d.body.appendChild(d.createElement(tag)), COLORS);
  }
  return out;
}
for (const jsdom of JSDOMS) parity(`computed values: colors (jsdom ${jsdom})`, colors, { jsdom });

// A hue across lines (calc() in a color is kept as written: #112) does
// not stop the style sheet or the inline style.
test('computed values: a hue with a line break', () => {
  const w = createWindow({ jsdom: 30 });
  const d = w.document;
  d.head.innerHTML = '<style>.h { color: hsl(calc(120\n + 0), 100%, 50%); background-color: red }</style>';
  const el = d.body.appendChild(d.createElement('div'));
  el.className = 'h';
  assert.deepEqual(read(w, el, ['color', 'background-color']), ['hsl(calc(120\n + 0), 100%, 50%)', 'rgb(255, 0, 0)']);
  const inline = d.body.appendChild(d.createElement('div'));
  inline.style.color = 'hsl(calc(120\n + 0) 100% 50%)';
  assert.equal(inline.style.color, 'hsl(calc(120\n + 0) 100% 50%)');
  inline.style.color = 'hsl(120\n, 100%, 50%)';
  assert.equal(read(w, inline, ['color'])[0], 'rgb(0, 255, 0)');
});

const profileColor = (profile, css, prop = 'color') => {
  const w = createWindow(profile);
  const el = w.document.body.appendChild(w.document.createElement('div'));
  el.setAttribute('style', css);
  return [el.style.getPropertyValue(prop), w.getComputedStyle(el).getPropertyValue(prop)];
};

test('computed values: colors are computed from jsdom 22.1.0, system colors from 27', () => {
  for (const jsdom of ['20.0.3', '21.1.2', '22.0.0']) {
    assert.deepEqual(profileColor({ jsdom }, 'color: Red'), ['Red', 'Red'], jsdom);
    assert.deepEqual(
      profileColor({ jsdom }, 'background-color: transparent', 'background-color'),
      ['transparent', 'transparent'],
      jsdom,
    );
    assert.deepEqual(profileColor({ jsdom }, 'color: GrayText'), ['GrayText', 'GrayText'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: Canvas'), ['', ''], jsdom);
  }
  // Not declared: '' before 22.1.0.
  assert.deepEqual(profileColor({ jsdom: '22.0.0' }, 'color: red', 'background-color'), ['', '']);
  assert.deepEqual(profileColor({ jsdom: '22.0.0' }, 'color: red', 'border-top-color'), ['', '']);
  for (const jsdom of ['22.1.0', '23.0.0']) {
    assert.deepEqual(profileColor({ jsdom }, 'color: Red'), ['Red', 'rgb(255, 0, 0)'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: GrayText'), ['GrayText', 'GrayText'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: currentColor'), ['currentColor', 'currentColor'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: red', 'background-color'), ['', 'rgba(0, 0, 0, 0)'], jsdom);
  }
  for (const jsdom of ['27.0.0', '28.1.0', '29.1.1', '30.1.3']) {
    assert.deepEqual(profileColor({ jsdom }, 'color: ButtonFace'), ['buttonface', 'rgb(204, 204, 204)'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: GrayText'), ['graytext', 'rgb(102, 102, 102)'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: LinkText'), ['linktext', 'rgb(0, 0, 255)'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: Mark'), ['mark', 'rgb(255, 255, 0)'], jsdom);
    assert.deepEqual(profileColor({ jsdom }, 'color: ThreeDShadow'), ['threedshadow', 'rgb(51, 51, 51)'], jsdom);
  }
});

test('computed values: color keywords per cssstyle version', () => {
  const jsdom = '26.1.0';
  for (const cssstyle of ['4.1.0', '4.3.1']) {
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: ButtonFace'), ['ButtonFace', 'ButtonFace'], cssstyle);
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: Red'), ['Red', 'rgb(255, 0, 0)'], cssstyle);
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: Canvas'), ['', ''], cssstyle);
  }
  for (const cssstyle of ['4.4.0', '4.5.0']) {
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: Canvas'), ['Canvas', 'Canvas'], cssstyle);
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: Red'), ['red', 'rgb(255, 0, 0)'], cssstyle);
    assert.deepEqual(profileColor({ jsdom, cssstyle }, 'color: SelectedItem'), ['', 'CanvasText'], cssstyle);
  }
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.6.0' }, 'color: Canvas'), ['canvas', 'canvas']);
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.6.0' }, 'color: SelectedItem'), ['selecteditem', 'selecteditem']);
  // The older color parser before 4.2: a hex alpha to 3 decimals, an
  // alpha as written, uppercase function names unknown.
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.1.0' }, 'color: #ff000080'), [
    'rgba(255, 0, 0, 0.502)',
    'rgba(255, 0, 0, 0.502)',
  ]);
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.1.0' }, 'color: rgba(0,0,0,.123456)'), [
    'rgba(0, 0, 0, 0.123456)',
    'rgba(0, 0, 0, 0.123456)',
  ]);
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.1.0' }, 'color: RGB(1, 2, 3)'), ['', '']);
  assert.deepEqual(profileColor({ jsdom, cssstyle: '4.2.0' }, 'color: RGB(1, 2, 3)'), ['rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
  // An alpha given as a number to 3 decimals (cssstyle 4.2 and later, jsdom 27 and later).
  assert.deepEqual(profileColor({ jsdom: '30.1.3' }, 'color: rgba(0,0,0,.1234)'), [
    'rgba(0, 0, 0, 0.123)',
    'rgba(0, 0, 0, 0.123)',
  ]);
  assert.deepEqual(profileColor({ jsdom: '30.1.3' }, 'color: rgba(0,0,0,0.9999)'), ['rgb(0, 0, 0)', 'rgb(0, 0, 0)']);
});

test('computed values: cssstyle 5 drops system colors in the border sides, a lone one in background (jsdom 27.0 to 28.0)', () => {
  for (const [jsdom, dropped] of [
    ['27.0.0', true],
    ['28.0.0', true],
    ['28.1.0', false],
  ]) {
    const w = createWindow({ jsdom });
    const el = w.document.createElement('div');
    el.style.background = 'ButtonFace';
    el.style.borderLeft = '1px solid Canvas';
    el.style.color = 'Canvas';
    assert.deepEqual(
      [el.style.backgroundColor, el.style.borderLeftColor, el.style.color],
      dropped ? ['', '', 'canvas'] : ['buttonface', 'canvas', 'canvas'],
      jsdom,
    );
    el.style.border = '1px solid Canvas';
    el.style.background = 'Canvas url(a.png)';
    assert.deepEqual([el.style.borderTopColor, el.style.backgroundColor], ['canvas', 'canvas'], jsdom);
  }
});

// The dialog's user agent styles (#76): named colors as written before
// jsdom 22.1.0, an open dialog's display '' before 27.
function dialogs(w) {
  const d = w.document;
  const closed = d.body.appendChild(d.createElement('dialog'));
  const open = d.body.appendChild(d.createElement('dialog'));
  open.setAttribute('open', '');
  const props = [
    'display',
    'position',
    'color',
    'background-color',
    'padding-top',
    'margin-top',
    'border-top-style',
    'border-top-width',
    'border-top-color',
    'left',
    'right',
    'width',
    'height',
    'inset-inline-start',
  ];
  return [read(w, closed, props), read(w, open, props)];
}
for (const jsdom of JSDOMS) parity(`computed values: dialog (jsdom ${jsdom}, #76)`, dialogs, { jsdom });

// System colors under color-scheme (#51, WPT the-dialog-element/
// default-color.html): from jsdom 27 a system color takes its dark value
// where the computed color-scheme is exactly 'dark' (not 'light dark',
// 'dark light', 'only dark' or 'inherit'); color-scheme inherits from 29.
function colorSchemes(w) {
  const d = w.document;
  d.head.innerHTML = `<style>
    :root { background-color: Canvas; color: CanvasText }
    #light { color-scheme: light } #dark { color-scheme: dark }
    .dk { color-scheme: dark } .ca { color: CanvasText; background-color: Canvas }
    .f { color: FieldText; background-color: Field; border: 1px solid ButtonBorder; outline-color: LinkText }
    .ld { color-scheme: light dark } .dl { color-scheme: dark light } .od { color-scheme: only dark }
    .inh { color-scheme: inherit } .imp { color-scheme: dark !important }
    .cur { background-color: currentColor }
  </style>
  <dialog id=dialog open>x</dialog><dialog id=light open>x</dialog><dialog id=dark open>x</dialog>
  <div class="dk ca" id=a><span id=a1></span><span id=a2 class=ca></span><span id=a3 class="inh ca"></span><dialog id=a4 open></dialog></div>
  <div class="dk f" id=b></div><div class="ld ca" id=c></div><div class="dl ca" id=e></div><div class="od ca" id=g></div>
  <div class="imp ca cur" id=i></div><dialog id=j style="color-scheme: dark; color: red" open></dialog>`;
  const out = {};
  // A dialog's border colors left out: jsdom 29 gives the top, right and
  // bottom ones rgb(0, 0, 0) whatever the color (a separate gap).
  for (const el of d.querySelectorAll('[id]')) {
    const props = el.localName === 'dialog' ? ['color', 'background-color'] : COLORS;
    out[el.id] = read(w, el, [...props, 'color-scheme']);
  }
  out.root = read(w, d.documentElement, COLORS);
  // A style attribute up the chain, before and after it changes.
  const outer = d.body.appendChild(d.createElement('section'));
  const inner = outer.appendChild(d.createElement('p'));
  inner.className = 'ca';
  out.inner = [read(w, inner, ['color'])];
  outer.style.colorScheme = 'dark';
  out.inner.push(read(w, inner, ['color']));
  outer.style.colorScheme = '';
  out.inner.push(read(w, inner, ['color']));
  const el = d.body.appendChild(d.createElement('div'));
  el.style.colorScheme = 'dark';
  // Every system color (CSS Color 4, 6.2 and 6.2.1).
  const SYSTEM_COLORS = `AccentColor AccentColorText ActiveText ButtonBorder ButtonFace ButtonText Canvas CanvasText Field FieldText GrayText Highlight HighlightText LinkText Mark MarkText SelectedItem SelectedItemText VisitedText ActiveBorder ActiveCaption AppWorkspace Background ButtonHighlight ButtonShadow CaptionText InactiveBorder InactiveCaption InactiveCaptionText InfoBackground InfoText Menu MenuText Scrollbar ThreeDDarkShadow ThreeDFace ThreeDHighlight ThreeDLightShadow ThreeDShadow Window WindowFrame WindowText`;
  for (const value of SYSTEM_COLORS.split(/\s+/)) {
    el.style.color = value;
    out[value] = read(w, el, ['color']);
  }
  return out;
}
for (const jsdom of JSDOMS) parity(`computed values: color-scheme (jsdom ${jsdom}, #51)`, colorSchemes, { jsdom });

// A disconnected element keeps its computed color-scheme, and the system
// colors that follow it, until the document changes, also when its style
// attribute or an ancestor's changes (#188 review).
function detachedColorSchemes(w) {
  const d = w.document;
  const out = {};
  const get = (el) => `${w.getComputedStyle(el).color}|${w.getComputedStyle(el).colorScheme}`;
  const el = d.createElement('div');
  el.style.cssText = 'color: CanvasText; color-scheme: dark';
  out.detached = [get(el)];
  el.style.colorScheme = '';
  out.detached.push(get(el));
  d.body.append(d.createElement('span'));
  out.detached.push(get(el));
  const parent = d.createElement('div');
  parent.style.colorScheme = 'dark';
  const child = parent.appendChild(d.createElement('div'));
  child.style.color = 'Canvas';
  out.detachedChild = [get(child)];
  parent.style.colorScheme = '';
  out.detachedChild.push(get(child));
  return out;
}
for (const jsdom of [27, 28, 29, 30])
  parity(`computed values: color-scheme of a disconnected element (jsdom ${jsdom}, #51)`, detachedColorSchemes, {
    jsdom,
  });

// The default text color under color-scheme: dark (#193). jsdom 27 to
// 29.0.1: a root (the html element, or a disconnected or shadow tree's
// top) has CanvasText under its color-scheme, which its descendants
// inherit; color, background-color, the border colors, display,
// pointer-events and visibility resolve inherit, initial and unset. From
// 29.0.2: an element that inherits its color, with none declared up the
// chain, has CanvasText under its own color-scheme, while its currentcolor
// is its parent's color. Each chain is built, then read from the top down:
// jsdom 29.0.2 to 30.1.2 give some values by the order of the reads and
// insertions (not modeled).
const DARK_PROPS = [
  'color',
  'border-top-color',
  'outline-color',
  'text-decoration-color',
  '-webkit-text-fill-color',
  'background-color',
  'color-scheme',
];
function darkDefaultColors(w) {
  const d = w.document;
  const out = {};
  const chain = (name, parent, styles) => {
    let p = parent;
    const els = styles.map((style) => {
      const el = d.createElement('div');
      el.setAttribute('style', style);
      if (p !== null) p.appendChild(el);
      return (p = el);
    });
    out[name] = els.map((el) => read(w, el, DARK_PROPS));
  };
  chain('detached', null, ['color-scheme: dark', '', 'color-scheme: light']);
  chain('connected', d.body, ['color-scheme: dark', '', 'color-scheme: light', '']);
  chain('initial', d.body, ['color-scheme: dark; color: initial', 'color-scheme: light', 'color: initial']);
  chain('keywords', d.body, ['color-scheme: dark; color: inherit', 'color: unset; border-top-color: initial']);
  chain('currentcolor', d.body, ['color-scheme: dark; color: currentcolor', 'color-scheme: light']);
  chain('declared', d.body, [
    'color: CanvasText',
    'color-scheme: dark',
    'color: red; color-scheme: light',
    'color-scheme: dark',
  ]);
  chain('detachedInitial', null, ['color-scheme: dark; color: initial; background-color: inherit']);
  const host = d.body.appendChild(d.createElement('div'));
  chain('shadow', host.attachShadow({ mode: 'open' }), ['color-scheme: dark', '']);
  // The CSS-wide keywords where jsdom 27 to 29.0.1 resolve them.
  const kw = d.body.appendChild(d.createElement('div'));
  kw.style.cssText =
    'display: inherit; visibility: initial; pointer-events: unset; background-color: initial; border-block-start-color: unset; border-left-color: inherit';
  out.keywordProps = read(w, kw, [
    'display',
    'visibility',
    'pointer-events',
    'background-color',
    'border-block-start-color',
    'border-left-color',
  ]);
  return out;
}
for (const jsdom of [27, 28, 29, 30])
  parity(`computed values: the default color under color-scheme: dark (jsdom ${jsdom}, #193)`, darkDefaultColors, {
    jsdom,
  });

// caret-color, which jsdom 27 resolves the CSS-wide keywords of
// (black box, 27.4.0 and 28.1.0): inherited, auto when no ancestor
// declares it, whatever the color-scheme.
function caretColors(w) {
  const d = w.document;
  const out = {};
  for (const scheme of ['', 'dark']) {
    d.documentElement.style.colorScheme = scheme;
    for (const parentStyle of ['', 'caret-color: red'])
      for (const childStyle of ['', 'caret-color: inherit', 'caret-color: unset', 'caret-color: initial']) {
        const parent = d.body.appendChild(d.createElement('div'));
        parent.setAttribute('style', parentStyle);
        const child = parent.appendChild(d.createElement('span'));
        child.setAttribute('style', childStyle);
        out[`${scheme}|${parentStyle}|${childStyle}`] = read(w, d.documentElement, ['caret-color'])
          .concat(read(w, parent, ['caret-color']))
          .concat(read(w, child, ['caret-color']));
      }
  }
  const detached = d.createElement('div');
  detached.style.caretColor = 'unset';
  out.detached = read(w, detached, ['caret-color']);
  return out;
}
for (const jsdom of [27, 28])
  parity(`computed values: caret-color inherited, else auto (jsdom ${jsdom}, #193)`, caretColors, { jsdom });

// A deep chain where every element declares color-scheme and inherits a
// color declared far up (the declaration is looked up once per chain and
// kept with the cascaded values): the values follow changes of the
// ancestors' colors, their color-schemes and the style sheet.
function deepSchemeChain(w, leafProps = ['color', 'border-top-color']) {
  const d = w.document;
  d.head.innerHTML = '<style>* { color-scheme: dark } body { color: red }</style>';
  const els = [];
  for (let p = d.body, i = 0; i < 40; i++) els.push((p = p.appendChild(d.createElement('div'))));
  const [middle, leaf] = [els[20], els[39]];
  const out = [];
  const snap = () => out.push(read(w, leaf, leafProps), read(w, middle, ['color']));
  leaf.style.colorScheme = 'inherit';
  snap();
  d.body.style.cssText = 'color: initial; color-scheme: light';
  snap();
  middle.style.color = 'blue';
  snap();
  middle.style.color = '';
  snap();
  els[38].style.colorScheme = 'light';
  snap();
  leaf.style.colorScheme = 'dark';
  snap();
  d.body.style.cssText = '';
  d.head.firstChild.textContent = '* { color-scheme: dark } body { color: green }';
  snap();
  return out;
}
for (const jsdom of [27, 30])
  parity(`computed values: a deep color-scheme chain under a declared color (jsdom ${jsdom}, #193)`, deepSchemeChain, {
    jsdom,
  });
// jsdom 29.1.1 keeps every element's computed style (keptStyles), and the
// lookup with it. The leaf's color only: its border color, once els[38]
// turns light, is not jsdom 29.1.1's (from jsdom 29.0.2 to 30.1.2 some
// colors follow the order of the reads; not modeled, see inheritedValue).
parity(
  'computed values: a deep color-scheme chain under a declared color, kept styles (jsdom 29, #193)',
  (w) => deepSchemeChain(w, ['color']),
  { jsdom: 29 },
);
// Where computed styles are kept (jsdom 21 to 30.1.1), the declared color
// is looked up once per chain in the document's tree as elsewhere (each
// read walked the chain before: quadratic in its depth), but not in a
// shadow tree, whose changes do not drop the kept values.
test('computed values: a kept deep color-scheme chain looks up its declared color once (#193)', () => {
  for (const jsdom of ['29.1.1', '30.1.1']) {
    const w = createWindow({ jsdom });
    const d = w.document;
    d.head.innerHTML = '<style>* { color-scheme: dark } body { color: red }</style>';
    const build = (parent) => {
      const els = [];
      for (let p = parent, i = 0; i < 40; i++) els.push((p = p.appendChild(d.createElement('div'))));
      return els;
    };
    const els = build(d.body);
    const shadow = build(d.body.appendChild(d.createElement('div')).attachShadow({ mode: 'open' }));
    const color = w.getComputedStyle(els[39]).color;
    w.getComputedStyle(shadow[39]).color;
    // The leaf's parent and its ancestors keep the answer.
    const memo = (chain) => chain.slice(0, -1).map((el) => el[S].cascaded.colorDeclared);
    assert.deepEqual(
      [color, memo(els), memo(shadow)],
      ['rgb(255, 0, 0)', els.slice(1).map(() => true), shadow.slice(1).map(() => undefined)],
      jsdom,
    );
  }
});
// Whether kept values are in the document's tree is found only by that
// lookup, once per walk: a cold read of a deep leaf's color does not walk
// to the root from every ancestor (quadratic in the depth), nor at all
// without color-scheme.
test('computed values: kept values find their root only for the declared color lookup (#193)', () => {
  for (const jsdom of ['22.1.0', '29.1.1']) {
    for (const scheme of [false, true]) {
      const w = createWindow({ jsdom });
      const d = w.document;
      d.head.innerHTML = `<style>${scheme ? '* { color-scheme: dark } ' : ''}body { color: red }</style>`;
      const els = [];
      for (let p = d.body, i = 0; i < 40; i++) els.push((p = p.appendChild(d.createElement('div'))));
      const color = w.getComputedStyle(els[39]).color;
      const settled = els.slice(0, -1).map((el) => el[S].cascaded.settled);
      assert.deepEqual(
        [color, settled],
        ['rgb(255, 0, 0)', els.slice(1).map(() => (scheme && jsdom === '29.1.1' ? true : undefined))],
        `${jsdom} ${scheme}`,
      );
    }
  }
});

// The page's color-scheme on :root, and the boundaries between releases
// (black box, every release from 27.0.0 to 30.1.3): body and its children
// white from 27.0.0, a dark div under a light body white from 29.0.2.
function rootScheme(w) {
  const d = w.document;
  d.head.innerHTML = '<style>:root { color-scheme: dark }</style>';
  const div = d.body.appendChild(d.createElement('div'));
  const dark = d.body.appendChild(d.createElement('div'));
  d.body.style.colorScheme = 'light';
  dark.style.colorScheme = 'dark';
  const cs = (el) => w.getComputedStyle(el).color;
  return [cs(d.documentElement), cs(d.body), cs(div), cs(dark)];
}
for (const jsdom of [27, 28, 29, 30])
  parity(`computed values: :root { color-scheme: dark } (jsdom ${jsdom}, #193)`, rootScheme, { jsdom });
test('computed values: the default color under color-scheme: dark, by release (#193)', () => {
  const W = 'rgb(255, 255, 255)',
    B = 'rgb(0, 0, 0)';
  const expected = { '26.1.0': ['canvastext', 'canvastext', 'canvastext', 'canvastext'], '27.0.0': [W, W, W, W] };
  expected['29.0.1'] = expected['27.0.0'];
  // From 29.0.2 color-scheme inherits: body is light, its div black, the
  // dark one white.
  expected['29.0.2'] = [W, B, B, W];
  for (const [jsdom, values] of Object.entries(expected))
    assert.deepEqual(rootScheme(createWindow({ jsdom, cssstyle: '4.6.0' })), values, jsdom);
});

// --- zero lengths ------------------------------------------------------------------

// A 0 length stays 0 before jsdom 28.1.0 where cssstyle does not parse the
// property (text-indent, min-width); cssstyle before 4.4 keeps border
// widths and border-spacing so too.
const ZEROS = [
  'text-indent',
  'letter-spacing',
  'min-width',
  'outline-offset',
  'border-top-width',
  'border-spacing',
  'width',
  'margin-top',
  'vertical-align',
  'column-gap',
];
function zeros(w) {
  const d = w.document;
  d.head.innerHTML = `<style>.z { ${ZEROS.map((p) => `${p}: 0`).join('; ')} } .m { margin: 0; padding: 0 }</style>`;
  const sheet = d.body.appendChild(d.createElement('div'));
  sheet.className = 'z';
  const inline = d.body.appendChild(d.createElement('div'));
  for (const p of ZEROS) inline.style.setProperty(p, '0');
  const box = d.body.appendChild(d.createElement('div'));
  box.className = 'm';
  const ua = ['ruby', 'rt', 'input', 'button', 'textarea'].map(
    (tag) => read(w, d.body.appendChild(d.createElement(tag)), ['text-indent'])[0],
  );
  return {
    sheet: read(w, sheet, ZEROS),
    declared: ZEROS.map((p) => inline.style.getPropertyValue(p)),
    inline: read(w, inline, ZEROS),
    box: read(w, box, ['margin-top', 'padding-left']),
    ua,
  };
}
for (const jsdom of JSDOMS) parity(`computed values: zero lengths (jsdom ${jsdom})`, zeros, { jsdom });

test('computed values: a 0 length is 0px from jsdom 28.1.0', () => {
  const zero = (profile, prop) => profileColor(profile, `${prop}: 0`, prop);
  for (const jsdom of ['20.0.3', '26.1.0', '27.0.0', '27.4.0', '28.0.0']) {
    assert.deepEqual(zero({ jsdom }, 'text-indent'), ['0', '0'], jsdom);
    assert.deepEqual(zero({ jsdom }, 'min-width'), ['0', '0'], jsdom);
    assert.deepEqual(zero({ jsdom }, 'width'), ['0px', '0px'], jsdom);
  }
  for (const jsdom of ['28.1.0', '29.0.1', '30.1.3']) {
    assert.deepEqual(zero({ jsdom }, 'text-indent'), ['0px', '0px'], jsdom);
    assert.deepEqual(zero({ jsdom }, 'vertical-align'), ['0px', '0px'], jsdom);
  }
  // cssstyle 4.4 parses border widths and border-spacing.
  assert.deepEqual(zero({ jsdom: '26.1.0', cssstyle: '4.3.1' }, 'border-top-width'), ['0', '0']);
  assert.deepEqual(zero({ jsdom: '26.1.0', cssstyle: '4.4.0' }, 'border-top-width'), ['0px', '0px']);
});

// --- box shorthands ----------------------------------------------------------------

// jsdom 20 to 26 keep margin, padding and border-width as written (the
// user agent sheet's button padding 2px 6px 3px 6px); cssstyle 4.4 and
// later read margin and padding in their shortest form (cssText keeps
// them as written); a side that is '' leaves the shorthand ''.
function boxes(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>.a { padding: 2px 6px 3px 6px; margin: 0 auto 0 auto; border-width: 1px 1px; border-style: solid } .b { padding: 1px 1px 1px }' +
    ' .c { padding: 1px 2px; padding-left: 5px } .d { padding-left: 2px }</style>';
  const out = {};
  for (const cls of ['a', 'b', 'c', 'd']) {
    const el = d.body.appendChild(d.createElement('div'));
    el.className = cls;
    out[cls] = read(w, el, ['padding', 'margin', 'border-width']);
  }
  for (const tag of ['button', 'option']) out[tag] = read(w, d.body.appendChild(d.createElement(tag)), ['padding']);
  const el = d.createElement('div');
  el.style.padding = '2px 6px 3px 6px';
  el.style.margin = '0 auto 0 auto';
  el.style.borderWidth = '1px 1px';
  out.style = [el.style.padding, el.style.margin, el.style.borderWidth, el.style.cssText];
  const sides = d.createElement('div');
  for (const side of ['top', 'right', 'bottom', 'left']) sides.style.setProperty(`margin-${side}`, '1px');
  out.sides = [sides.style.margin, sides.style.cssText];
  return out;
}
for (const jsdom of JSDOMS) parity(`computed values: box shorthands (jsdom ${jsdom})`, boxes, { jsdom });

// The computed style's padding and margin accessors (cssstyle 4.4 and
// later read them through the longhands before jsdom 27): '' when a side
// is (padding-left: 2px alone, an inline element's padding-top), a var()
// or CSS-wide keyword as declared. In a window of their own: in jsdom
// 29.1.1 reading border-width: 1px 1px first turns these 0 into 0px.
function boxAccessors(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>.d { padding-left: 2px } .e { padding: var(--p); margin: inherit } .f { padding: initial }</style>';
  const out = {};
  const box = (el) => {
    const cs = w.getComputedStyle(el);
    return [cs.padding, cs.margin, cs.getPropertyValue('padding'), cs.getPropertyValue('margin')];
  };
  for (const cls of ['d', 'e', 'f']) {
    const el = d.body.appendChild(d.createElement('div'));
    el.className = cls;
    out[cls] = box(el);
  }
  for (const tag of ['p', 'button']) out[tag] = box(d.body.appendChild(d.createElement(tag)));
  const inline = d.body.appendChild(d.createElement('span'));
  inline.style.paddingTop = '4px';
  out.inline = box(inline);
  return out;
}
for (const jsdom of JSDOMS)
  parity(`computed values: padding and margin accessors (jsdom ${jsdom})`, boxAccessors, { jsdom });

// cssstyle 4.4 and later (jsdom 26): a function is one side of the
// shortest form (calc(100% - 2px) calc(100% - 2px) is calc(100% - 2px)),
// a value with var() stays as written. jsdom 27 and later: #112.
parity(
  'computed values: margin and padding with functions (jsdom 26)',
  (w) => {
    const out = {};
    for (const [prop, value] of [
      ['padding', 'calc(100% - 2px) calc(100% - 2px)'],
      ['margin', 'calc(100% - 2px) 1px calc(100% - 2px) 1px'],
      ['margin', 'calc(100% - 2px) 1px calc(100% - 2px)'],
      ['padding', 'calc(10%) 1px 2px 3px'],
      ['margin', 'var(--a) var(--a)'],
    ]) {
      const el = w.document.body.appendChild(w.document.createElement('div'));
      el.style.setProperty(prop, value);
      const cs = w.getComputedStyle(el);
      out[`${prop} ${value}`] = [el.style[prop], el.style.cssText, cs[prop], cs.getPropertyValue(prop)];
    }
    return out;
  },
  { jsdom: 26 },
);

test('computed values: margin and padding as written before cssstyle 4.4', () => {
  const box = (cssstyle) => {
    const w = createWindow({ jsdom: '26.1.0', cssstyle });
    const el = w.document.body.appendChild(w.document.createElement('div'));
    el.style.padding = '1px 2px 1px 2px';
    return [el.style.padding, el.style.cssText, w.getComputedStyle(el).padding];
  };
  assert.deepEqual(box('4.3.1'), ['1px 2px 1px 2px', 'padding: 1px 2px 1px 2px;', '1px 2px 1px 2px']);
  assert.deepEqual(box('4.4.0'), ['1px 2px', 'padding: 1px 2px 1px 2px;', '1px 2px']);
});

// --- :link -------------------------------------------------------------------------

// An SVG a with an href matches :link and :any-link, as in jsdom (from 27
// the user agent sheet's link color and cursor apply); xlink:href does not.
function svgLinks(w) {
  const d = w.document;
  d.body.innerHTML =
    '<svg><a href="#x" id="sa"><text>t</text></a><a id="sb"><text>u</text></a></svg><a href="#y" id="ha">h</a>';
  const xlink = d.createElementNS('http://www.w3.org/2000/svg', 'a');
  xlink.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#z');
  d.querySelector('svg').append(xlink);
  const out = [...d.querySelectorAll('a')].map((a) => [
    a.matches(':link'),
    a.matches(':any-link'),
    ...read(w, a, ['color', 'cursor', 'text-decoration']),
  ]);
  return { out, count: d.querySelectorAll(':link').length, closest: d.querySelector('text').closest(':any-link')?.id };
}
for (const jsdom of JSDOMS) parity(`computed values: :link on SVG links (jsdom ${jsdom})`, svgLinks, { jsdom });

// --- font-family and vertical-align ------------------------------------------------

// From jsdom 29.0.2 font-family's initial value is 'depends on user
// agent', and vertical-align: inherit inherits (the user agent sheet's td
// and tr: middle from tbody), baseline from a parent without one.
function inherited(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>.p { vertical-align: middle; font-family: Georgia } .i { vertical-align: inherit; font-family: inherit } .n { font-family: initial } .u { font-family: unset }</style>';
  d.body.innerHTML =
    '<div class="p"><span class="i" id="a"></span><span class="n" id="b"></span></div><div><span class="i" id="c"></span><span class="u" id="d"></span></div>' +
    '<table><tbody><tr id="tr"><td id="td">x</td></tr></tbody></table><pre id="pre"></pre>';
  const out = {};
  for (const el of [...d.querySelectorAll('[id]'), d.documentElement, d.body])
    out[el.id || el.localName] = read(w, el, ['font-family', 'vertical-align']);
  out.detached = read(w, d.createElement('div'), ['font-family']);
  return out;
}
for (const jsdom of JSDOMS)
  parity(`computed values: font-family and vertical-align (jsdom ${jsdom})`, inherited, { jsdom });

test('computed values: font-family depends on user agent from jsdom 29.0.2', () => {
  for (const [jsdom, family] of [
    ['29.0.1', ''],
    ['29.0.2', 'depends on user agent'],
    ['30.1.3', 'depends on user agent'],
  ]) {
    const w = createWindow({ jsdom });
    assert.equal(w.getComputedStyle(w.document.body).fontFamily, family, jsdom);
  }
});

// --- inherited currentcolor ------------------------------------------------------

// From jsdom 29.0.2 currentcolor is inherited as the keyword: it resolves
// to the inheriting element's own color, through inherit (longhands and
// the border, border side, border-color, outline, column-rule and
// text-decoration shorthands), unset and plain inheritance (fill,
// -webkit-text-fill-color, text-emphasis-color), from a declared
// currentcolor or the initial one (border colors, text-decoration-color,
// column-rule-color; outline-color's initial is transparent). jsdom 29.1.1
// gives a border or border-color shorthand's currentcolor (and CSS-wide
// keywords) a fixed color in some cases (a style sheet's against a color
// from the style attribute; its children inherit that color), which
// warpdom does not model: the scenario keeps clear of them there.
const CURRENT_COLOR_PROPS = [
  'border-top-color',
  'border-left-color',
  'outline-color',
  'text-decoration-color',
  'column-rule-color',
  'background-color',
  'fill',
  'flood-color',
  '-webkit-text-fill-color',
  'text-emphasis-color',
];
function currentColorInherited(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>.cc { color: blue; border-top-color: currentColor; outline-color: currentcolor; fill: CURRENTCOLOR; background-color: currentcolor !important; flood-color: currentcolor }' +
    ' .i { color: red; border-top-color: inherit; outline-color: inherit; background-color: inherit; flood-color: inherit; column-rule: inherit }' +
    ' .b { color: red; border: inherit }</style>';
  const p = 'color: blue';
  d.body.innerHTML =
    `<div style="${p}"><p id="initial" class="b"></p></div>` +
    `<div style="${p}"><p id="attr" style="color: red; border: inherit"></p></div>` +
    `<div style="${p}; border-top: 1px solid"><p id="side" style="color: red; border-top: inherit"><span id="nested" style="color: lime; border-top-color: inherit"></span></p></div>` +
    `<div class="cc"><p id="sheet" class="i"><span id="plain" style="color: lime"></span></p></div>` +
    `<div class="cc"><p id="attrs" style="color: red; border-top-color: inherit; border-left: inherit; outline: inherit; text-decoration: inherit; background-color: inherit; flood-color: inherit; fill: unset"><span id="deeper" style="color: lime; fill: inherit"></span></p></div>` +
    `<div style="${p}; border-top-color: green; fill: green; outline-color: green"><p id="control" style="color: red; border-top-color: inherit; outline-color: inherit"></p></div>` +
    `<div style="${p}"><p id="unset" style="color: red; border-top-color: unset; -webkit-text-fill-color: unset"></p></div>` +
    `<div style="${p}"><p id="emphasis" style="color: red; text-emphasis-color: initial"><span id="emphasized" style="color: lime"></span></p></div>` +
    `<div style="${p}; border-top-color: inherit"><p id="keyword" style="color: red; border-top-color: inherit"></p></div>`;
  const out = {};
  for (const el of d.querySelectorAll('[id]')) out[el.id] = read(w, el, CURRENT_COLOR_PROPS);
  return out;
}
for (const jsdom of [29, 30])
  parity(`computed values: inherited currentcolor (jsdom ${jsdom})`, currentColorInherited, { jsdom });

// jsdom 30: through the border shorthands too, at any depth.
parity('computed values: inherited currentcolor through border shorthands (jsdom 30)', (w) => {
  const d = w.document;
  d.head.innerHTML = '<style>.s { border: inherit } .c { border-color: inherit }</style>';
  d.body.innerHTML =
    '<div style="color: blue; border: 1px solid"><p class="s" style="color: red"><span class="c" style="color: lime">' +
    '<b style="color: yellow; border-top: inherit"></b></span></p></div>';
  return [...d.querySelectorAll('*')].map((el) => read(w, el, ['border-top-color', 'border-left-color']));
});

// --- other color properties (#199) ----------------------------------------------

// jsdom 22.1 to 28 resolve the colors of color, background-color, the
// border colors, outline-color and caret-color only (fill: red, stroke,
// flood-color, text-shadow, accent-color and scrollbar-color stay as
// declared); caret-color is inherited, else auto. From 29.0.2 a property
// that holds colors computes from its first component: a color alone
// (scrollbar-color: red blue, text-shadow: blue 1px 1px), another keyword
// transparent (caret-color: auto, stroke: none, text-shadow: none), else
// as declared (text-shadow: 1px 1px currentcolor).
const OTHER_COLOR_PROPS = [
  'caret-color',
  'accent-color',
  'stroke',
  'fill',
  'text-shadow',
  'scrollbar-color',
  'flood-color',
  'stop-color',
  'text-decoration-color',
];
function otherColors(w) {
  const d = w.document;
  d.body.innerHTML =
    '<div style="color: blue; caret-color: red; accent-color: red; scrollbar-color: red blue; text-shadow: 1px 1px Blue"><p id="inherited"></p></div>' +
    '<p id="keywords" style="color: red; caret-color: auto; accent-color: auto; stroke: none; fill: none; text-shadow: none; scrollbar-color: auto"></p>' +
    '<p id="colors" style="color: red; stroke: red; fill: context-fill; flood-color: #00f; stop-color: currentcolor; text-decoration-color: currentcolor; text-shadow: blue 1px 1px; scrollbar-color: currentcolor red"></p>' +
    '<p id="lists" style="color: red; text-shadow: 1px 1px blue, 2px 2px CurrentColor; stroke: url(#x) blue; fill: url(#x) red; scrollbar-color: transparent red"></p>' +
    '<p id="initial"></p>';
  const out = {};
  for (const el of d.querySelectorAll('[id]')) out[el.id] = read(w, el, OTHER_COLOR_PROPS);
  return out;
}
for (const jsdom of JSDOMS)
  parity(`computed values: other color properties (jsdom ${jsdom}, #199)`, otherColors, { jsdom });

// jsdom 27 and 28 compute inherit, initial and unset for color,
// background-color, the border colors, caret-color, visibility,
// pointer-events and display, and inherit for outline-color (the
// parent's computed value: a border color it does not declare is its own
// color); other properties keep the keyword, as before 27.
const KEYWORD_PROPS = [
  'color',
  'background-color',
  'border-top-color',
  'border-block-start-color',
  'outline-color',
  'caret-color',
  'visibility',
  'pointer-events',
  'display',
  'fill',
  'padding-top',
];
function colorKeywords(w) {
  const d = w.document;
  const all = (keyword) => KEYWORD_PROPS.map((p) => `${p}: ${keyword}`).join('; ');
  d.body.innerHTML =
    '<div style="color: blue; border-top-color: green; border-block-start-color: lime; outline-color: lime; caret-color: red; background-color: yellow; visibility: hidden; pointer-events: none; display: flex; fill: red; padding-top: 2px">' +
    `<p id="inherit" style="${all('inherit')}"></p><p id="unset" style="${all('unset')}"></p></div>` +
    `<div style="color: green"><p id="initial" style="${all('initial')}; color: red"></p></div>` +
    '<div style="color: green"><span style="color: blue; border-top-color: inherit"><p id="chain" style="color: red; border-top-color: inherit"></p></span></div>' +
    '<div style="color: green"><p id="undeclared" style="color: red; border-top-color: inherit; outline-color: inherit; caret-color: inherit; background-color: inherit"></p></div>';
  const out = {};
  for (const el of d.querySelectorAll('[id]')) out[el.id] = read(w, el, KEYWORD_PROPS);
  return out;
}
// jsdom 20 computes color: inherit and unset to '' (not modeled).
for (const jsdom of JSDOMS.filter((v) => v !== 20))
  parity(`computed values: CSS-wide keywords of colors (jsdom ${jsdom}, #199)`, colorKeywords, { jsdom });

// The keywords where the element has no parent or the parent declares no
// value. From jsdom 27 outline-color: inherit gives the parent's computed
// value (through a chain of inherit too), inherit where that is '' (no
// outline-color declared up the chain; the outline shorthand on the parent
// gives '' too) or there is no parent; outline-color: initial stays, unset is ''. The
// other properties jsdom 27 computes resolve the keywords on the root and
// on a detached element too, unset in 27.4.0 as in 28.1.0.
const ROOT_KEYWORD_PROPS = [
  'color',
  'background-color',
  'border-top-color',
  'outline-color',
  'caret-color',
  'visibility',
];
function keywordsWithoutParent(w) {
  const d = w.document;
  const out = {};
  for (const keyword of ['inherit', 'initial', 'unset']) {
    const all = ROOT_KEYWORD_PROPS.map((p) => `${p}: ${keyword}`).join('; ');
    d.documentElement.setAttribute('style', all);
    out[`root ${keyword}`] = read(w, d.documentElement, ROOT_KEYWORD_PROPS).concat(read(w, d.body, ROOT_KEYWORD_PROPS));
    d.documentElement.removeAttribute('style');
    const detached = d.createElement('div');
    detached.setAttribute('style', all);
    out[`detached ${keyword}`] = read(w, detached, ROOT_KEYWORD_PROPS);
    d.body.innerHTML =
      `<div style="color: green"><p id="bare" style="${all}"></p></div>` +
      `<div style="outline: 1px solid blue"><p id="shorthand" style="${all}"></p></div>` +
      `<div style="color: green"><span style="outline-color: inherit"><p id="chain" style="${all}"></p></span></div>` +
      `<div style="outline-color: blue"><span style="outline-color: inherit"><p id="declared" style="${all}"></p></span></div>`;
    for (const el of d.querySelectorAll('[id]')) out[`${el.id} ${keyword}`] = read(w, el, ROOT_KEYWORD_PROPS);
  }
  return out;
}
for (const jsdom of JSDOMS.filter((v) => v !== 20))
  parity(`computed values: CSS-wide keywords without a parent value (jsdom ${jsdom}, #199)`, keywordsWithoutParent, {
    jsdom,
  });

// jsdom 29.0.2 and later compute color-mix() in srgb to color(srgb r g b
// / a): premultiplied, channels to 6 significant digits; jsdom 29 rounds
// the alpha to 3 decimals, 30 does not. A color(srgb ...) argument takes
// percentages, a slash without spaces, channels outside 0 to 1 and an
// alpha clamped to 0 to 1. Other color spaces, none and calc() are not
// modeled (jsdom computes them; they stay as declared here).
const MIXES = [
  'color-mix(in srgb, currentcolor 50%, red)',
  'color-mix(in srgb, blue 25%, red)',
  'COLOR-MIX(IN SRGB, Blue, Red)',
  'color-mix(in srgb, blue 30%, red 30%)',
  'color-mix(in srgb, blue 60%, red 60%)',
  'color-mix(in srgb, blue 33.3333%, red)',
  'color-mix(in srgb, blue, transparent 66.6667%)',
  'color-mix(in srgb, rgb(0 0 255 / 0.333333), red)',
  'color-mix(in srgb, rgb(1 2 3 / 0.5), rgb(200 100 50 / 0.25))',
  'color-mix(in srgb, #123456 33%, #abcdef)',
  'color-mix(in srgb, hsl(120 50% 50%), red)',
  'color-mix(in srgb, color-mix(in srgb, blue, red), white)',
  'color-mix(in srgb, blue, color(srgb 0.1 0.2 0.3))',
  'color-mix(in srgb, color(srgb 1 0 0/0.5), blue)',
  'color-mix(in srgb, color(srgb 100% 0% 0% / 50%), blue)',
  'color-mix(in srgb, color(srgb 1 0 0 / 2), blue)',
  'color-mix(in srgb, color(srgb 1 0 0 / -1), blue)',
  'color-mix(in srgb, color(srgb 150% -10% 0%), blue)',
  'color-mix(in srgb, COLOR( SRGB 1e2% .5 +0/1e-1 ), blue)',
  'color-mix(in srgb, transparent, transparent)',
  'color-mix(in srgb, blue 99.99999%, red)',
  'color-mix(in srgb, blue, var(--x))',
];
for (const jsdom of [29, 30])
  parity(
    `computed values: color-mix() (jsdom ${jsdom}, #199)`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div><p></p></div>';
      const p = d.querySelector('p');
      return MIXES.map((mix) => {
        p.setAttribute('style', `color: blue; border-top-color: ${mix}; background-color: ${mix}`);
        p.parentNode.setAttribute('style', `color: ${mix.replace('currentcolor', 'green')}`);
        const cs = w.getComputedStyle(p);
        return `${mix} | ${cs.borderTopColor} | ${cs.backgroundColor} | ${w.getComputedStyle(p.parentNode).color}`;
      });
    },
    { jsdom },
  );

// A property that holds colors computes color-mix() as its first
// component to that color alone, whatever follows (text-shadow:
// color-mix(...) 1px 1px, scrollbar-color: color-mix(...) green); a mix
// it cannot compute (0% and 0%, three colors) gives transparent; a var() anywhere, or
// color-mix() after another component, keeps the value as declared
// (black box, 27.4.0 to 30.1.3; 27 and 28 keep every one as declared).
const FIRST_MIXES = [
  ['text-shadow', 'color-mix(in srgb, blue, red) 1px 1px'],
  ['text-shadow', 'color-mix(in srgb, currentcolor 25%, red) 1px 1px 2px, red 2px 2px'],
  ['text-shadow', 'COLOR-MIX(in srgb, blue, red)1px 1px'],
  ['text-shadow', 'color-mix(in srgb, blue 0%, red 0%) 1px 1px'],
  ['text-shadow', 'color-mix(in srgb, blue, red, green) 1px 1px'],
  ['text-shadow', 'color-mix(in srgb, blue, red) 1px 1px var(--a)'],
  ['text-shadow', '1px 1px color-mix(in srgb, blue, red)'],
  ['scrollbar-color', 'color-mix(in srgb, blue, red) green'],
  ['scrollbar-color', 'color-mix(in srgb, blue, red) var(--a)'],
  ['scrollbar-color', 'color-mix(in srgb, var(--a), red) green'],
  ['scrollbar-color', 'green color-mix(in srgb, blue, red)'],
  ['stroke', 'color-mix(in srgb, blue 25%, red)'],
  ['fill', 'url(#x) color-mix(in srgb, blue, red)'],
  ['caret-color', 'color-mix(in srgb, blue, red)'],
];
for (const jsdom of [27, 28, 29, 30])
  parity(
    `computed values: color-mix() followed by other components (jsdom ${jsdom}, #199)`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div style="color: lime"><p></p></div>';
      const p = d.querySelector('p');
      return FIRST_MIXES.map(([prop, value]) => {
        p.setAttribute('style', `${prop}: ${value}`);
        return `${prop}: ${value} | ${p.style.getPropertyValue(prop)} | ${w.getComputedStyle(p).getPropertyValue(prop)}`;
      });
    },
    { jsdom },
  );

// A color-mix() nested 40 deep or more is left as declared rather than
// overflowing the stack (2000 deep threw a RangeError); jsdom 30 rejects
// such a declaration.
test('computed values: a deeply nested color-mix() does not throw (#199)', () => {
  const w = createWindow({ jsdom: '30.1.3' });
  const p = w.document.createElement('p');
  w.document.body.append(p);
  const nested = (depth) => 'color-mix(in srgb, '.repeat(depth) + 'red' + ', blue)'.repeat(depth);
  p.style.backgroundColor = nested(39);
  assert.match(w.getComputedStyle(p).backgroundColor, /^color\(srgb /);
  for (const depth of [40, 2000]) {
    p.style.backgroundColor = nested(depth);
    assert.equal(w.getComputedStyle(p).backgroundColor, nested(depth));
  }
});

// currentcolor is resolved once per mix: a chain of
// color: color-mix(in srgb, currentcolor, currentcolor) resolved each
// parent's color twice per level (2^n work).
test('computed values: a chain of currentcolor mixes is linear (#199)', () => {
  const w = createWindow({ jsdom: '30.1.3' });
  let el = w.document.body;
  el.style.color = 'rgb(255, 0, 0)';
  for (let i = 0; i < 40; i++) {
    el = el.appendChild(w.document.createElement('span'));
    el.style.color = 'color-mix(in srgb, currentcolor, currentcolor)';
  }
  const start = performance.now();
  assert.equal(w.getComputedStyle(el).color, 'color(srgb 1 0 0)');
  assert.ok(performance.now() - start < 1000);
});

// Carriage return and form feed separate components as other whitespace
// does (jsdom 29.1.1 and 30.1.3: text-shadow: blue\f1px 1px computes to
// rgb(0, 0, 255)). A color() channel that overflows to Infinity is left
// as declared (jsdom 29 and 30 throw a TypeError on setting it).
test('computed values: CR and FF separate color components; an infinite channel is left as declared (#199)', () => {
  const w = createWindow({ jsdom: '30.1.3' });
  const p = w.document.createElement('p');
  w.document.body.append(p);
  for (const separator of ['\f', '\r']) {
    p.style.textShadow = `blue${separator}1px 1px`;
    assert.equal(w.getComputedStyle(p).textShadow, 'rgb(0, 0, 255)');
  }
  const infinite = 'color-mix(in srgb, color(srgb 1e999 0 0) 0%, red)';
  p.style.backgroundColor = infinite;
  assert.equal(w.getComputedStyle(p).backgroundColor, infinite);
});

// jsdom 29.0.2 and later: a shorthand it does not expand declared inherit
// computes to the parent's value (its keyword value when the parent does
// not declare it), at any depth.
const INHERITED_SHORTHANDS = ['box-shadow', 'text-decoration', 'outline', 'column-rule', 'caret', 'vertical-align'];
for (const jsdom of [29, 30])
  parity(
    `computed values: shorthands declared inherit (jsdom ${jsdom}, #199)`,
    (w) => {
      const d = w.document;
      const inherit = INHERITED_SHORTHANDS.map((s) => `${s}: inherit`).join('; ');
      d.head.innerHTML = `<style>.i { ${inherit} }</style>`;
      d.body.innerHTML =
        '<div style="box-shadow: 1px 1px red; text-decoration: underline red; outline: 1px solid red; column-rule: 2px dotted blue; caret: red; vertical-align: top">' +
        `<p id="child" class="i"><span id="grandchild" style="${inherit}"></span></p></div>` +
        '<div style="box-shadow: none; text-decoration: none"><p id="none" class="i"></p></div>' +
        '<div><p id="undeclared" class="i"></p></div>';
      const out = {};
      for (const el of d.querySelectorAll('[id]')) out[el.id] = read(w, el, INHERITED_SHORTHANDS);
      return out;
    },
    { jsdom },
  );

// --- lengths, font sizes and weights (jsdom 30) -------------------------------------

// jsdom 30 computes lengths to px: em from the element's font size (font
// size from its parent's), rem from the root's, viewport units from 1024 x
// 768, physical units at 96px to the inch, calc(), min(), max() and
// clamp(); font size keywords, larger and smaller; from 30.1.0 bolder and
// lighter. Percentages (but a font size's), lists and the dynamic
// viewport units stay as declared.
const UNITS = [
  '2em',
  '-1em',
  '.5em',
  '1rem',
  '1ex',
  '1ch',
  '1lh',
  '1rlh',
  '10vw',
  '10vh',
  '10vmin',
  '10vmax',
  '10svw',
  '1cm',
  '1mm',
  '1in',
  '1pt',
  '1pc',
  '4q',
  '10%',
  'calc(2em)',
  'calc(1em + 2px)',
  'calc(1000px / 3)',
  'min(2em, 10px)',
  'max(1em, 30px)',
  '13.33333333px',
  'var(--x, 2em)',
  'calc(1em * min(2, 3))',
  'calc(1em * max(2, 3))',
  'calc(1em * clamp(1, 2, 3))',
  'calc(min(2, 4) * 10px)',
];
function lengths(w, units = UNITS) {
  const d = w.document;
  d.documentElement.style.fontSize = '10px';
  const parent = d.body.appendChild(d.createElement('div'));
  parent.style.fontSize = '20px';
  const out = {};
  for (const value of units) {
    const el = parent.appendChild(d.createElement('div'));
    for (const p of ['width', 'margin-left', 'font-size', 'line-height', 'text-indent', 'border-top-left-radius'])
      el.style.setProperty(p, value);
    out[value] = read(w, el, [
      'width',
      'margin-left',
      'font-size',
      'line-height',
      'text-indent',
      'border-top-left-radius',
    ]);
  }
  d.head.innerHTML = '<style>.k { padding: 1em 2em } .g { gap: 2em; vertical-align: 2em }</style>';
  for (const cls of ['k', 'g']) {
    const el = parent.appendChild(d.createElement('div'));
    el.className = cls;
    out[cls] = read(w, el, ['padding', 'padding-left', 'gap', 'vertical-align']);
  }
  for (const size of [
    'xx-small',
    'x-small',
    'small',
    'medium',
    'large',
    'x-large',
    'xx-large',
    'xxx-large',
    'larger',
    'smaller',
    '150%',
  ]) {
    const el = parent.appendChild(d.createElement('div'));
    el.style.fontSize = size;
    out[size] = read(w, el, ['font-size']);
  }
  for (const weight of ['100', '400', '600', '700', '900', '920', '1000']) {
    const el = parent.appendChild(d.createElement('div'));
    el.style.fontWeight = weight;
    out[weight] = ['bolder', 'lighter'].map((keyword) => {
      const child = el.appendChild(d.createElement('span'));
      child.style.fontWeight = keyword;
      return read(w, child, ['font-weight'])[0];
    });
  }
  for (const tag of ['h1', 'h2', 'h5', 'b', 'small', 'big', 'sub', 'dialog'])
    out[tag] = read(w, d.body.appendChild(d.createElement(tag)), ['font-size', 'font-weight', 'padding-top']);
  const h1 = d.body.appendChild(d.createElement('h1'));
  out.h1b = read(w, h1.appendChild(d.createElement('b')), ['font-size', 'font-weight']);
  const detached = d.createElement('div');
  detached.style.width = '2em';
  out.detached = read(w, detached, ['width', 'font-size']);
  return out;
}
parity('computed values: lengths, font sizes and weights (jsdom 30)', lengths);
// jsdom 29 for the values before (without the math functions its parser
// simplifies or drops; older ones differ in which units cssstyle takes).
parity(
  'computed values: lengths, font sizes and weights (jsdom 29)',
  (w) =>
    lengths(
      w,
      UNITS.filter((u) => !/(min|max|clamp)\(|\//.test(u)),
    ),
  { jsdom: 29 },
);

test('computed values: em, keywords and bolder per jsdom 30 release', () => {
  for (const [jsdom, h1, b] of [
    ['29.1.1', '2em', 'bolder'],
    ['30.0.0', '32px', 'bolder'],
    ['30.1.0', '32px', '700'],
    ['30.1.3', '32px', '700'],
  ]) {
    const w = createWindow({ jsdom });
    const d = w.document;
    assert.equal(w.getComputedStyle(d.body.appendChild(d.createElement('h1'))).fontSize, h1, jsdom);
    assert.equal(w.getComputedStyle(d.body.appendChild(d.createElement('b'))).fontWeight, b, jsdom);
  }
});

test('computed values: the cssstyle each jsdom release installs is the default', () => {
  // cssstyle 3 keeps Red as written; 4.6 (jsdom 23.1.0 and later) lowercases it and knows Canvas.
  for (const [jsdom, red, canvas] of [
    ['21.0.0', 'Red', ''],
    ['21.1.2', 'Red', ''],
    ['23.0.0', 'Red', ''],
    ['23.1.0', 'red', 'canvas'],
    ['24.1.3', 'red', 'canvas'],
  ]) {
    assert.equal(profileColor({ jsdom }, 'color: Red')[0], red, jsdom);
    assert.equal(profileColor({ jsdom }, 'color: Canvas')[0], canvas, jsdom);
  }
});

// --- shorthands with var() ---------------------------------------------------------

// A box shorthand declared with var() hides the user agent sheet's and
// earlier longhands (padding-top '', from 29.0.2 0): Ant Design's autosize
// TextArea reads a textarea's padding and border widths
// (computedStyle['padding-bottom']) with padding: var(--p) var(--q) and
// border-width: var(--w) declared, and writes heights from them.
const VAR_PROPS = [
  'padding',
  'padding-top',
  'padding-left',
  'padding-bottom',
  'border-width',
  'border-top-width',
  'border-bottom-width',
  'border-top-style',
  'border-style',
  'margin',
  'margin-top',
];
function varShorthands(w) {
  const d = w.document;
  d.head.innerHTML = `<style>
    .v { --p: 4px; --q: 11px; --lw: 1px }
    .a { box-sizing: border-box; padding: var(--p) var(--q) }
    .b { border-width: var(--lw); border-style: var(--lt) }
    .c { padding-top: 3px; margin-top: 3px }
    .d { padding: var(--p); margin: var(--p) 1px }
    .e { padding-top: 5px }
    .f { border: var(--lw) solid red }
    .g { border-top: var(--lw) solid }
  </style>`;
  const out = {};
  for (const tag of ['textarea', 'input', 'div', 'button']) {
    for (const cls of ['v a b', 'v a', 'v b', 'c d', 'd e', 'v f', 'v g', 'c', '']) {
      const el = d.body.appendChild(d.createElement(tag));
      el.className = cls;
      const cs = w.getComputedStyle(el);
      out[`${tag}.${cls}`] = VAR_PROPS.map((p) => [cs.getPropertyValue(p), cs[p]]);
    }
  }
  return out;
}
for (const jsdom of JSDOMS) parity(`computed values: shorthands with var() (jsdom ${jsdom})`, varShorthands, { jsdom });

// Their per-version details from jsdom 26 (cssstyle 4.6): before 27 the
// border shorthands hide only the user agent sheet's widths and styles
// (and a side its own longhands), in jsdom 28.1 and 29 an !important one does not
// override another !important declaration, and in the style attribute a
// longhand after one is dropped from 27 (before, the shorthand is).
const VAR_DETAIL_PROPS = [
  'padding',
  'padding-top',
  'padding-left',
  'border-top-width',
  'border-top-style',
  'border-top-color',
  'border-bottom-width',
  'border-bottom-style',
  'border-bottom-color',
  'border-left-width',
  'border-width',
  'border-style',
  'border-top',
  'border',
  'margin-top',
  'font-size',
  'font-weight',
  'line-height',
  'flex-grow',
  'flex-basis',
  'background-color',
  'background-image',
];
function varShorthandDetails(w) {
  const d = w.document;
  d.head.innerHTML = `<style>
    .p { font-size: 20px; font-weight: 700; line-height: 3; font-family: serif }
    .c { padding-top: 3px; margin-top: 3px; flex-grow: 2; background-color: red; border-top: 2px dotted blue }
    .q { border-bottom: 3px dashed green; border-left-width: 4px }
    .f { font: var(--f) } .x { flex: var(--x) } .b { background: var(--b) } .bp { background-position: var(--bp) }
    .bt { border-top: var(--bt) } .bc { border-color: var(--bc) } .bs { border-style: var(--bs) }
    .bw { border-width: var(--bw) } .bb { border: var(--b) } .bwt { border-width: 1px var(--bw) }
    .i { padding: 1px !important } .j { padding: var(--p) !important }
  </style>`;
  const out = {};
  const parent = d.body.appendChild(d.createElement('div'));
  parent.className = 'p';
  const read = (el, key) => {
    const cs = w.getComputedStyle(el);
    out[key] = VAR_DETAIL_PROPS.map((p) => [cs.getPropertyValue(p), cs[p]]);
  };
  for (const tag of ['div', 'textarea', 'button']) {
    for (const cls of [
      'f',
      'c f',
      'x',
      'c x',
      'b',
      'c b',
      'bp',
      'bt',
      'c bt',
      'bc',
      'c bc',
      'bs',
      'c bs',
      'i j',
      'j',
      'c j',
      'q bt',
      'bw',
      'q bw',
      'bb',
      'q bb',
      'bwt',
      'q bwt',
    ]) {
      const el = parent.appendChild(d.createElement(tag));
      el.className = cls;
      read(el, `${tag}.${cls}`);
    }
    for (const style of [
      'padding: var(--p)',
      'padding-top: 4px; padding: var(--p)',
      'padding: var(--p); padding-top: 4px',
      'border: var(--b)',
      'font: var(--f)',
    ]) {
      const el = parent.appendChild(d.createElement(tag));
      el.className = 'c';
      el.setAttribute('style', style);
      read(el, `${tag}[${style}]`);
    }
  }
  return out;
}
for (const jsdom of [26, 27, 28, 29, 30])
  parity(`computed values: shorthands with var(), per version (jsdom ${jsdom})`, varShorthandDetails, { jsdom });

test('computed values: shorthands with var() before cssstyle 4.4 keep the user agent sheet', () => {
  for (const [cssstyle, top] of [
    ['4.1.0', '2px'],
    ['4.6.0', ''],
  ]) {
    const w = createWindow({ jsdom: '26.1.0', cssstyle });
    const d = w.document;
    d.head.innerHTML = '<style>.a { padding: var(--p) }</style>';
    const el = d.body.appendChild(d.createElement('textarea'));
    el.className = 'a';
    assert.equal(w.getComputedStyle(el).paddingTop, top, cssstyle);
  }
});

// A pending longhand and a longhand declared as itself meet by order, not
// by importance or specificity, before jsdom 30.1.3 (from it only two
// !important ones do). Ant Design's bordered Descriptions declares
// padding: var(--p) var(--q) on its cells and padding-bottom: var(--b) in
// a later, less specific rule (and padding-bottom: 0 for the last row);
// its tests read the cell's padding-bottom.
const BY_ORDER_PROPS = [
  'padding',
  'padding-top',
  'padding-bottom',
  'padding-left',
  'margin',
  'margin-bottom',
  'border-bottom-width',
  'border-bottom',
];
const BY_ORDER = {
  antd: `.d.d > .v > table > tbody > .r > td { padding: var(--p) var(--q) }
    .d > .v > table > tbody > .r > td { padding-bottom: var(--b) }
    .d > .v > table > tbody > .r:last-child > td { padding-bottom: 0 }`,
  shorthandFirst: '.d.d td { padding: var(--p) var(--q) } td { padding-bottom: 7px }',
  shorthandLast: '.d.d td { padding-bottom: 7px } td { padding: var(--p) }',
  importantShorthand: '.d.d td { padding: var(--p) !important } td { padding-bottom: 7px }',
  importantLonghand: 'td { padding-bottom: 7px !important } .d.d td { padding: var(--p) }',
  bothImportantShorthandFirst: '.d.d td { padding: var(--p) !important } td { padding-bottom: 7px !important }',
  bothImportantShorthandLast: '.d.d td { padding-bottom: 7px !important } td { padding: var(--p) !important }',
  margin: '.d.d td { margin: var(--m) } td { margin-bottom: 7px }',
  borderSide: '.d.d td { border-bottom: var(--b) } td { border-bottom-width: 7px }',
  laterSheet: ['.d.d td { padding: var(--p) }', 'td { padding-bottom: 7px }'],
  // Three rules: before jsdom 28.1 the latest one (pending here: all rules
  // apply in document order), from 28.1 each declared property's winner by
  // specificity (7px).
  pendingAfter: '.d.d td { padding: var(--a) } td { padding-bottom: 7px } td { padding: var(--a) }',
  pendingAfterMoreSpecific: 'td { padding: var(--a) } td { padding-bottom: 7px } .d.d td { padding: var(--a) }',
  declaredAfter: '.d.d td { padding-bottom: 3px } td { padding: var(--a) } td { padding-bottom: 7px }',
  declaredAfterMoreSpecific: 'td { padding-bottom: 3px } td { padding: var(--a) } .d.d td { padding-bottom: 7px }',
  importantBetween: '.d.d td { padding: var(--a) } td { padding-bottom: 7px !important } td { padding: var(--a) }',
  styleAttribute: '.d.d td { padding: var(--p) } td { padding-bottom: 7px }',
  // The style attribute's padding-bottom over pending and declared ones.
  styleAttributeLonghand: '.d.d td { padding: var(--p) } td { padding-bottom: 7px } td { padding: var(--q) }',
  styleAttributeImportant: '.d.d td { padding: var(--p) !important } td { padding-bottom: 7px }',
  // A shorthand without var() that wins, with pending rules elsewhere.
  settledWinner: '.d.d td { padding: 8px } .none td { padding: var(--p) } .none td { padding-bottom: 7px }',
};
function pendingByOrder(w) {
  const d = w.document;
  const out = {};
  for (const [key, css] of Object.entries(BY_ORDER)) {
    d.head.textContent = '';
    // One style element per sheet, in order.
    for (const text of [css].flat()) d.head.appendChild(d.createElement('style')).textContent = text;
    d.body.innerHTML =
      '<div class="d"><div class="v"><table><tbody><tr class="r"><td>a</td></tr><tr class="r"><td>b</td></tr></tbody></table></div></div>';
    for (const td of d.querySelectorAll('td')) {
      if (key === 'styleAttribute') td.setAttribute('style', 'padding-top: 2px');
      if (key.startsWith('styleAttribute') && key !== 'styleAttribute') td.setAttribute('style', 'padding-bottom: 3px');
      const cs = w.getComputedStyle(td);
      out[`${key} ${td.textContent}`] = BY_ORDER_PROPS.map((p) => [cs.getPropertyValue(p), cs[p]]);
    }
  }
  return out;
}
for (const jsdom of [26, 27, 28, 29, 30])
  parity(`computed values: a pending longhand and a declared one meet by order (jsdom ${jsdom})`, pendingByOrder, {
    jsdom,
  });

test('computed values: a pending longhand and a declared one meet by order before jsdom 30.1.3', () => {
  const read = (jsdom, css) => {
    const w = createWindow({ jsdom });
    const d = w.document;
    d.head.innerHTML = `<style>${css}</style>`;
    d.body.innerHTML = '<div class="d"><table><tbody><tr><td></td></tr></tbody></table></div>';
    return w.getComputedStyle(d.querySelector('td')).paddingBottom;
  };
  // jsdom 30.1.0 to 30.1.2: the later one; 30.1.3: the more specific one,
  // the later one of two !important ones.
  for (const [jsdom, first, last, important] of [
    ['30.1.2', '7px', '0', '7px'],
    ['30.1.3', '0', '7px', '7px'],
  ]) {
    assert.equal(read(jsdom, '.d.d td { padding: var(--p) } td { padding-bottom: 7px }'), first, jsdom);
    assert.equal(read(jsdom, '.d.d td { padding-bottom: 7px } td { padding: var(--p) }'), last, jsdom);
    assert.equal(
      read(jsdom, '.d.d td { padding: var(--p) !important } td { padding-bottom: 7px !important }'),
      important,
      jsdom,
    );
  }
  // Before cssstyle 4.4 a shorthand with var() declares no longhands.
  const w = createWindow({ jsdom: '26.1.0', cssstyle: '4.1.0' });
  w.document.head.innerHTML = '<style>.d.d td { padding: var(--p) } td { padding-bottom: 7px }</style>';
  w.document.body.innerHTML = '<div class="d"><table><tbody><tr><td></td></tr></tbody></table></div>';
  assert.equal(w.getComputedStyle(w.document.querySelector('td')).paddingBottom, '7px');
});

// --- document order (#121) ---------------------------------------------------------

// Before jsdom 28.1.0 (black box, 20.0.0 to 28.0.0, on clean installs of
// each release) the page's style rules apply in document order: selector
// specificity and !important count for nothing, the style attribute wins
// over all rules, and any rule over the user agent sheet. The sheets are
// in document.styleSheets order, which before 30.1.2 is the order they
// were created in (a <style> inserted before another, or one whose text
// changes, comes last). Rules in @media screen apply at their place, in
// @media all (or an empty list) only from 29.
const ORDER_PROPS = ['color', 'padding-top', 'padding-bottom', 'padding', 'border-top-color', 'display', '--x'];
const ORDER = {
  specificity: '.a.b > td { color: red } td { color: blue }',
  specificityLast: 'td { color: blue } .a.b > td { color: red }',
  id: '#c { color: red } td { color: blue }',
  selectorList: '.b, .a.b > td { color: red } td { color: blue }',
  important: 'td { color: blue !important } .a.b > td { color: red }',
  importantBoth: '#c { color: red !important } td { color: blue !important }',
  importantSameSpecificity: '.a > td { color: red !important } .b > td { color: blue }',
  sheets: ['.a.b > td { color: red }', 'td { color: blue }'],
  sheetsLast: ['td { color: blue }', '.a.b > td { color: red }'],
  mediaScreen: '@media screen { .a.b > td { color: red } } td { color: blue }',
  mediaScreenLast: '.a.b > td { color: red } @media screen { td { color: blue } }',
  mediaAll: '.a > td { color: red } @media all { .b > td { color: blue } }',
  mediaEmpty: '.a > td { color: red } @media { .b > td { color: blue } }',
  supports: '.a > td { color: red } @supports (color: red) { .b > td { color: blue } }',
  custom: '.a.b > td { --x: 1 } td { --x: 2 }',
  longhandFirst: '.a.b > td { padding-top: 2px } td { padding: 1px }',
  shorthandFirst: '.a.b > td { padding: 1px } td { padding-top: 2px }',
  border: '.a.b > td { border: 1px solid red } td { border-top-color: blue }',
  display: '.a.b > td { display: none } td { display: block }',
  pendingFirst: '.a.b > td { padding: var(--p) } td { padding-bottom: 7px }',
  pendingLast: '.a.b > td { padding-bottom: 7px } td { padding: var(--p) }',
  pendingThree: '.a.b > td { padding: var(--a) } td { padding-bottom: 7px } td { padding: var(--b) }',
  varThenPlain: '.a.b > td { padding: var(--p) } td { padding: 3px }',
  plainThenVar: '.a.b > td { padding: 3px } td { padding: var(--p) }',
  styleAttribute: 'td { color: blue !important }',
  styleAttributeImportant: 'td { color: blue !important }',
};
// Sheets changed after they were made: [initial sheets, change].
const SHEET_CHANGES = {
  insertedBefore: [
    ['.b > td { color: red }'],
    (d) => d.head.prepend(Object.assign(d.createElement('style'), { textContent: '.a > td { color: blue }' })),
  ],
  textChanged: [
    ['.a > td { color: blue }', '.b > td { color: red }'],
    (d) => (d.head.firstChild.textContent = '.a > td { color: green }'),
  ],
  sameText: [
    ['.a > td { color: blue }', '.b > td { color: red }'],
    (d) => (d.head.firstChild.textContent = d.head.firstChild.textContent),
  ],
  textAppended: [
    ['.a > td { color: blue }', '.b > td { color: red }'],
    (d) => d.head.firstChild.appendChild(d.createTextNode(' ')),
  ],
  moved: [['.a > td { color: blue }', '.b > td { color: red }'], (d) => d.head.prepend(d.head.lastChild)],
  // A comment or an element in a style element does not make a new sheet.
  comment: [
    ['.a > td { color: blue }', '.b > td { color: red }'],
    (d) => d.head.firstChild.appendChild(d.createComment('c')),
  ],
  element: [
    ['.a > td { color: blue }', '.b > td { color: red }'],
    (d) => d.head.firstChild.appendChild(d.createElement('b')),
  ],
  // A moved style element's sheet is made again from its text, and so is
  // one whose text is set to the same data.
  movedAfterEdit: [
    ['.a > td { color: red }', '.b > td { color: red }'],
    (d) => {
      d.styleSheets[1].cssRules[0].style.color = 'blue';
      d.head.prepend(d.head.lastChild);
    },
  ],
  sameDataAfterEdit: [
    ['.a > td { color: red }', '.b > td { color: red }'],
    (d) => {
      d.styleSheets[0].cssRules[0].style.color = 'blue';
      const text = d.head.firstChild.firstChild;
      text.data = text.data;
    },
  ],
  insertRule: [['.a > td { color: blue }', '.b > td { color: red }'], (d) => d.styleSheets[0].insertRule('td { }', 1)],
  ruleStyle: [
    ['.a.b > td { color: red } td { color: blue }'],
    (d) => (d.styleSheets[0].cssRules[0].style.color = 'green'),
  ],
  insertRuleFirst: [['.a.b > td { color: red }'], (d) => d.styleSheets[0].insertRule('td { color: blue }', 0)],
};
const ORDER_TABLE = '<table><tbody><tr class="a b"><td id="c">a</td></tr></tbody></table>';
function documentOrder(w, skip = new Set()) {
  const d = w.document;
  const out = {};
  const sheets = (texts) => {
    d.head.textContent = '';
    for (const text of texts) d.head.appendChild(d.createElement('style')).textContent = text;
  };
  const record = (key) => {
    const td = d.querySelector('td');
    const cs = w.getComputedStyle(td);
    out[key] = ORDER_PROPS.map((p) => cs.getPropertyValue(p));
  };
  for (const [key, css] of Object.entries(ORDER)) {
    if (skip.has(key)) continue;
    sheets([css].flat());
    d.body.innerHTML = ORDER_TABLE;
    if (key === 'styleAttribute') d.querySelector('td').setAttribute('style', 'color: green');
    if (key === 'styleAttributeImportant') d.querySelector('td').setAttribute('style', 'color: green !important');
    record(key);
  }
  d.body.innerHTML = ORDER_TABLE;
  for (const [key, [texts, change]] of Object.entries(SHEET_CHANGES)) {
    if (skip.has(key)) continue;
    sheets(texts);
    w.getComputedStyle(d.querySelector('td')).color;
    change(d);
    record(key);
    out[`${key} sheets`] = [...d.styleSheets].map((sheet) => [...sheet.cssRules].map((r) => r.selectorText).join());
  }
  return out;
}
// From jsdom 28.1 a rule's style edited after a read does not change the
// computed style (to 30.0.1, #137), not modeled.
const NEWER_GAPS = new Set(['ruleStyle']);
for (const jsdom of JSDOMS)
  parity(
    `computed values: style rules in document order before jsdom 28.1 (jsdom ${jsdom})`,
    (w) => documentOrder(w, jsdom >= 28 ? NEWER_GAPS : undefined),
    { jsdom },
  );

// Before jsdom 28.1.0 the user agent sheet is under all of the page's
// rules, its [hidden] { display: none } too: a display rule shows an element
// with the hidden attribute. From 28.1.0 (black box, 28.1.0 to 30.1.3, #136)
// jsdom cascades the user agent sheet's rules with the page's by
// specificity, the page's winning ties: * { font-weight: normal } leaves a b
// bolder, :where(div) { display: inline } a div block, and the hidden
// attribute's display: none is a rule as specific as
// [hidden]:not([hidden=until-found i]):not(embed): .x or div.x does not show
// an element with hidden, div.x.y and #t do.
function underRules(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>* { font-weight: normal } div { display: inline } .x { display: block } span { display: flex } #t { display: block } .a.b { display: none } div.a { display: block } div.c.d { display: block }</style>';
  d.body.innerHTML =
    '<b>b</b><div>div</div><p class="x" hidden>p</p><span hidden>span</span><section id="t" hidden>s</section><div class="a b" hidden>d</div><div class="c d" hidden>cd</div><i hidden>i</i><div hidden style="display: inline">inline</div><embed hidden>';
  return [...d.body.children].map((el) => {
    const cs = w.getComputedStyle(el);
    return [el.localName, cs.display, cs.fontWeight];
  });
}
for (const jsdom of JSDOMS)
  parity(`computed values: the user agent sheet and the page's rules (jsdom ${jsdom})`, underRules, { jsdom });

// From jsdom 28.1.0 (black box, 28.1.0 to 30.1.3, #136): user agent rules
// against the page's by specificity, for each kind of declaration. To
// 30.1.2 the page's shorthand wins over a user agent longhand, or a
// shorthand it does not contain, whatever their specificity (* { font:
// 10px serif } gives an h1 10px; * { border: 0 } an hr no border, but not *
// { border-top: 0 } an iframe, whose border: 2px inset contains it), and
// margin and padding apply in document order after the user agent sheet's
// (td { padding-top: 3px } * { padding: 0 } gives a cell 3px 1px 1px).
const UA_CASES = [
  [
    '* { display: inline }',
    '<p></p><li></li><span></span><dialog></dialog><embed hidden><div popover></div>',
    'display',
  ],
  ['[hidden] { display: block }', '<div hidden></div><span hidden></span>', 'display'],
  ['[hidden][hidden]:not(embed) { display: block }', '<div hidden></div>', 'display'],
  [
    '.x.y { display: block }',
    '<div class="x y" hidden></div><dialog class="x y"></dialog><div class="x y" popover></div>',
    'display',
  ],
  [
    '.x { display: flex } dialog.x { display: block }',
    '<dialog class="x"></dialog><dialog></dialog><dialog class="x" open hidden></dialog>',
    'display',
  ],
  [
    '#t { display: block }',
    '<div id="t" hidden></div><div id="t" popover hidden></div><div id="t" popover></div>',
    'display',
  ],
  ['* { display: block !important }', '<div hidden></div><input type="hidden">', 'display'],
  ['.x.y.z { display: block }', '<div class="x y z" popover hidden></div>', 'display'],
  ['* { font-weight: normal }', '<b></b><h1></h1><strong></strong><th></th>', 'font-weight'],
  ['b { font-weight: normal }', '<b></b>', 'font-weight'],
  ['body { font-weight: normal }', '<b></b>', 'font-weight'],
  ['* { font-style: normal }', '<em></em><i></i>', 'font-style'],
  ['* { font-size: 10px }', '<h1></h1><small></small>', 'font-size'],
  ['* { font: 10px serif }', '<h1></h1><code></code>', 'font-size'],
  ['* { font: 10px serif }', '<b></b><h1></h1>', 'font-weight'],
  ['* { font: 10px serif }', '<code></code>', 'font-family'],
  ['* { font-family: serif }', '<code></code><pre></pre>', 'font-family'],
  ['* { color: red }', '<a href="x"></a><mark></mark><b><mark><i></i></mark></b>', 'color'],
  ['a { color: red }', '<a href="x"></a><a></a>', 'color'],
  ['* { text-decoration: none }', '<a href="x"></a><u></u>', 'text-decoration'],
  ['* { list-style-type: none } ul { list-style-type: square }', '<ul><li><ul></ul></li></ul>', 'list-style-type'],
  ['* { white-space: normal } * { unicode-bidi: normal }', '<pre></pre><div></div>', 'white-space'],
  ['* { unicode-bidi: normal }', '<div></div><bdi></bdi>', 'unicode-bidi'],
  ['* { box-sizing: content-box; text-align: left }', '<button></button>', 'box-sizing'],
  ['* { box-sizing: content-box; text-align: left }', '<button></button>', 'text-align'],
  ['* { background: red }', '<mark></mark>', 'background-color'],
  ['* { background-color: red }', '<mark></mark><dialog open></dialog>', 'background-color'],
  ['* { overflow: visible }', '<hr>', 'overflow'],
  ['* { position: static }', '<dialog open></dialog>', 'position'],
  ['* { border: 0 }', '<hr><iframe></iframe><fieldset></fieldset>', 'border-top-width'],
  ['* { border: 0 }', '<hr><fieldset></fieldset>', 'border-top-style'],
  ['* { border-top: 0 }', '<hr><iframe></iframe>', 'border-top-style'],
  ['* { border-top: 0 }', '<iframe></iframe>', 'border-top-width'],
  ['* { border-width: 0 }', '<hr><iframe></iframe>', 'border-top-width'],
  ['* { border-style: none }', '<hr>', 'border-top-style'],
  ['* { border-top-style: none }', '<hr>', 'border-top-style'],
  ['* { border-color: red }', '<fieldset></fieldset>', 'border-top-color'],
  ['* { margin: 0 }', '<dialog open></dialog>', 'margin-top'],
  ['* { margin-top: 0 }', '<dialog open></dialog>', 'margin'],
  ['* { padding: 0 }', '<dialog open></dialog><div popover></div>', 'padding-top'],
  ['[popover] { padding: 0 }', '<div popover></div>', 'padding-top'],
  ['* { padding-top: 0 }', '<table><tr><td></td></tr></table>', 'padding'],
  ['* { padding-top: 0 }', '<table><tr><td style="padding-left: 2px"></td></tr></table>', 'padding'],
  ['* { padding: 0 }', '<table><tr><td style="padding-top: 2px"></td></tr></table>', 'padding'],
  ['td { padding: 0 }', '<table><tr><td></td></tr></table>', 'padding'],
  ['* { padding: 0 !important }', '<table><tr><td></td></tr></table>', 'padding'],
  ['* { padding-top: 0 !important }', '<table><tr><td></td></tr></table>', 'padding-top'],
  ['* { padding: 0 } td { padding-top: 3px }', '<table><tr><td></td></tr></table>', 'padding'],
  ['td { padding-top: 3px } * { padding: 0 }', '<table><tr><td></td></tr></table>', 'padding'],
  ['td { padding-top: 3px } * { padding: 0 }', '<table><tr><td></td></tr></table>', 'padding-left'],
  ['* { padding: var(--p) }', '<table><tr><td></td></tr></table>', 'padding-top'],
  ['* { padding-top: var(--p) }', '<table><tr><td></td></tr></table>', 'padding-top'],
  ['* { vertical-align: top }', '<table><tr><td></td></tr></table>', 'vertical-align'],

  [':where(div) { display: inline } td { display: block } html { display: inline }', '<div></div>', 'display'],
  [':where(b) { font-weight: normal }', '<b></b>', 'font-weight'],
  [':where(td) { padding: 0 }', '<table><tr><td></td></tr></table>', 'padding-left'],
];
function userAgentBySpecificity(w) {
  const d = w.document;
  return UA_CASES.map(([css, markup, prop]) => {
    d.head.innerHTML = `<style>${css}</style>`;
    d.body.innerHTML = markup;
    const els = markup.startsWith('<table') ? [d.querySelector('td')] : [...d.body.querySelectorAll('*')];
    return [css, prop, ...els.map((el) => w.getComputedStyle(el).getPropertyValue(prop))];
  });
}
// jsdom 28.1.0 is measured on a fresh window per case: from the second
// element it reads in a window, depending on the page's rules, it can
// leave out the user agent sheet's [hidden], [popover], dialog:not([open])
// and :link rules (with .x.y { display: block }, <i></i><div class="x y"
// hidden> gives the div block, alone none; with :where(p) { color: red }
// a later <div popover> is block). 29 and later do not (not modeled).
for (const jsdom of [29, 30])
  parity(
    `computed values: the user agent sheet by specificity from jsdom 28.1 (jsdom ${jsdom})`,
    userAgentBySpecificity,
    {
      jsdom,
    },
  );
// The same cases, and the 30.1.3 values (the shorthand by specificity:
// * { font: 10px serif } leaves an h1 20px).
test('computed values: the user agent sheet by specificity in jsdom 28.1.0 and 30.1.3', () => {
  for (const [css, markup, prop, ...expected] of [
    ['.x.y { display: block }', '<div class="x y" hidden></div>', 'display', 'none', 'none'],
    ['div.x.y { display: block }', '<div class="x y" hidden></div>', 'display', 'block', 'block'],
    ['#t { display: block }', '<div id="t" hidden></div>', 'display', 'block', 'block'],
    ['.x { display: block }', '<dialog class="x"></dialog>', 'display', 'none', 'none'],
    ['dialog.x { display: block }', '<dialog class="x"></dialog>', 'display', 'block', 'block'],
    ['* { display: inline }', '<li></li>', 'display', 'list-item', 'list-item'],
    ['* { display: block !important }', '<input type="hidden">', 'display', 'block', 'block'],
    ['* { font-weight: normal }', '<b></b>', 'font-weight', 'bolder', '700'],
    ['* { font: 10px serif }', '<h1></h1>', 'font-size', '10px', '20px'],
    ['* { border: 0 }', '<hr>', 'border-top-width', '0px', '1px'],
    ['* { border-top: 0 }', '<iframe></iframe>', 'border-top-width', '2px', '2px'],
    ['* { margin-top: 0 }', '<dialog open></dialog>', 'margin', 'auto', 'auto'],
    [
      'td { padding-top: 3px } * { padding: 0 }',
      '<table><tr><td></td></tr></table>',
      'padding',
      '3px 1px 1px',
      '3px 1px 1px',
    ],
    ['* { padding: var(--p) }', '<table><tr><td></td></tr></table>', 'padding-top', '1px', '1px'],
  ]) {
    for (const [i, jsdom] of ['28.1.0', '30.1.3'].entries()) {
      const w = createWindow({ jsdom });
      w.document.head.innerHTML = `<style>${css}</style>`;
      w.document.body.innerHTML = markup;
      const el = markup.startsWith('<table') ? w.document.querySelector('td') : w.document.body.firstElementChild;
      assert.equal(w.getComputedStyle(el).getPropertyValue(prop), expected[i], `${jsdom} ${css} ${markup}`);
    }
  }
});

test('computed values: document order to jsdom 28.0.0, specificity from 28.1.0', () => {
  const read = (jsdom, css, markup = ORDER_TABLE, prop = 'color') => {
    const w = createWindow({ jsdom });
    w.document.head.innerHTML = `<style>${css}</style>`;
    w.document.body.innerHTML = markup;
    return w
      .getComputedStyle(
        w.document.body.firstElementChild.matches('table')
          ? w.document.querySelector('td')
          : w.document.body.firstElementChild,
      )
      .getPropertyValue(prop);
  };
  for (const [jsdom, specificity, important, hidden] of [
    ['20.0.0', 'blue', 'red', 'block'],
    ['27.4.0', 'rgb(0, 0, 255)', 'rgb(255, 0, 0)', 'block'],
    ['28.0.0', 'rgb(0, 0, 255)', 'rgb(255, 0, 0)', 'block'],
    ['28.1.0', 'rgb(255, 0, 0)', 'rgb(0, 0, 255)', 'none'],
  ]) {
    assert.equal(read(jsdom, ORDER.specificity), specificity, jsdom);
    assert.equal(read(jsdom, ORDER.important), important, jsdom);
    assert.equal(read(jsdom, 'div { display: block }', '<div hidden></div>', 'display'), hidden, jsdom);
  }
});

test('computed values: @media all applies from jsdom 29.0.0', () => {
  for (const [jsdom, color] of [
    ['28.1.0', 'rgb(0, 0, 0)'],
    ['29.0.0', 'rgb(0, 0, 255)'],
  ]) {
    const w = createWindow({ jsdom });
    w.document.head.innerHTML = '<style>@media all { div { color: blue } }</style>';
    w.document.body.innerHTML = '<div></div>';
    assert.equal(w.getComputedStyle(w.document.querySelector('div')).color, color, jsdom);
  }
});

test('computed values: style sheets in creation order before jsdom 30.1.2', () => {
  for (const [jsdom, order, color] of [
    ['30.0.1', '.b .a', 'rgb(0, 0, 255)'],
    ['30.1.2', '.a .b', 'rgb(255, 0, 0)'],
  ]) {
    const w = createWindow({ jsdom });
    const d = w.document;
    d.head.innerHTML = '<style>.b { color: red }</style>';
    d.body.innerHTML = '<div class="a b"></div>';
    const style = d.createElement('style');
    style.textContent = '.a { color: blue }';
    d.head.prepend(style);
    assert.equal([...d.styleSheets].map((s) => s.cssRules[0].selectorText).join(' '), order, jsdom);
    assert.equal(w.getComputedStyle(d.querySelector('div')).color, color, jsdom);
  }
});

// jsdom 28.0.0 (black box, a single-jsdom install of each release) is
// 27.4.0 here and 28.1.0 is 29: writes to computed styles (from 28.1.0 the
// methods throw), and a declaration with var() in a style rule is not
// !important from 28.1.0 to 29.1.1 (an !important padding: 1px wins over
// padding: var(--p) !important, a more specific color: red over color:
// var(--c, blue) !important; before 28.1.0 rules apply in document order).
test('computed values: computed style writes and var() with !important in rules from jsdom 28.1.0', () => {
  const read = (jsdom) => {
    const w = createWindow({ jsdom });
    const d = w.document;
    d.head.innerHTML =
      '<style>.i { padding: 1px !important } .j { padding: var(--p) !important } .k.k { color: red } .k { color: var(--c, blue) !important }</style>';
    d.body.innerHTML = '<p class="i j k"></p>';
    const cs = w.getComputedStyle(d.querySelector('p'));
    let write = 'ok';
    try {
      cs.setProperty('width', '10px');
    } catch (e) {
      write = e.name;
    }
    return [cs.paddingTop, cs.color, write];
  };
  assert.deepEqual(['27.4.0', '28.0.0', '28.1.0', '29.1.1', '30.1.3'].map(read), [
    ['', 'var(--c, blue)', 'ok'],
    ['', 'var(--c, blue)', 'ok'],
    ['1px', 'rgb(255, 0, 0)', 'NoModificationAllowedError'],
    ['1px', 'rgb(255, 0, 0)', 'NoModificationAllowedError'],
    ['0', 'var(--c, blue)', 'NoModificationAllowedError'],
  ]);
});

// A longhand, a shorthand without var() and a shorthand with var(), all
// matching (padding-bottom, black box, each jsdom alias with its own
// cssstyle): 26.1.0 and 27.4.0 give '' for the first order, 28.1.0 to
// 30.1.2 apply them in document order (8px, #122), 30.1.3 gives '0';
// 7px when the longhand comes last.
test('computed values: a longhand, a shorthand and a var() shorthand', () => {
  const td = '<div class="d"><table><tbody><tr><td></td></tr></tbody></table></div>';
  // The expected values by jsdom release, in this order.
  const RELEASES = ['26.1.0', '27.4.0', '28.1.0', '29.1.1', '30.1.2', '30.1.3'];
  const by = (...values) => Object.fromEntries(RELEASES.map((jsdom, i) => [jsdom, values[i]]));
  const last = by('7px', '7px', '7px', '7px', '7px', '7px');
  const CASES = [
    [
      '.d.d td { padding-bottom: 7px !important } .d td { padding: 8px !important } td { padding: var(--p) !important }',
      by('', '', '8px', '8px', '0', '0'),
    ],
    [
      'td { padding: var(--p) !important } .d td { padding: 8px !important } .d.d td { padding-bottom: 7px !important }',
      last,
    ],
    [
      '.d td { padding: 8px !important } td { padding: var(--p) !important } .d.d td { padding-bottom: 7px !important }',
      last,
    ],
    [
      '.d.d td { padding-bottom: 7px } .d td { padding: 8px } td { padding: var(--p) }',
      by('', '', '8px', '8px', '8px', '7px'),
    ],
  ];
  for (const [css, expected] of CASES) {
    for (const [jsdom, value] of Object.entries(expected)) {
      const w = createWindow({ jsdom });
      w.document.head.innerHTML = `<style>${css}</style>`;
      w.document.body.innerHTML = td;
      assert.equal(w.getComputedStyle(w.document.querySelector('td')).paddingBottom, value, `${jsdom} ${css}`);
    }
  }
});

// A style attribute's declarations with var() and !important (#141, black
// box): from jsdom 28.1.0 to 29.1.1 they are not !important to the
// cascade (an !important rule's color: red wins over color: var(--c, blue)
// !important), but a pending longhand of one meets the rules' winner by
// order unless that comes from the same shorthand; in the attribute they
// stay !important to the other declarations. In jsdom 27 and 28 border and
// its sides with var() are dropped from the attribute, border-width and
// the others declare their longhands pending.
const INLINE_VAR_IMPORTANT = [
  'color: var(--c, blue) !important',
  'padding: var(--p, 5px) !important',
  'padding-top: var(--p, 5px) !important',
  'margin: 1px var(--m, 2px) !important',
  'border: var(--b, 1px solid) !important',
  'border-top: var(--b, 1px solid) !important',
  'border-width: var(--b, 1px) !important',
  'border-style: var(--b) !important',
  'background: var(--g) !important',
  'padding-top: 5px !important; padding: var(--p) !important',
  'color: var(--c, blue) !important; color: green',
  'color: red; border-top: var(--b); margin-top: 1px',
];
const RULES_IMPORTANT = [
  'color: red !important; padding-top: 3px !important; margin-top: 4px !important; border-top-width: 3px !important; border-top-style: solid !important; background-color: red !important',
  'color: red !important; padding: 3px !important; margin: 4px !important; border: 3px solid !important; background: red !important',
  'border-top: 3px solid !important',
  'border-width: 3px !important; border-style: solid !important',
  'color: red; padding-top: 3px; margin-top: 4px; border-top-width: 3px; border-top-style: solid',
];
const VAR_IMPORTANT_PROPS = [
  'color',
  'padding-top',
  'margin-top',
  'border-top-width',
  'border-top-style',
  'background-color',
];
for (const jsdom of [30, 29, 28, 27])
  parity(
    `computed values: the style attribute's var() with !important against rules (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      const out = [];
      for (const rules of RULES_IMPORTANT) {
        d.head.innerHTML = `<style>.r.r { ${rules} }</style>`;
        // From jsdom 29 a normal pending one against !important rules is not
        // modeled.
        for (const inline of INLINE_VAR_IMPORTANT.filter((text) => jsdom < 29 || text.includes('!important'))) {
          d.body.innerHTML = '<p class="r"></p>';
          const p = d.body.firstChild;
          p.setAttribute('style', inline);
          const cs = w.getComputedStyle(p);
          out.push(`${inline} | ${VAR_IMPORTANT_PROPS.map((name) => cs.getPropertyValue(name)).join(' ')}`);
        }
      }
      return out;
    },
    { jsdom },
  );

// A declaration with a priority token left over is dropped from the style
// attribute (#154 review, black box, jsdom 27.4.0 to 30.1.3): border-width:
// var(--w) !important !important leaves the rules' border widths alone.
for (const jsdom of [30, 29, 28, 27])
  parity(
    `computed values: the style attribute's var() with a priority token left over (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      const out = [];
      for (const rules of [
        '',
        'border-top-width: 3px; border-top-style: solid',
        'border-width: 3px !important; border-style: solid',
      ]) {
        d.head.innerHTML = `<style>.r.r { ${rules} }</style>`;
        for (const inline of [
          'border-width: var(--w) !important !important',
          'border-style: var(--s) !important !important',
          'padding: var(--p) !important !important',
          'color: var(--c) !important !important',
          'border-width: var(--w) !',
        ]) {
          d.body.innerHTML = '<textarea class="r"></textarea>';
          const t = d.body.firstChild;
          t.setAttribute('style', inline);
          const cs = w.getComputedStyle(t);
          out.push(
            `${rules} | ${inline} | ${['border-top-width', 'border-top-style', 'padding-top', 'color'].map((name) => cs.getPropertyValue(name)).join(' ')}`,
          );
        }
      }
      return out;
    },
    { jsdom },
  );

// The page's declarations of a box shorthand and its longhands (#122,
// black box): every order, importance and specificity of padding-bottom:
// 7px, padding: 8px and padding: var(--p) in three rules (and of two of
// them), with and without a style attribute. From jsdom 28.1.0 to 30.1.2
// they apply in document order, as setProperty would (cascade.js
// cascadeInOrder); from 28.1.0 the later of two !important declarations
// wins whatever their specificity.
const IN_ORDER_DECLS = { L: 'padding-bottom: 7px', P: 'padding: 8px', V: 'padding: var(--p)' };
const IN_ORDER_SELECTORS = ['.d.d td', '.d td', 'td'];
const permutations = (items) =>
  items.length <= 1
    ? [items]
    : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [item, ...p]));
const IN_ORDER_CASES = [];
for (const kinds of [
  ...permutations(['L', 'P', 'V']),
  ...permutations(['L', 'P']),
  ['L', 'V'],
  ['V', 'L'],
  ['P', 'V'],
  ['V', 'P'],
])
  for (const selectors of permutations([0, 1, 2]))
    for (let important = 0; important < 1 << kinds.length; important++)
      IN_ORDER_CASES.push(
        kinds
          .map(
            (kind, i) =>
              `${IN_ORDER_SELECTORS[selectors[i]]} { ${IN_ORDER_DECLS[kind]}${important & (1 << i) ? ' !important' : ''} }`,
          )
          .join(' '),
      );
const IN_ORDER_INLINE = ['padding-bottom: 5px', 'padding: var(--q)', 'padding-top: 3px !important', 'padding: 4px'];
for (const jsdom of [30, 29, 28, 27, 26])
  parity(
    `computed values: box shorthands and longhands in document order (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div class="d"><table><tbody><tr><td></td></tr></tbody></table></div>';
      const td = d.querySelector('td');
      const style = d.head.appendChild(d.createElement('style'));
      const out = [];
      IN_ORDER_CASES.forEach((css, i) => {
        style.textContent = css;
        // A style attribute on every fifth case.
        const inline = i % 5 === 0 ? IN_ORDER_INLINE[(i / 5) % IN_ORDER_INLINE.length] : null;
        if (inline) td.setAttribute('style', inline);
        else td.removeAttribute('style');
        const cs = w.getComputedStyle(td);
        // The shorthand from the same block from jsdom 28.1.0 (#155 review);
        // before, not modeled in every case.
        out.push(`${css} | ${inline ?? ''} | ${cs.paddingTop} ${cs.paddingBottom} | ${jsdom >= 28 ? cs.padding : ''}`);
      });
      // margin as padding.
      for (const css of [
        '.d.d td { margin: var(--m) } td { margin: 8px }',
        'td { margin: 8px } .d.d td { margin: var(--m) }',
        '.d.d td { margin-bottom: 7px } td { margin: var(--m) }',
        'td { margin: var(--m) } .d td { margin-top: 2px }',
        '.d.d td { margin: 1px 2px } td { margin-left: 3px }',
        '.d.d td { margin: 1px !important } td { margin: var(--m) !important }',
      ]) {
        style.textContent = css;
        td.removeAttribute('style');
        const cs = w.getComputedStyle(td);
        out.push(`${css} | ${cs.marginTop} ${cs.marginLeft} | ${cs.margin}`);
      }
      style.textContent =
        '.d.d td { color: red !important; margin: 1px !important } td { color: blue !important; margin-bottom: 2px !important }';
      td.removeAttribute('style');
      out.push(`${w.getComputedStyle(td).color} ${w.getComputedStyle(td).marginBottom}`);
      return out;
    },
    { jsdom },
  );

// A style attribute's margin or padding shorthand over a rule's with a
// CSS-wide keyword (#155 review, black box, jsdom 27.4.0 to 30.1.3): the
// attribute's value, 4px, not inherit.
for (const jsdom of [30, 29, 28, 27])
  parity(
    `computed values: an inline box shorthand over a rule's CSS-wide keyword (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      const style = d.head.appendChild(d.createElement('style'));
      const p = d.body.appendChild(d.createElement('p'));
      const out = [];
      for (const [css, inline] of [
        ['p { padding: inherit }', 'padding: 4px'],
        ['p { margin: inherit }', 'margin: 4px'],
        ['p { padding: initial }', 'padding: 4px'],
        ['p { padding: unset }', 'padding: 4px 2px'],
        ['p { margin: 1px }', 'margin: 4px'],
      ]) {
        style.textContent = css;
        p.setAttribute('style', inline);
        const cs = w.getComputedStyle(p);
        const name = css.includes('margin') ? 'margin' : 'padding';
        out.push(`${css} | ${inline} | ${cs.getPropertyValue(name)} ${cs.getPropertyValue(`${name}-top`)}`);
      }
      return out;
    },
    { jsdom },
  );

// After a style write the cascade parses the text the style wrote, but
// keeps what that text does not show (#154 review, black box, jsdom 27.4.0
// to 30.1.3): style.setProperty('border', 'var(--b)') after style.color
// keeps the color (the attribute, parsed as such, declares nothing in
// jsdom 27 and 28), and padding: var(--p) !important from the attribute
// keeps its place against .r { padding-top: 3px !important } after an
// opacity write that serializes it without !important.
for (const jsdom of [30, 29, 28, 27])
  parity(
    `computed values: the style's declarations after style writes (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      const out = [];
      const read = (el, names) => {
        const cs = w.getComputedStyle(el);
        return names.map((name) => cs.getPropertyValue(name)).join(' ');
      };
      for (const name of ['border', 'border-top', 'border-width']) {
        d.head.innerHTML = '';
        d.body.innerHTML = '<p></p>';
        const p = d.body.firstChild;
        p.style.color = 'red';
        p.style.setProperty(name, 'var(--b)');
        out.push(
          `${name} | ${p.getAttribute('style')} | ${read(p, ['color', 'border-top-width', 'border-top-style'])}`,
        );
        p.style.opacity = '0.5';
        out.push(`${name} | ${read(p, ['color', 'opacity'])}`);
      }
      for (const rule of ['padding-top: 3px !important', 'padding: 3px !important', 'padding-top: 3px']) {
        d.head.innerHTML = `<style>.r.r { ${rule} }</style>`;
        d.body.innerHTML = '<p class="r"></p>';
        const p = d.body.firstChild;
        p.setAttribute('style', 'padding: var(--p, 5px) !important');
        const before = read(p, ['padding-top']);
        p.style.opacity = '0.5';
        out.push(`${rule} | ${before} | ${p.getAttribute('style')} | ${read(p, ['padding-top', 'opacity'])}`);
        p.style.color = 'green';
        out.push(`${rule} | ${read(p, ['padding-top', 'color'])}`);
        p.setAttribute('style', 'padding: 7px !important; color: blue');
        out.push(`${rule} | ${p.style.cssText} | ${read(p, ['padding-top', 'color'])}`);
      }
      d.head.innerHTML = '';
      d.body.innerHTML = '<p></p>';
      const p = d.body.firstChild;
      p.setAttribute('style', 'color: var(--c, blue) !important');
      p.style.opacity = '0.5';
      p.style.color = 'green';
      out.push(`${p.getAttribute('style')} | ${read(p, ['color'])}`);
      p.removeAttribute('style');
      out.push(`${p.style.cssText} | ${read(p, ['color', 'opacity'])}`);
      // Set to the text the style wrote, the attribute is not parsed again
      // (jsdom 27 and 28 keep both declarations); any other text is.
      const sequences = [
        (q) => q.setAttribute('style', q.getAttribute('style')),
        (q) => {
          q.setAttribute('style', q.getAttribute('style'));
          q.setAttribute('style', q.getAttribute('style'));
        },
        (q) => {
          const text = q.getAttribute('style');
          q.removeAttribute('style');
          q.setAttribute('style', text);
        },
        (q) => {
          const text = q.getAttribute('style');
          q.setAttribute('style', 'color: blue');
          q.setAttribute('style', text);
        },
        (q) => q.setAttribute('style', `${q.getAttribute('style')} `),
      ];
      for (const [i, sequence] of sequences.entries()) {
        d.head.innerHTML = '<style>.r.r { padding-top: 3px !important }</style>';
        d.body.innerHTML = '<p class="r"></p><p class="r"></p>';
        const [a, b] = d.body.children;
        a.style.color = 'red';
        a.style.setProperty('border', 'var(--b)');
        sequence(a);
        b.setAttribute('style', 'padding: var(--p, 5px) !important');
        b.style.opacity = '0.5';
        sequence(b);
        // Parsed again, padding: var(--p, 5px) is a normal pending one
        // against an !important rule (not modeled, #147).
        out.push(
          `${i} | ${a.style.cssText} | ${read(a, ['color', 'border-top-width'])} | ${b.style.cssText} | ${i < 2 ? read(b, ['padding-top']) : ''}`,
        );
      }
      return out;
    },
    { jsdom },
  );

// From jsdom 28.1.0 (black box, 28.1.0 to 30.1.3) the later of two
// !important declarations wins whatever their specificity; normal ones by
// specificity. Before, all of them in document order (#121).
test('computed values: the later of two !important declarations wins from jsdom 28.1.0', () => {
  const read = (jsdom, css) => {
    const w = createWindow({ jsdom });
    w.document.head.innerHTML = `<style>${css}</style>`;
    w.document.body.innerHTML = '<div class="d"><p></p></div>';
    return w.getComputedStyle(w.document.querySelector('p')).color;
  };
  const important = '.d.d p { color: red !important } p { color: blue !important }';
  const normal = '.d.d p { color: red } p { color: blue }';
  for (const jsdom of ['28.1.0', '29.1.1', '30.1.2', '30.1.3']) {
    assert.equal(read(jsdom, important), 'rgb(0, 0, 255)', jsdom);
    assert.equal(read(jsdom, normal), 'rgb(255, 0, 0)', jsdom);
  }
  assert.equal(read('27.4.0', normal), 'rgb(0, 0, 255)');
});

// An !important longhand set over an !important shorthand loses its
// !important before jsdom 30 (compat.longhandLosesImportant); after that
// any later declaration of it wins, whatever its specificity (black box,
// 28.1.0 and 29.1.1: .d.d td { padding-bottom: 7px !important } then td {
// padding-bottom: 1px } gives 1px; 30.1.3 keeps 7px).
for (const jsdom of [30, 29, 28])
  parity(
    `computed values: a longhand that lost its !important in the block (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      d.body.innerHTML = '<div class="d"><table><tbody><tr><td></td></tr></tbody></table></div>';
      const td = d.querySelector('td');
      const style = d.head.appendChild(d.createElement('style'));
      return [
        '.d td { padding: 8px !important } .d.d td { padding-bottom: 7px !important } td { padding-bottom: 1px }',
        '.d td { padding: 8px !important } td { padding-bottom: 7px !important } .d.d td { padding-bottom: 1px }',
        '.d td { padding: 8px !important } .d.d td { padding-bottom: 7px !important } td { padding: 1px }',
        '.d.d td { padding: 8px !important } td { padding-bottom: 7px !important } .d td { padding-bottom: 1px } td { padding-bottom: 2px }',
        '.d td { margin: 8px !important } .d.d td { margin-bottom: 7px !important } td { margin-bottom: 1px }',
      ].map((css) => {
        style.textContent = css;
        const cs = w.getComputedStyle(td);
        return `${css} | ${cs.paddingTop} ${cs.paddingBottom} ${cs.marginBottom} | ${cs.padding}`;
      });
    },
    { jsdom },
  );

// --- inherited properties before jsdom 22.1.0 (#259) ---------------------------------

// Where nothing declares them, jsdom before 29.0.2 inherits visibility
// alone before 21.1.0, pointer-events too from 21.1.0, and color and
// caret-color from 22.1.0 (compat.legacyInherited; black box 20.0.3,
// 21.1.2 and 22.1.0, and the property list in jsdom's own 21.0.0, 21.1.0
// and 22.0.0): a span under <div style="color: red"> computes color ''
// in jsdom 20 and 21. Other properties compute to '' everywhere.
const INHERITED = ['color', 'visibility', 'pointer-events', 'caret-color', 'font-size', 'cursor'];
function inheritedProperties(w) {
  const d = w.document;
  d.head.innerHTML =
    '<style>.s { color: blue; pointer-events: none } .u { color: unset; pointer-events: unset }</style>';
  d.body.innerHTML =
    '<div id="a" style="color: red; visibility: hidden; pointer-events: none; caret-color: red; font-size: 3px; cursor: pointer">' +
    '<p><span></span></p><i class="u"></i></div><div class="s"><b></b></div>';
  const out = {};
  for (const sel of ['html', 'body', '#a', 'p', 'span', '.u', '.s', 'b'])
    out[sel] = read(w, d.querySelector(sel), [...INHERITED, 'border-top-color']);
  const detached = d.createElement('div');
  detached.style.color = 'red';
  out.detached = read(w, detached.appendChild(d.createElement('span')), INHERITED);
  return out;
}
for (const jsdom of [20, 21, 22, 26, 28, 30])
  parity(`computed values: the properties that inherit (jsdom ${jsdom}, #259)`, inheritedProperties, { jsdom });

test('computed values: color inherits from jsdom 22.1.0, pointer-events from 21.1.0 (#259)', () => {
  const inherited = (jsdom) => {
    const w = createWindow({ jsdom });
    w.document.body.innerHTML = '<div style="color: red; pointer-events: none; visibility: hidden"><span></span></div>';
    return read(w, w.document.querySelector('span'), ['color', 'pointer-events', 'visibility']);
  };
  assert.deepEqual(inherited('21.0.0'), ['', '', 'hidden']);
  assert.deepEqual(inherited('21.1.0'), ['', 'none', 'hidden']);
  assert.deepEqual(inherited('22.0.0'), ['', 'none', 'hidden']);
  assert.deepEqual(inherited('22.1.0'), ['rgb(255, 0, 0)', 'none', 'hidden']);
});

// A shorthand followed by one of its longhands in a style sheet rule
// (background: red; background-color: blue): warpdom keeps both, so the
// longhand wins, and removing it gives the shorthand's color; jsdom 27.1
// and later serialize the rule as background: red and compute red to
// 30.1.2 (docs/differences.md, not modeled; #259).
test('computed values: a style rule with a shorthand then its longhand (#259)', () => {
  for (const jsdom of ['27.4.0', '29.1.1', '30.1.3']) {
    const w = createWindow({ jsdom });
    w.document.head.innerHTML = '<style>.p { background: red; background-color: blue }</style>';
    w.document.body.innerHTML = '<div class="p"></div>';
    const rule = w.document.styleSheets[0].cssRules[0];
    const div = w.document.querySelector('.p');
    assert.equal(w.getComputedStyle(div).backgroundColor, 'rgb(0, 0, 255)', jsdom);
    rule.style.backgroundColor = '';
    w.document.body.append(w.document.createElement('i'));
    assert.equal(w.getComputedStyle(div).backgroundColor, 'rgb(255, 0, 0)', jsdom);
  }
});

// font declared !important in a style sheet, before jsdom 28.1: its
// longhands apply in document order, as every other declaration's, so the
// style attribute's font-size wins (jsdom with cssstyle 4.6, 23.1 to 26,
// and 27.0 to 28.0 keep the !important font's; docs/differences.md, not
// modeled; #259).
test('computed values: an !important font in a style sheet before jsdom 28.1 (#259)', () => {
  for (const [jsdom, cssstyle] of [['26.1.0', '4.6.0'], ['27.4.0'], ['28.1.0']]) {
    const w = createWindow({ jsdom, cssstyle });
    w.document.head.innerHTML = '<style>div { font: 20px serif !important }</style>';
    w.document.body.innerHTML = '<div style="font-size: 10px"></div>';
    const expected = jsdom === '28.1.0' ? '20px' : '10px';
    assert.equal(w.getComputedStyle(w.document.querySelector('div')).fontSize, expected, jsdom);
  }
});
