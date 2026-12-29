import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/index.js';
import { parity } from './parity.js';

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

test("style has jsdom's shape: methods on CSSStyleDeclaration, properties on CSSStyleProperties", () => {
  // (jsdom 30's: from 31, cssFloat is on CSSStyleDeclaration)
  const w = createWindow({ jsdom: 30 });
  const style = w.document.createElement('div').style;
  assert.ok(style instanceof w.CSSStyleDeclaration && style instanceof w.CSSStyleProperties);
  for (const key of [
    'cssText',
    'length',
    'item',
    'getPropertyValue',
    'getPropertyPriority',
    'setProperty',
    'removeProperty',
  ]) {
    assert.ok(own(w.CSSStyleDeclaration.prototype, key), key);
  }
  for (const key of ['backgroundColor', 'background-color', 'webkitAnimation', 'WebkitAnimation', 'cssFloat']) {
    assert.ok(own(w.CSSStyleProperties.prototype, key), key);
  }
  assert.ok('WebkitAnimation' in style); // React's vendor-prefix detection
  assert.equal(style.WebkitAnimation, '');
  assert.equal(w.document.createElement('div').style === w.document.createElement('div').style, false);
});

test('setting properties serializes like jsdom', () => {
  const el = createWindow().document.createElement('div');
  el.style.backgroundColor = 'red';
  el.style.setProperty('margin-top', '4px', 'important');
  assert.equal(el.style.cssText, 'background-color: red; margin-top: 4px !important;');
  assert.equal(el.style.length, 2);
  assert.equal(el.style.item(0), 'background-color');
  assert.equal(el.style.getPropertyValue('margin-top'), '4px');
  assert.equal(el.style.getPropertyPriority('margin-top'), 'important');
  assert.equal(el.style['background-color'], 'red');
  assert.equal(el.style.cssFloat, '');
  el.style.cssFloat = 'left';
  assert.equal(el.style.getPropertyValue('float'), 'left');
  el.style.webkitTransform = 'none';
  assert.equal(el.style.getPropertyValue('-webkit-transform'), 'none');
});

test('removing properties', () => {
  const el = createWindow().document.createElement('div');
  el.style.color = 'blue';
  el.style.width = '10px';
  el.style.color = '';
  assert.equal(el.style.cssText, 'width: 10px;');
  assert.equal(el.style.removeProperty('width'), '10px');
  assert.equal(el.style.cssText, '');
  el.style.height = '1px';
  el.style.height = null;
  assert.equal(el.style.length, 0);
});

test('the style attribute and the style object stay in sync', () => {
  const el = createWindow().document.createElement('div');
  el.setAttribute('style', 'color: blue; width:10px');
  assert.equal(el.style.color, 'blue');
  assert.equal(el.style.width, '10px');
  assert.equal(el.style.length, 2);
  el.style.color = '';
  assert.equal(el.getAttribute('style'), 'width: 10px;');
  el.setAttribute('style', 'height: 2px');
  assert.equal(el.style.cssText, 'height: 2px;');
  el.removeAttribute('style');
  assert.equal(el.style.length, 0);
});

test('cssText parsing handles semicolons inside url() and quotes', () => {
  const el = createWindow().document.createElement('div');
  el.style.cssText = 'background-image: url(data:image/png;base64,AAA); content: "a;b"; color: red !important';
  assert.equal(el.style.backgroundImage, 'url("data:image/png;base64,AAA")');
  assert.equal(el.style.content, '"a;b"');
  assert.equal(el.style.getPropertyPriority('color'), 'important');
  assert.equal(el.style.length, 3);
});

import { parity as cssParity } from './parity.js';

cssParity('CSS.escape and CSS.supports', (w) => [
  w.CSS.escape('#a.b:c'),
  w.CSS.escape('1x'),
  w.CSS.escape('-'),
  w.CSS.escape('-1a'),
  w.CSS.escape('\0'),
  w.CSS.escape('a\x7fb'),
  w.CSS.supports('display', 'grid'),
  w.CSS.supports('(display: grid)'),
  w.CSS.supports('foo', 'bar'),
  w.CSS.supports('display: grid'),
  w.CSS.supports('(display: grid) and (color: red)'),
  w.CSS.supports('(foo: x) or (color: red)'),
  w.CSS.supports('--x', '1'),
  String(w.CSS),
]);

cssParity('removing an absent style property does not add a style attribute', (w) => {
  const div = w.document.createElement('div');
  div.style.color = '';
  div.style.removeProperty('margin');
  const out = [div.outerHTML];
  div.style.color = 'red';
  div.style.color = '';
  out.push(div.outerHTML);
  const other = w.document.createElement('div');
  other.style.cssText = '';
  out.push(other.outerHTML);
  return out;
});

cssParity('style property writes are seen by cached queries', (w) => {
  const d = w.document;
  const e = d.body.appendChild(d.createElement('div'));
  const before = d.querySelectorAll('[style*="red"]').length;
  e.style.color = 'red';
  return [before, d.querySelectorAll('[style*="red"]').length];
});

cssParity('declared zero lengths serialize as 0px', (w) => {
  const d = w.document;
  d.body.innerHTML =
    '<div id=a style="width:0;margin:0;opacity:0;line-height:0;z-index:0;flex-grow:0;padding:0 0"></div>';
  const a = d.getElementById('a');
  const b = d.createElement('div');
  b.style.width = '0';
  b.style.right = 0;
  b.style.margin = '0 auto';
  b.style.top = '00';
  b.style.left = '-0';
  b.style.flexBasis = '0';
  b.style.setProperty('height', '0');
  b.style.opacity = '0';
  return [
    [
      a.style.width,
      a.style.margin,
      a.style.marginTop,
      a.style.opacity,
      a.style.lineHeight,
      a.style.zIndex,
      a.style.flexGrow,
      a.style.padding,
      a.getAttribute('style'),
    ],
    [
      b.style.width,
      b.style.right,
      b.style.margin,
      b.style.top,
      b.style.left,
      b.style.flexBasis,
      b.style.height,
      b.style.opacity,
      b.style.cssText,
    ],
  ];
});

cssParity('declared colors serialize as rgb()', (w) => {
  const e = w.document.createElement('div');
  const cases = [
    ['color', '#f00'],
    ['color', '#ff000080'],
    ['color', 'rgb(1,2,3)'],
    ['color', 'rgba(1,2,3,1)'],
    ['color', 'hsl(120,100%,25%)'],
    ['color', 'red'],
    ['color', 'Red'],
    ['color', 'transparent'],
    ['color', 'currentcolor'],
    ['border', '1px solid #0f0'],
    ['box-shadow', '0 0 2px #000'],
    ['background-color', 'RGB(1 2 3)'],
    ['outline-color', '#abc'],
    ['fill', '#f00'],
    ['width', '10px'],
  ];
  return cases.map(([p, v]) => {
    e.removeAttribute('style');
    e.style.setProperty(p, v);
    return e.style.getPropertyValue(p);
  });
});

cssParity('declared numbers serialize canonically', (w) => {
  const e = w.document.createElement('div');
  const cases = [
    ['opacity', '.5'],
    ['opacity', '0.50'],
    ['opacity', '1.0'],
    ['opacity', '+1'],
    ['width', '.5px'],
    ['width', '10.0px'],
    ['line-height', '1.50'],
    ['margin', '.5em 0'],
    ['flex-grow', '2.0'],
    ['transform', 'scale(.5)'],
  ];
  return cases.map(([p, v]) => {
    e.removeAttribute('style');
    e.style.setProperty(p, v);
    return e.style.getPropertyValue(p);
  });
});

// Zeros in lists of values: 0px in margin, padding, border-width (shortest
// form) and border-spacing; as written elsewhere (react-aria sets
// view-timeline-inset: 0 100dvh).
parity('style: zeros in lists of values', (w) => {
  const cases = [
    ['margin', '0 auto'],
    ['margin', '0 0'],
    ['margin', '1px 1px'],
    ['padding', '0 1px 0 1px'],
    ['border-width', '1px 2px 1px'],
    ['border-spacing', '0 1px'],
    ['inset', '0 auto'],
    ['inset', '0 0'],
    ['view-timeline-inset', '0 100dvh'],
    ['scroll-padding', '0 1px'],
    ['border-radius', '0 0'],
    ['gap', '0 1px'],
    ['transform-origin', '0 0'],
    ['translate', '0 1px'],
    ['inset', '0'],
    ['width', '0'],
    ['margin', '0'],
  ];
  return cases.map(([name, value]) => {
    const s = w.document.createElement('div').style;
    s.setProperty(name, value);
    return `${name}: ${s.getPropertyValue(name)}`;
  });
});

// Shorthands and longhands in a declaration block, as jsdom: longhands are
// read through the shorthands its CSS layer expands (not overflow, outline,
// inset, gap, ...), and margin, padding, flex and background-position are
// composed from their longhands.
const shorthandReads = (w) => {
  const st = () => w.document.createElement('div').style;
  const out = [];
  for (const [sh, v, lh] of [
    ['overflow', 'hidden', 'overflow-x'],
    ['outline', '1px solid red', 'outline-style'],
    ['inset', '1px', 'top'],
    ['gap', '1px 2px', 'column-gap'],
    ['border-radius', '3px', 'border-top-left-radius'],
    ['place-items', 'center', 'align-items'],
    ['margin', '1px 2px', 'margin-left'],
    ['border', '1px solid red', 'border-top-color'],
    ['background', 'red', 'background-color'],
    ['flex', '2', 'flex-basis'],
    ['font', 'italic bold 12px/2 Arial', 'line-height'],
    ['font', '12px Arial', 'font-style'],
  ]) {
    const s = st();
    s.setProperty(sh, v);
    out.push(`${sh}: ${v} -> ${lh}=${s.getPropertyValue(lh)}`);
  }
  const m = st();
  m.marginTop = '1px';
  m.marginRight = '2px';
  m.marginBottom = '1px';
  out.push(m.margin);
  m.marginLeft = '2px';
  out.push(m.margin, m.cssText);
  const f = st();
  f.flexGrow = '2';
  f.flexShrink = '0';
  f.flexBasis = '10px';
  out.push(f.flex);
  const bg = st();
  bg.backgroundColor = 'red';
  out.push(bg.background);
  for (const v of [
    '12px Arial',
    'italic bold 12px/2 Arial',
    'oblique condensed 10px serif',
    'bold 14px / 20px Georgia, serif',
  ]) {
    const s = st();
    s.font = v;
    out.push(s.font);
  }
  return out;
};
parity('style: shorthand expansion and composition', shorthandReads);
parity('style: shorthand expansion and composition (jsdom 26)', shorthandReads, { jsdom: 26 });

parity('style declarations are indexed and iterable', (w) => {
  const style = w.document.createElement('div').style;
  style.cssText = 'color: red; margin-top: 1px';
  const out = [Object.keys(style), style[0], style[1], style[2], 0 in style, 2 in style, [...style]];
  style.removeProperty('color');
  style.setProperty('width', '1px');
  out.push(Object.keys(style), [...style]);
  style.cssText = '';
  out.push(Object.keys(style), style[0], typeof w.CSSStyleDeclaration.prototype[Symbol.iterator]);
  return out;
});

for (const jsdom of [30, 26]) {
  parity(
    `function arguments, lists and url() serialize as in jsdom ${jsdom}`,
    (w) => {
      const style = w.document.createElement('div').style;
      const cases = [
        ['width', 'clamp(10px,20%,3em)'],
        ['width', 'min(50%,  100px)'],
        ['top', 'max(1px , 10vh)'],
        ['background-image', 'linear-gradient(to right,#FFF,rgb(0,0,0))'],
        ['background-image', 'linear-gradient(red,blue),url(a.png)'],
        ['background', 'url(a.png) no-repeat'],
        ['background-image', 'url(\'a.png\') , url("b.png")'],
        ['border-image', 'linear-gradient(red,blue) 1'],
        ['border-image-source', 'linear-gradient(red,blue)'],
        ['transform', 'translate(min(1px,5%),2px)'],
        ['transform', 'translate(1px,2px)'],
        ['font-family', 'Arial ,"Helvetica Neue",  sans-serif'],
        ['font', 'bold 12px/1.5 Arial,sans-serif'],
        ['content', 'url(a.png)'],
        ['cursor', 'url(a.png),auto'],
        ['filter', 'url(#f)'],
        ['mask-image', 'url(a.png)'],
        ['list-style-image', 'url(a.png)'],
        ['box-shadow', '0 0 1px rgba(0,0,0,.5),0 1px red'],
        ['--x', 'url(a.png)'],
        ['transition', 'opacity 1s,transform 2s'],
      ];
      return cases.map(([name, value]) => {
        style.cssText = '';
        style.setProperty(name, value);
        return style.getPropertyValue(name);
      });
    },
    { jsdom },
  );
}

parity('custom properties keep their value as written; integers keep their digits', (w) => {
  const style = w.document.createElement('div').style;
  const out = [];
  for (const [name, value] of [
    ['--one', '1'.repeat(25)],
    ['--x', '1.50'],
    ['--y', ' .5  px '],
    ['--z', '#FFF'],
    ['--w', '0'],
    ['z-index', '+007'],
    ['opacity', '1.0'],
    ['flex-grow', '+2'],
  ]) {
    style.setProperty(name, value);
    out.push(style.getPropertyValue(name));
  }
  return out;
});

parity('null, undefined and custom property names in style declarations', (w) => {
  const style = w.document.createElement('div').style;
  const out = [];
  style.color = 'red';
  style.setProperty('color', undefined);
  out.push(style.color);
  style.color = undefined;
  out.push(style.color);
  style.setProperty('color', 'blue', null);
  out.push(style.color, style.getPropertyPriority('color'));
  style.setProperty('color', null);
  out.push(style.color);
  style.setProperty('--Foo', '1');
  out.push(style.getPropertyValue('--Foo'), style.getPropertyValue('--foo'), style.cssText, style[0]);
  style.cssText = '--Bar: 2';
  out.push(
    style.getPropertyValue('--Bar'),
    style.getPropertyValue('--bar'),
    w.CSSStyleDeclaration.prototype.setProperty.length,
  );
  return out;
});

parity('background-position and its longhands', (w) => {
  const style = w.document.createElement('div').style;
  const out = [];
  for (const value of [
    'left 10px top 20px',
    '10px 20px',
    'center',
    'top',
    'top left',
    'right 5% bottom',
    'top 10px left',
    'top 10px left 20px',
    'left, top, 10px',
    '0 0',
    '50% 0',
    '10px left',
  ]) {
    style.cssText = '';
    style.backgroundPosition = value;
    out.push([style.backgroundPosition, style.backgroundPositionX, style.backgroundPositionY, style.cssText]);
  }
  style.cssText = '';
  style.backgroundPositionX = 'right 10px';
  style.backgroundPositionY = 'bottom 20px';
  out.push(style.backgroundPosition, style.cssText);
  return out;
});

parity('the background shorthand sets its longhands per layer', (w) => {
  const style = w.document.createElement('div').style;
  const names = [
    'image',
    'position',
    'position-x',
    'position-y',
    'size',
    'repeat',
    'attachment',
    'origin',
    'clip',
    'color',
  ];
  return [
    'url(a.png) 10px 20px / 30px 40px no-repeat red',
    'red',
    'url(a.png)',
    'url(a.png) center / cover, blue',
    'none',
    'linear-gradient(red,blue) fixed',
    'url(a.png) repeat-x content-box padding-box',
    'url(a.png) 10px/20px',
  ].map((value) => {
    style.cssText = '';
    style.background = value;
    return names.map((n) => style.getPropertyValue(`background-${n}`));
  });
});

parity('computed styles: removing a value throws; CSS.supports edge cases', (w) => {
  const cs = w.getComputedStyle(w.document.body);
  const t = (f) => {
    try {
      return f();
    } catch (e) {
      return e.name;
    }
  };
  return [
    t(() => {
      cs.color = '';
      return cs.color;
    }),
    t(() => {
      cs.webkitTransition = '';
      return 1;
    }),
    t(() => {
      cs.width = null;
      return 1;
    }),
    t(() => {
      cs.width = '10px';
      return cs.width;
    }),
    w.CSS.supports(' color', 'red'),
    w.CSS.supports('color ', 'red'),
    w.CSS.supports('(color: red) AND (display: block)'),
    w.CSS.supports('(color: red) OR (display: x)'),
    w.CSS.supports('NOT (color: x)'),
    w.CSS.supports('COLOR', 'red'),
  ];
});

for (const jsdom of [30, 26]) {
  parity(
    `cssText: a normal declaration after an important one (jsdom ${jsdom})`,
    (w) => {
      const style = w.document.createElement('div').style;
      style.cssText = 'color: red !important; color: blue';
      const out = [style.color, style.getPropertyPriority('color')];
      style.cssText = 'padding: 10px !important; padding-left: 20px;';
      out.push(style.getPropertyValue('padding-left'));
      return out;
    },
    { jsdom },
  );
}

// A repeated !important declaration (#265): from jsdom 27 the first one
// wins in a style attribute and cssText, and from 27.1.0 in a rule's
// cssText; a style sheet's rule lets the last one win.
const REPEATED_IMPORTANT = [
  'color: red !important; color: blue !important',
  'color: red !important; color: blue',
  'color: red; color: blue !important',
  'color: red !important; color: green !important; color: blue !important',
  'color: red !important; color: blue !important; color: green',
  'color: green; color: red !important; color: blue !important',
  'color: red !important; color: green; color: blue !important',
  'color: red !important; margin-top: 3px !important; color: blue !important; margin-top: 4px !important',
  'display: none !important; display: block !important',
  '--x: a !important; --x: b !important',
  'color: red !important; COLOR: blue !important',
  'color: red !important; COLOR: blue',
  'COLOR: red !important; color: blue !important',
  'color: var(--c) !important; color: blue !important',
];
// jsdom 20 to 25 drop the property for these (cssstyle 2.3 to 4.1).
const REPEATED_IMPORTANT_FROM_26 = [
  'margin-top: 0 !important; margin-top: inherit !important',
  'padding-top: 1px !important; padding-top: inherit !important',
  'color: red !important; color: var(--c) !important',
];
function repeatedImportant(w, texts) {
  const d = w.document;
  d.body.innerHTML = '<p id="t"></p>';
  const el = d.getElementById('t');
  const read = (style) => {
    const out = [style.cssText, Array.from({ length: style.length }, (_, i) => style[i]).join()];
    for (const name of ['color', 'margin-top', 'padding-top', 'display', '--x'])
      out.push(style.getPropertyValue(name), style.getPropertyPriority(name));
    const computed = w.getComputedStyle(el);
    out.push(computed.color, computed.marginTop, computed.display);
    return out;
  };
  return texts.map((text) => {
    d.head.innerHTML = '<style>#t {}</style>';
    el.setAttribute('style', text);
    const attribute = read(el.style);
    el.removeAttribute('style');
    el.style.cssText = text;
    const cssText = read(el.style);
    el.removeAttribute('style');
    const rule = d.styleSheets[0].cssRules[0];
    rule.style.cssText = text;
    const ruleCssText = read(rule.style);
    d.head.innerHTML = `<style>#t { ${text} }</style>`;
    return [text, attribute, cssText, ruleCssText, read(d.styleSheets[0].cssRules[0].style)];
  });
}
for (const jsdom of [20, 22, 25, 26, 27, 28, 29, 30]) {
  parity(
    `a repeated !important declaration (jsdom ${jsdom})`,
    (w) =>
      repeatedImportant(w, jsdom < 26 ? REPEATED_IMPORTANT : [...REPEATED_IMPORTANT, ...REPEATED_IMPORTANT_FROM_26]),
    { jsdom },
  );
}

// Release boundaries jsdom's installs here do not cover (black box, jsdom
// 27.0.1, 27.1.0, 28.0.0 and 28.1.0): a rule's cssText keeps the first
// !important one from 27.1.0; before 28.1.0 a later one is looked up by
// its name as written.
test('a repeated !important declaration at jsdom 27.0.1, 27.1.0, 28.0.0 and 28.1.0', () => {
  for (const [jsdom, text, attribute, ruleCssText] of [
    ['27.0.1', 'color: red !important; color: blue !important', 'red', 'blue'],
    ['27.1.0', 'color: red !important; color: blue !important', 'red', 'red'],
    ['27.1.0', 'color: red !important; COLOR: blue !important', 'blue', 'blue'],
    ['28.0.0', 'color: red !important; COLOR: blue', 'blue', 'blue'],
    ['28.1.0', 'color: red !important; COLOR: blue !important', 'red', 'red'],
    ['28.1.0', 'color: red !important; COLOR: blue', 'red', 'red'],
    ['28.1.0', 'COLOR: red !important; color: blue', 'blue', 'blue'],
  ]) {
    const w = createWindow({ jsdom });
    const el = w.document.createElement('p');
    el.setAttribute('style', text);
    assert.equal(el.style.color, attribute, `${text} in a style attribute, jsdom ${jsdom}`);
    w.document.head.innerHTML = '<style>p {}</style>';
    const rule = w.document.styleSheets[0].cssRules[0];
    rule.style.cssText = text;
    assert.equal(rule.style.color, ruleCssText, `${text} in a rule's cssText, jsdom ${jsdom}`);
  }
});

// A box shorthand given again after an !important one (#265): a style
// sheet lets the last one win, but not a normal one over an !important
// one from 27.1.0 (margin: 1px !important; margin: 2px is 1px there).
// Read: the longhand's value, the shorthand's value and priority outside
// a style sheet's rules, the computed value and the computed value
// against a competing margin-top, which shows the winner's priority in
// the cascade. Not read: a longhand's priority under an !important
// shorthand (jsdom 27 and later give important, warpdom ''), a style
// sheet's shorthand value from 27.1.0, items and cssText (#104, #113).
const REPEATED_SHORTHANDS = ['margin', 'padding'].flatMap((name) => [
  `${name}: 1px !important; ${name}: 2px`,
  `${name}: 1px !important; ${name}: 2px !important`,
  `${name}: 1px; ${name}: 2px !important`,
  `${name}: 1px !important; ${name}: 2px; ${name}: 3px !important`,
]);
function repeatedShorthands(w, texts = REPEATED_SHORTHANDS) {
  const d = w.document;
  d.body.innerHTML = '<p id="t"></p>';
  const el = d.getElementById('t');
  const read = (style, name, inSheet) => {
    const top = `${name}-top`;
    const computed = () => w.getComputedStyle(el).getPropertyValue(top);
    const out = [style.getPropertyValue(top)];
    if (!inSheet) out.push(style.getPropertyValue(name), style.getPropertyPriority(name));
    out.push(computed());
    // A competing declaration: an !important rule for an inline style, a
    // normal inline one for a rule.
    const extra = d.createElement('style');
    const inline = el.getAttribute('style');
    if (inline === null) el.setAttribute('style', `${top}: 5px`);
    else {
      extra.textContent = `#t { ${top}: 5px !important }`;
      d.head.append(extra);
    }
    out.push(computed());
    extra.remove();
    if (inline === null) el.removeAttribute('style');
    return out;
  };
  return texts.map((text) => {
    const name = text.slice(0, text.indexOf(':'));
    d.head.innerHTML = '';
    el.setAttribute('style', text);
    const attribute = read(el.style, name, false);
    el.removeAttribute('style');
    el.style.cssText = text;
    const cssText = read(el.style, name, false);
    el.removeAttribute('style');
    d.head.innerHTML = '<style>#t {}</style>';
    const sheet = d.styleSheets[0];
    sheet.cssRules[0].style.cssText = text;
    const ruleCssText = read(sheet.cssRules[0].style, name, false);
    sheet.deleteRule(0);
    sheet.insertRule(`#t { ${text} }`, 0);
    const insertRule = read(sheet.cssRules[0].style, name, true);
    d.head.innerHTML = `<style>#t { ${text} }</style>`;
    return [text, attribute, cssText, ruleCssText, insertRule, read(d.styleSheets[0].cssRules[0].style, name, true)];
  });
}
for (const jsdom of [20, 22, 25, 26, 27, 28, 29, 30]) {
  parity(`a box shorthand repeated after an !important one (jsdom ${jsdom})`, (w) => repeatedShorthands(w), {
    jsdom,
  });
}

// Style writes that leave a box shorthand twice in the style attribute
// (padding: 8px !important; padding: 7px !important, the longhands set
// after the shorthand): the computed style follows the style object, the
// last one, not the first !important one (#266 review). Read: the
// computed sides and the longhand's value, but after the shorthand set
// over its longhands, where warpdom keeps the longhand's own (7px, jsdom
// 8px: its longhands model, #104); not the attribute or cssText, which
// jsdom 27 to 29 write as longhands (#104).
const BOX_WRITES = {
  'shorthand !important, then its longhands !important': (style, name) => {
    style.setProperty(name, '8px', 'important');
    for (const side of SIDES) style.setProperty(`${name}-${side}`, '7px', 'important');
  },
  'shorthand by its accessor, then !important, then its longhands !important': (style, name) => {
    style[name] = '8px';
    style.setProperty(name, '8px', 'important');
    for (const side of SIDES) style.setProperty(`${name}-${side}`, '7px', 'important');
  },
  'shorthand and a longhand !important, then its longhands !important': (style, name) => {
    style.setProperty(name, '8px', 'important');
    style.setProperty(`${name}-top`, '6px', 'important');
    for (const side of SIDES) style.setProperty(`${name}-${side}`, '7px', 'important');
  },
  'longhands !important, then the shorthand !important': (style, name) => {
    for (const side of SIDES) style.setProperty(`${name}-${side}`, '7px', 'important');
    style.setProperty(name, '8px', 'important');
  },
  'shorthand !important, then its longhands': (style, name) => {
    style.setProperty(name, '8px', 'important');
    for (const side of SIDES) style.setProperty(`${name}-${side}`, '7px');
  },
};
const SIDES = ['top', 'right', 'bottom', 'left'];
for (const jsdom of [20, 22, 25, 26, 27, 28, 29, 30]) {
  parity(
    `style writes that leave a box shorthand twice in the attribute (jsdom ${jsdom})`,
    (w) =>
      Object.entries(BOX_WRITES).flatMap(([label, write]) =>
        ['margin', 'padding'].map((name) => {
          w.document.body.innerHTML = '<p></p>';
          const el = w.document.body.firstChild;
          write(el.style, name);
          const computed = w.getComputedStyle(el);
          const sides = SIDES.map((side) => computed.getPropertyValue(`${name}-${side}`));
          if (label.startsWith('longhands')) return [label, name, ...sides];
          return [label, name, el.style.getPropertyValue(`${name}-top`), ...sides];
        }),
      ),
    { jsdom },
  );
}

// A repeated !important descriptor in an @page rule (#266 review): as in
// a style rule, the first one wins in its cssText from jsdom 27 and the
// last one in its style sheet; jsdom 26 and earlier let the last one win
// in both. jsdom 27 and later drop page-orientation and size, which
// warpdom keeps; not read: margin, whose margin-top jsdom leaves empty.
const REPEATED_DESCRIPTORS = [
  'margin-top: 1px !important; margin-top: 2px !important',
  'margin-top: 1px !important; margin-top: 2px',
  'margin-top: 1px; margin-top: 2px !important',
];
// A later one written in another case: jsdom 27.0 and earlier keep a
// descriptor's name as written in an @page rule (MARGIN-TOP is not
// margin-top there), which warpdom does not (#265).
const REPEATED_DESCRIPTORS_FROM_27 = [
  'margin-top: 1px !important; MARGIN-TOP: 2px !important',
  'margin-top: 1px !important; MARGIN-TOP: 2px',
  'MARGIN-TOP: 1px !important; margin-top: 2px !important',
];
const REPEATED_DESCRIPTORS_TO_26 = [
  'page-orientation: upright !important; page-orientation: rotate-left !important',
  'page-orientation: upright !important; page-orientation: rotate-left',
  'size: a4 !important; size: a5 !important',
  'size: a4 !important; size: a5',
];
for (const jsdom of [20, 22, 25, 26, 27, 28, 29, 30]) {
  parity(
    `a repeated !important descriptor in an @page rule (jsdom ${jsdom})`,
    (w) => {
      const d = w.document;
      const read = (style) => [
        style.cssText,
        ...['margin-top', 'page-orientation', 'size'].flatMap((name) => [
          style.getPropertyValue(name),
          style.getPropertyPriority(name),
        ]),
      ];
      const texts =
        jsdom > 26
          ? [...REPEATED_DESCRIPTORS, ...REPEATED_DESCRIPTORS_FROM_27]
          : [...REPEATED_DESCRIPTORS, ...REPEATED_DESCRIPTORS_TO_26];
      return texts.map((text) => {
        d.head.innerHTML = `<style>@page { ${text} }</style>`;
        const style = d.styleSheets[0].cssRules[0].style;
        const sheet = read(style);
        style.cssText = text;
        return [text, sheet, read(style)];
      });
    },
    { jsdom },
  );
}

// Release boundaries for a repeated !important descriptor in an @page
// rule's cssText that jsdom's installs here do not cover (black box, jsdom
// 27.0.1, 27.1.0, 28.0.0 and 28.1.0): the last one wins before 27.1.0,
// then the first !important one, and before 28.1.0 a later one is looked
// up by its name as written (#266 review). Its style sheet lets the last
// one win in all four.
test('a repeated !important descriptor in an @page rule at jsdom 27.0.1, 27.1.0, 28.0.0 and 28.1.0', () => {
  for (const [jsdom, text, ruleCssText] of [
    ['27.0.1', 'margin-top: 1px !important; margin-top: 2px !important', '2px !important'],
    ['27.0.1', 'margin-top: 1px !important; margin-top: 2px', '2px'],
    ['27.1.0', 'margin-top: 1px !important; margin-top: 2px !important', '1px !important'],
    ['27.1.0', 'margin-top: 1px !important; MARGIN-TOP: 2px !important', '2px !important'],
    ['27.1.0', 'margin-top: 1px !important; MARGIN-TOP: 2px', '2px'],
    ['28.0.0', 'margin-top: 1px !important; MARGIN-TOP: 2px !important', '2px !important'],
    ['28.0.0', 'margin-top: 1px !important; MARGIN-TOP: 2px', '2px'],
    ['28.1.0', 'margin-top: 1px !important; MARGIN-TOP: 2px !important', '1px !important'],
    ['28.1.0', 'margin-top: 1px !important; MARGIN-TOP: 2px', '1px !important'],
    ['28.1.0', 'MARGIN-TOP: 1px !important; margin-top: 2px !important', '2px !important'],
  ]) {
    const d = createWindow({ jsdom }).document;
    const read = (style) =>
      [style.getPropertyValue('margin-top'), style.getPropertyPriority('margin-top') && '!important']
        .filter(Boolean)
        .join(' ');
    d.head.innerHTML = `<style>@page { ${text} }</style>`;
    const style = d.styleSheets[0].cssRules[0].style;
    const last = text.slice(text.lastIndexOf(':') + 2);
    assert.equal(read(style), last, `${text} in a style sheet, jsdom ${jsdom}`);
    style.cssText = text;
    assert.equal(read(style), ruleCssText, `${text} in an @page rule's cssText, jsdom ${jsdom}`);
  }
});

// The 27.0/27.1 boundary for a style sheet's rules and a rule's cssText
// (black box, jsdom 27.0.1 and 27.1.0): the computed margin-top, the
// rule's margin priority (cssText only) and margin-top against an inline
// margin-top: 5px, which wins before 28.1.0 (jsdom's cascade then ignores
// a style sheet's !important).
test('a box shorthand repeated after an !important one at jsdom 27.0.1 and 27.1.0', () => {
  for (const [jsdom, text, sheet, ruleCssText] of [
    ['27.0.1', 'margin: 1px !important; margin: 2px', '2px', ['', '2px', '5px']],
    ['27.1.0', 'margin: 1px !important; margin: 2px', '1px', ['important', '1px', '5px']],
    ['27.0.1', 'margin: 1px !important; margin: 2px !important', '2px', ['important', '2px', '5px']],
    ['27.1.0', 'margin: 1px !important; margin: 2px !important', '2px', ['important', '1px', '5px']],
    ['27.0.1', 'padding: 1px !important; padding: 2px', '2px', ['', '2px', '5px']],
    ['27.1.0', 'padding: 1px !important; padding: 2px', '1px', ['important', '1px', '5px']],
  ]) {
    const w = createWindow({ jsdom });
    const d = w.document;
    const name = text.slice(0, text.indexOf(':'));
    d.body.innerHTML = '<p id="t"></p>';
    const el = d.getElementById('t');
    const top = () => w.getComputedStyle(el).getPropertyValue(`${name}-top`);
    d.head.innerHTML = `<style>#t { ${text} }</style>`;
    assert.equal(top(), sheet, `${text} in a style sheet, jsdom ${jsdom}`);
    d.head.innerHTML = '<style>#t {}</style>';
    const rule = d.styleSheets[0].cssRules[0];
    rule.style.cssText = text;
    el.setAttribute('style', `${name}-top: 5px`);
    const contested = top();
    el.removeAttribute('style');
    assert.deepEqual(
      [rule.style.getPropertyPriority(name), top(), contested],
      ruleCssText,
      `${text} in a rule's cssText, jsdom ${jsdom}`,
    );
  }
});

parity('CSS-wide keywords serialize lowercased', (w) => {
  const style = w.document.createElement('div').style;
  return [
    ['color', 'INHERIT'],
    ['margin', 'Initial'],
    ['display', 'UNSET'],
    ['flex', 'INITIAL'],
    ['--x', 'INHERIT'],
  ].map(([name, value]) => {
    style.cssText = '';
    style.setProperty(name, value);
    return style.getPropertyValue(name);
  });
});

parity('background-repeat serializes in its shortest form', (w) => {
  const style = w.document.createElement('div').style;
  return [
    'repeat repeat',
    'repeat no-repeat',
    'no-repeat repeat',
    'space round',
    'no-repeat no-repeat',
    'repeat-x',
    'round round, repeat no-repeat',
  ].map((value) => {
    style.cssText = '';
    style.backgroundRepeat = value;
    return style.backgroundRepeat;
  });
});

// jsdom 26 and earlier (cssstyle 4) parse a few dozen properties and keep
// the others' values as written: min-height: 0 stays 0 (svelte's slide
// transition writes it), 0.0 and +.5 are not shortened.
const unparsed = (w) => {
  const out = [];
  for (const name of [
    'min-height',
    'max-width',
    'gap',
    'letter-spacing',
    'border-radius',
    'inset',
    'translate',
    'outline-width',
    'vertical-align',
    'display',
    'transform',
  ]) {
    for (const value of ['0', '0.0', '+.5', '1px  2px', 'translateX(45PX)']) {
      const e = w.document.createElement('div');
      e.style.setProperty(name, value);
      out.push(e.style.getPropertyValue(name));
    }
  }
  const e = w.document.createElement('p');
  e.style.cssText = 'overflow: hidden;opacity: 0;border-top-width: 0.5px;min-height: 0';
  out.push(e.getAttribute('style'), e.style.minHeight);
  return out;
};
parity('style: properties jsdom does not parse keep their values (jsdom 25)', unparsed, { jsdom: 25 });
parity('style: properties jsdom does not parse keep their values (jsdom 26)', unparsed, { jsdom: 26 });

// url() in background and background-image: without quotes before
// cssstyle 4.3.1 (jsdom 25 as svelte installs it), quoted after.
const urls = (w) => {
  const d = w.document;
  const out = [];
  for (const value of [
    'url(a.png)',
    'url("a.png")',
    "url('https://example.com/foo.jpg')",
    'url(data:image/png;base64,AAA=)',
    'url("")',
  ]) {
    for (const name of ['background-image', 'background', 'list-style-image']) {
      const e = d.createElement('div');
      e.style.setProperty(name, value);
      out.push(e.style.getPropertyValue(name));
    }
  }
  const div = d.body.appendChild(d.createElement('div'));
  div.setAttribute('style', "background-image: url('x.png'); color: red;");
  out.push(div.style.backgroundImage, w.getComputedStyle(div).backgroundImage);
  div.style.setProperty('--v', 'rgba(0, 0, 0, 1)');
  out.push(div.getAttribute('style'), div.outerHTML);
  return out;
};
parity('style: url() serialization (jsdom 25)', urls, { jsdom: 25 });
parity('style: url() serialization (jsdom 26)', urls, { jsdom: 26 });

test('style: url() quotes follow the cssstyle jsdom 26 and earlier load', () => {
  const image = (options) => {
    const e = createWindow(options).document.createElement('div');
    e.style.backgroundImage = 'url("a.png")';
    return e.style.backgroundImage;
  };
  assert.equal(image({ jsdom: '25.0.1', cssstyle: '4.3.0' }), 'url(a.png)');
  assert.equal(image({ jsdom: '25.0.1', cssstyle: '4.3.1' }), 'url("a.png")');
  assert.equal(image({ jsdom: 25 }), 'url("a.png")');
  assert.equal(image({ jsdom: 30, cssstyle: '4.1.0' }), 'url("a.png")');
});

// The font shorthand of cssstyle before 4.4 (jsdom 20 to 25): each word
// goes to every font longhand that accepts it, and font reads as those
// longhands in a fixed order (20px Arial is "Arial 20px 20px"); setting
// font drops the longhands set before and moves it to the end.
// Excalidraw's text editor snapshot (jsdom 22) records it.
const legacyFonts = (w) => {
  const d = w.document;
  const out = [];
  const read = (s) => [
    s.cssText,
    s.font,
    s.fontFamily,
    s.fontSize,
    s.fontStyle,
    s.fontVariant,
    s.fontWeight,
    s.lineHeight,
  ];
  for (const value of [
    '20px Excalifont, Xiaolai, sans-serif, Segoe UI Emoji',
    'bold 12px Arial',
    'italic bold 12px/30px Georgia, serif',
    '12px / 1.5 "A B"',
    'normal normal 400 16px/normal system-ui',
    'small-caps 1.2em serif',
    'LARGE Arial',
    'xxx-large a',
    '12px red',
    '1 x',
    '0 x',
    '450 x',
    '1.5 x',
    'calc(1px + 2px) x',
    '12px var(--a)',
    'inherit',
    'initial',
    'caption',
    '12PX ARIAL',
  ]) {
    const s = d.createElement('div').style;
    s.font = value;
    out.push(read(s));
  }
  // Excalidraw's text editor: font, then line height, set again on each update.
  const s = d.createElement('div').style;
  Object.assign(s, { margin: 0, zIndex: 'var(--z)' });
  for (let i = 0; i < 2; i++)
    Object.assign(s, {
      font: '20px Excalifont, Xiaolai, sans-serif, Segoe UI Emoji',
      lineHeight: 1.25,
      width: '10px',
      opacity: 1,
    });
  s.fontFamily = 'Excalifont, Xiaolai, sans-serif, Segoe UI Emoji';
  out.push(read(s));
  for (const steps of [
    [
      ['fontWeight', 'bold'],
      ['font', '20px Arial'],
    ],
    [
      ['font', '20px Arial'],
      ['font', '1'],
    ],
    [
      ['font', '20px Arial'],
      ['fontWeight', 'bold'],
      ['font', ''],
    ],
    [
      ['font', '20px Arial'],
      ['font', 'inherit'],
    ],
    [
      ['font', 'bold 20px Arial'],
      ['fontFamily', 'Foo'],
    ],
  ]) {
    const t = d.createElement('div').style;
    for (const [k, v] of steps) t[k] = v;
    out.push(read(t));
  }
  for (const text of [
    'font-weight: bold; font: 20px Arial; color: red',
    'font: 20px Arial; color: red; font: 12px b',
    'font: 20px Arial !important',
    'font-weight: bold; font: inherit',
  ]) {
    const e = d.createElement('div');
    e.setAttribute('style', text);
    out.push(read(e.style));
  }
  return out;
};
parity('style: the font shorthand (jsdom 22)', legacyFonts, { jsdom: 22 });
parity('style: the font shorthand (jsdom 25)', legacyFonts, { jsdom: 25 });
parity('style: the font shorthand (jsdom 20)', legacyFonts, { jsdom: 20 });

// cssstyle 4.2.0 to 4.3.1 (black box): numbers with exponents, more units,
// and var() is not a font family.
test('style: the font shorthand of cssstyle 4.2 and 4.3', () => {
  const font = (options, value) => {
    const s = createWindow(options).document.createElement('div').style;
    s.font = value;
    return [s.cssText, s.fontFamily, s.lineHeight];
  };
  assert.deepEqual(font({ jsdom: '25.0.1', cssstyle: '4.1.0' }, '1.5e1 Arial'), ['font: Arial;', 'Arial', '']);
  assert.deepEqual(font({ jsdom: '25.0.1', cssstyle: '4.3.0' }, '1.5e1 Arial'), [
    'font: Arial 1.5e1;',
    'Arial',
    '1.5e1',
  ]);
  assert.deepEqual(font({ jsdom: '25.0.1', cssstyle: '4.1.0' }, '12px var(--a)'), [
    'font: var(--a) 12px 12px;',
    'var(--a)',
    '12px',
  ]);
  assert.deepEqual(font({ jsdom: '26.1.0', cssstyle: '4.3.1' }, '12px var(--a)'), ['', '', '']);
  assert.deepEqual(font({ jsdom: '25.0.1', cssstyle: '4.3.0' }, '20px 1turn'), ['', '', '']);
});

// jsdom 20 to 26 (cssstyle 2 to 4): setting flex, background, border or a
// border side removes it and its longhands and adds it at the end, so a
// re-set (React updating a changed style) moves it; other properties stay
// in place. ant-design's Layout.Sider and Progress snapshots show it.
const resets = (w) => {
  const d = w.document;
  const run = (f) => {
    const s = d.createElement('div').style;
    f(s);
    return [s.cssText, s.length, s[0]];
  };
  const props = {
    flex: ['0 0 200px', '0 0 80px'],
    background: ['red', 'blue'],
    border: ['1px solid red', '2px solid red'],
    borderTop: ['1px solid red', '1px solid red'],
    borderLeft: ['1px solid red', '2px dashed red'],
    margin: ['1px', '2px'],
    padding: ['1px', '1px'],
    color: ['red', 'blue'],
    borderColor: ['red', 'blue'],
    outline: ['1px solid red', '2px solid red'],
  };
  const out = Object.entries(props).map(([p, [a, b]]) =>
    run((s) => {
      s[p] = a;
      s.maxWidth = '1px';
      s.setProperty('--x', '1');
      s[p] = b;
    }),
  );
  out.push(
    run((s) => {
      s.flex = '1 1 0px';
      s.width = '1px';
      s.setProperty('flex', '1 1 0px', 'important');
    }),
  );
  out.push(
    run((s) => {
      s.flexGrow = '2';
      s.flexBasis = '1px';
      s.width = '1px';
      s.flex = '1 1 0px';
    }),
  );
  out.push(
    run((s) => {
      s.backgroundColor = 'red';
      s.backgroundImage = 'none';
      s.backgroundSize = 'auto';
      s.width = '1px';
      s.background = 'blue';
    }),
  );
  out.push(
    run((s) => {
      s.borderTop = '1px solid red';
      s.borderLeftColor = 'red';
      s.borderWidth = '1px';
      s.width = '1px';
      s.border = '2px solid blue';
    }),
  );
  out.push(
    run((s) => {
      s.borderTopWidth = '1px';
      s.borderLeftWidth = '1px';
      s.width = '1px';
      s.borderTop = '2px solid blue';
    }),
  );
  out.push(
    run((s) => {
      s.cssText = 'flex: 1 1 0px; width: 1px; flex: 2 2 0px';
    }),
  );
  out.push(
    run((s) => {
      s.flex = '1 1 0px';
      s.width = '1px';
      s.flex = 'foo';
    }),
  );
  return out;
};
for (const jsdom of [26, 25, 22, 20])
  parity(`style: re-setting flex, background and border moves them to the end (jsdom ${jsdom})`, resets, { jsdom });

// A var() value is set in place, except flex's from cssstyle 4.4 (jsdom 26).
parity(
  'style: a var() value of background and border is set in place (jsdom 26)',
  (w) => {
    const run = (p, a, b) => {
      const s = w.document.createElement('div').style;
      s.setProperty(p, a);
      s.width = '1px';
      s.setProperty(p, b);
      return s.cssText;
    };
    return [
      run('background', 'red', 'var(--a)'),
      run('border', '1px solid red', 'var(--a)'),
      run('border-top', '1px solid red', 'var(--a)'),
      run('flex', '1 1 0px', 'var(--a)'),
      run('background', 'var(--a)', 'red'),
      run('flex', 'var(--a)', '1 1 0px'),
    ];
  },
  { jsdom: 26 },
);

test('style: a re-set flex is a style attribute change (jsdom 26)', () => {
  const w = createWindow({ jsdom: 26 });
  const el = w.document.createElement('div');
  el.style.flex = '1 1 0px';
  el.style.width = '1px';
  const observer = new w.MutationObserver(() => {});
  observer.observe(el, { attributes: true });
  el.style.flex = '1 1 0px';
  assert.equal(el.getAttribute('style'), 'width: 1px; flex: 1 1 0px;');
  assert.ok(observer.takeRecords().length > 0);
});

// jsdom 26 (cssstyle 4.3.1 and later) simplifies calc() of two terms in
// lengths: same units added, products computed, terms sorted (numbers,
// percentages, units alphabetically), whitespace normalized; ant-design's
// Table sets width: calc(700px + 50%) and snapshots calc(50% + 700px).
// Earlier cssstyle (jsdom 25) keeps calc() as written.
const calcs = (w) => {
  const values = [
    'calc(700px + 50%)',
    'calc(50% + 700px)',
    'calc(100% - 10px)',
    'calc(10px - 100%)',
    'calc(-10px + 100%)',
    'calc(100% + -10px)',
    'calc(1px + 2px)',
    'calc(0.1px + 0.2px)',
    'calc(2em - 1em)',
    'calc(1PX + 1px)',
    'calc(10px - 10px)',
    'calc(2 * 10px)',
    'calc(10px*2)',
    'calc(100% / 3)',
    'calc(1.5 * 100%)',
    'calc(10px / 2 + 50%)',
    'calc( 100%  -  10px )',
    'calc(10px + 2em)',
    'calc(5vw + 10px)',
    'calc(1px - 2em)',
    'calc(100vh - 64px)',
    'calc(5vw - 10px)',
    'calc(1em - 50%)',
    'calc(10px - 5)',
    'calc(-50% - -10px)',
    'calc(-0px + 50%)',
    'calc(100% - 0px)',
    'calc(+10px + 50%)',
    'calc(100% - +10px)',
    'calc(.5px + 50%)',
    'calc(1.0000001px + 1em)',
    'calc(100% - 1e1px)',
    'calc(1px)',
    'calc(1)',
    'calc(1px+1px)',
    'calc(var(--a) + 10px)',
    'calc(1234567px + 1px)',
    // A lone integer with a leading zero in a digit run (not after the
    // point) or a + in its exponent is kept as written; a lone + is
    // dropped (#264 item 72).
    'calc(1e01px)',
    'calc(1e+1px)',
    'calc(1e+01px)',
    'calc(10e00px)',
    'calc(1e-00px)',
    'calc(1.5e01px)',
    'calc(-1e01px)',
    'calc(0010px)',
    'calc(01px)',
    'calc(00px)',
    'calc(-01px)',
    'calc(+01px)',
    'calc(1e01%)',
    'calc(1e01)',
    'calc(1e-01px)',
    'calc(1e1px)',
    'calc(1e0px)',
    'calc(00.5px)',
    'calc(010.5px)',
    'calc(1.25e+1px)',
    'calc(0.05e2px)',
    'calc(1.0e1px)',
    'calc(+1px)',
    'calc(01px + 1px)',
    'calc(2 * 1e01px)',
  ];
  const props = ['width', 'margin-left', 'padding', 'top', 'font-size', 'flex-basis', 'min-width', 'gap'];
  const s = w.document.createElement('div').style;
  return values.map((v) =>
    props.map((p) => {
      s.setProperty(p, v);
      const r = s.getPropertyValue(p);
      s.removeProperty(p);
      return r;
    }),
  );
};
parity('style: calc() simplified in lengths (jsdom 26)', calcs, { jsdom: 26 });
parity('style: calc() as written (jsdom 25)', calcs, { jsdom: 25 });

// jsdom 26 (cssstyle 4.3.1 and later) writes whitespace runs in background
// and background-image as one space (ant-design's Progress demo writes a
// gradient over several lines).
parity(
  'style: whitespace in background values (jsdom 26)',
  (w) => {
    const s = w.document.createElement('div').style;
    const gradient = 'linear-gradient(\n  to right,\n  hsla(180, 85%, 65%, 1),\n  hsla(210, 90%, 55%, 0.95)\n)';
    const out = [];
    for (const [p, v] of [
      ['background-image', gradient],
      ['background', `${gradient} no-repeat`],
      ['background-image', 'linear-gradient(  to right,   red,\tblue )'],
      ['transition', 'opacity 1s,\n  color 2s'],
      ['box-shadow', '0 0 1px red,\n  0 0 2px blue'],
      ['border-image', gradient],
    ]) {
      s.setProperty(p, v);
      out.push(s.getPropertyValue(p));
      s.removeProperty(p);
    }
    return out;
  },
  { jsdom: 26 },
);

// cssstyle before 4.3.1 (jsdom 20 to 25) keeps lengths, percentages and
// line-height as written; opacity, flex-grow and flex-shrink it writes
// canonically. From jsdom 26 all of them are canonical.
const numbersAsWritten = (w) => {
  const values = [
    ['font-size', '.83em'],
    ['width', '10.0px'],
    ['width', '+10px'],
    ['width', '10.50%'],
    ['margin-left', '-.5em'],
    ['margin', '.5em 1.50em'],
    ['padding', '.5em 0 1.0em'],
    ['line-height', '1.50'],
    ['line-height', '.5em'],
    ['top', '0.0px'],
    ['opacity', '.50'],
    ['flex-grow', '.50'],
    ['flex-shrink', '1.0'],
    ['border-top-width', '.5em'],
    ['flex-basis', '.5em'],
    ['font-weight', '400.0'],
  ];
  return values.map(([p, v]) => {
    const e = w.document.createElement('div');
    e.style.setProperty(p, v);
    return e.style.getPropertyValue(p);
  });
};
for (const jsdom of [20, 22, 25, 26])
  parity(`style: numbers as written before cssstyle 4.3.1 (jsdom ${jsdom})`, numbersAsWritten, { jsdom });

// A declaration name with whitespace or a comment inside it (black box,
// 20.0.3 to 30.1.3, #259): jsdom 20 to 26 remove both (--f o o is --foo,
// col or is color); from 27 the declaration is invalid in a style
// attribute, cssText and a rule's cssText, and in style sheets from 29;
// jsdom 27 and 28's sheets remove the comments and keep the whitespace.
// An escaped space (--a\ b) is part of the name from 27. (jsdom 30 also
// reads CR LF and form feeds in a style attribute and cssText as line
// feeds, in names and values, which warpdom does not.)
const SPACED_NAMES = [
  '--f o o: 1',
  '--a/**/b: 1',
  'col or: red',
  'col/**/or: red',
  '--a\\ b: 1',
  '--x : 1',
  '--a\nb: 1',
  // A whitespace character after a hexadecimal escape ends it (--\61 b
  // is valid from 27, its name kept as written); two backslashes escape
  // each other, so the space after them separates the name (--a\\ b).
  '--\\61 b: 1',
  '--\\61\tb: 1',
  '--\\61\nb: 1',
  '--\\000061 b: 1',
  '--\\61  b: 1',
  '--a\\\\ b: 1',
  '--a\\\\\\ b: 1',
  // A backslash before a tab escapes it, before a line break nothing.
  '--a\\\tb: 1',
  '--a\\\nb: 1',
  '--f\\6f o: 1',
];
// Comments in declarations (black box, 20.0.3 to 30.1.3, #259): a colon
// or a semicolon in one separates nothing. jsdom 20 to 26 remove them from
// a style attribute and cssText, jsdom 27 and 28's style sheets too (and
// drop a declaration whose comment is not closed); jsdom 29 and later's
// style sheets read each as a space, and jsdom 27 and later's style
// attribute and cssText too, except in a custom property's value, which
// keeps them. One before or after a name is ignored, one inside it makes
// the declaration invalid from 27 (outside 27 and 28's sheets).
const COMMENTED = [
  '--a/*:*/b: 1',
  'col/*:*/or: red',
  '--a/*;*/b: 1',
  'col/*;*/or: red',
  '--a/*;x:*/b: 1',
  'color: red/*;*/; --q: 1',
  '--x: a/*;*/b',
  '--x: a/*:*/b',
  '--x: [a/*;*/b]',
  '--x:/*x*/a',
  '--x: a/*x*/',
  '--x: a/*x*/b !important',
  '--x: "a/*b*/c"',
  'content: "/*"; color: red',
  'color: /*x*/ red',
  'color: red /*!important*/',
  'color: r/*x*/ed',
  '/*x*/color: red',
  'color/*x*/: red',
  '--y/*x*/: 1',
  '--x /*c*/ : 1',
  'color: red; /* a; b: c */ width: 2px',
  // A value with var() keeps them after its leading ones from 27 (29 in
  // style sheets), var( in a comment counting.
  'color: var(--c) /*x*/',
  'color: /*a*/ /*b*/ var(--c)/*;*/',
  'color: red /*var(*/',
  '--x: /*x*/var(--a)',
  // A quote in a comment opens no string (for var() and for a bad string
  // in a url() value), and an escaped / starts no comment from 27.
  'background-image: var(--image, url("a.png")) /* user\'s\n image */',
  'background-image: var(--i, url("a.png")) /* a"\n */',
  'color: /* " */ var(--c) /*keep*/',
  "color: /* ' */ red",
  '--x: \\/*literal*/; color: red',
  'color: red \\/*x*/',
];
for (const jsdom of [20, 22, 26, 27, 28, 29, 30])
  parity(
    `style: a declaration name with spaces or a comment (jsdom ${jsdom}, #259)`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>div {}</style>';
      const sheet = d.styleSheets[0];
      const el = d.body.appendChild(d.createElement('div'));
      return [...SPACED_NAMES, ...COMMENTED].map((name) => {
        const text = `${name}; width: 1px`;
        el.setAttribute('style', text);
        const attribute = [el.style.cssText, el.style.length, w.getComputedStyle(el).getPropertyValue('--foo')];
        el.style.cssText = text;
        const cssText = el.style.cssText;
        sheet.cssRules[0].style.cssText = text;
        const rule = sheet.cssRules[0].style.cssText;
        sheet.insertRule(`p { ${text} }`, 1);
        const inserted = sheet.cssRules[1].cssText;
        sheet.deleteRule(1);
        return [attribute, cssText, rule, inserted];
      });
    },
    { jsdom },
  );

// A bad string (a line break in a quoted url()) drops a declaration from a
// style attribute and from cssText (jsdom 27 and later, #144), but not a
// custom property's: jsdom keeps its value as written, whether a comment
// or an unquoted url() with /* or a quote in it comes first (#262 review).
// Style sheets are not looked at here: jsdom 20 to 28 throw on these, and
// 29 and 30's insertRule reads them otherwise.
for (const jsdom of [26, 27, 28, 29, 30])
  parity(
    `style: a bad string in a url() of a custom property and of a property (jsdom ${jsdom})`,
    (w) => {
      const el = w.document.body.appendChild(w.document.createElement('div'));
      return [
        '--x: url("c\nx.png")',
        '--x: url(a/*b.png) url("c\nx.png")',
        '--x: /*a*/ url("c\nx.png")',
        '--x: url(a/*b.png) url("c.png")',
        'background-image: url("c\nx.png")',
        'background-image: url(a/*b.png), url("c\nx.png")',
        'background-image: url(a"b.png), url("c\nx.png")',
      ].map((declaration) => {
        const text = `${declaration}; width: 1px`;
        el.setAttribute('style', text);
        const attribute = el.style.cssText;
        el.style.cssText = text;
        const cssText = el.style.cssText;
        el.style.cssText = '';
        const colon = declaration.indexOf(':');
        el.style.setProperty(declaration.slice(0, colon), declaration.slice(colon + 1).trim());
        return [attribute, cssText, el.style.cssText];
      });
    },
    { jsdom },
  );

// A comment between two values of a shorthand, as cssText reads it (the
// longhands jsdom 30 lists in its length are another difference).
for (const jsdom of [20, 26, 27, 28, 29, 30])
  parity(
    `style: a comment between a shorthand's values (jsdom ${jsdom}, #259)`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>div {}</style>';
      const sheet = d.styleSheets[0];
      const el = d.body.appendChild(d.createElement('div'));
      return ['margin: 1px /*;*/ 2px', 'margin: 1px/*x*/2px'].map((text) => {
        el.setAttribute('style', text);
        const attribute = el.style.cssText;
        sheet.insertRule(`p { ${text} }`, 1);
        const inserted = sheet.cssRules[1].cssText;
        sheet.deleteRule(1);
        return [attribute, inserted];
      });
    },
    { jsdom },
  );

// A comment left open: to the end of the text, except that jsdom 27 and
// 28's style sheets drop its declaration (jsdom 20 to 26's throw).
for (const jsdom of [27, 28, 29, 30])
  parity(
    `style: a comment left open (jsdom ${jsdom}, #259)`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>div {}</style>';
      const sheet = d.styleSheets[0];
      const el = d.body.appendChild(d.createElement('div'));
      return ['color: red; --x: a/*u; width: 1px', 'color: red; margin: 1px /*u; width: 1px'].map((text) => {
        el.setAttribute('style', text);
        const attribute = el.style.cssText;
        sheet.insertRule(`p { ${text} }`, 1);
        const inserted = sheet.cssRules[1].cssText;
        sheet.deleteRule(1);
        return [attribute, inserted];
      });
    },
    { jsdom },
  );

// A comment in a value written through setProperty or an accessor (black
// box, 27.4.0 to 30.1.3, #264 item 34): read as the style attribute reads
// it (red /* c */ is red, 1px/**/2px is 1px 2px), on an element's style
// and on a rule's.
const COMMENTED_VALUES = [
  ['color', 'red /* c */'],
  ['color', '/* c */red'],
  ['color', '/**/'],
  ['color', 'red /* c */ !important'],
  ['width', '10px/**/'],
  ['line-height', '1/**/'],
  ['margin', '1px /* c */ 2px'],
  ['margin', '1px/**/2px'],
  ['margin-top', '/* a */ 3px /* b */'],
  ['background', 'url(a.png) /* c */ red'],
  ['display', 'blo/**/ck'],
  ['--x', 'a /* c */ b'],
  ['color', 'red /* c'],
  // A declaration separator ends the value: nothing declared (#273 review).
  ['color', 'red/**/; color: blue'],
  ['color', 'red /**/; width: 1px'],
  ['color', 'red /* ; */'],
  // An unquoted url() is one token: its quote or /* opens no string or
  // comment (#273 review).
  ['color', 'url(a"b.png)/**/; color: blue'],
  ['color', 'url(a/*b.png); color: blue'],
  ['background-image', 'url(a/*b.png) /**/'],
  ['background-image', 'url(a;b.png) /**/'],
  // A line break ends a string in a quoted url(): a bad string, and the
  // separator after it counts (#273 review).
  ['color', 'url("bad\n)/**/; color: blue'],
  ['color', '"bad\n/**/; color: blue'],
  // An !important inside the value, masked by var() (jsdom 27): nothing
  // declared; the priority comes from setProperty's argument (#273 review).
  ['font-family', '/**/"var(--face)" !important'],
  // What the attribute declares, kept as it serializes it: the initial
  // values for a background whose image is left out, an empty layer.
  ['background', 'NONE /**/'],
  ['background', 'LINEAR-GRADIENT(red, blue) /**/'],
  ['background', 'url(a.png) /**/, none'],
];
for (const jsdom of [27, 28, 29, 30])
  parity(
    `style: a comment in a value set through setProperty or an accessor (jsdom ${jsdom}, #264)`,
    (w) => {
      const d = w.document;
      d.head.innerHTML = '<style>p {}</style>';
      const rule = d.styleSheets[0].cssRules[0];
      return COMMENTED_VALUES.map(([name, value]) => {
        const set = d.createElement('div').style;
        set.setProperty(name, value);
        const important = d.createElement('div').style;
        important.setProperty(name, value, 'important');
        const accessor = d.createElement('div');
        accessor.style.color = 'blue';
        if (!name.startsWith('--')) accessor.style[name.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = value;
        rule.style.cssText = '';
        rule.style.setProperty(name, value);
        return [name, value, set.cssText, important.cssText, accessor.getAttribute('style'), rule.cssText].join(' | ');
      });
    },
    { jsdom },
  );

// A comment between the tokens of a value jsdom keeps as written stays in
// it (border-radius: 1px/**/2px), on every path from jsdom 27 and in
// style sheets from 29 (27 and 28's sheets drop it); a property jsdom
// serializes reads it as a space (margin: 1px/**/2px is 1px 2px), and
// border-spacing and background-size collapse spaces (black box, 27.4.0
// to 30.1.3, #264 item 61).
const INNER_COMMENTS = [
  ['border-radius', '1px/**/2px'],
  ['border-radius', '1px /**/ 2px'],
  ['border-radius', '1px/* a */2px/* b */3px'],
  ['container-name', 'a/**/b'],
  ['container-name', 'a /* x */ b'],
  ['counter-reset', 'a/**/b 1'],
  ['will-change', 'a/**/,b'],
  ['content', '"a"/**/"b"'],
  ['content', '"a/**/b"'],
  ['box-shadow', '1px/**/2px red'],
  ['margin', '1px/**/2px'],
  ['margin', '1px /**/ 2px'],
  ['border-spacing', '1px /**/ 2px'],
  ['border-spacing', '1px  2px'],
  ['background-size', '1px /**/ 2px'],
  ['background-size', '1px  2px'],
  ['background-size', '1px  2px,  3px'],
];
// With comments around or inside a priority, which ends the value: the
// comments before the ! stay (jsdom 28 and later; 27 drops the priority
// there, #264 item 84; #292 review).
const COMMENTED_PRIORITIES = [
  'border-radius: 1px/**/2px !important/**/',
  'border-radius: 1px/**/2px !/**/important',
  'border-radius: 1px/**/2px/**/!important',
  'border-radius: 1px/**/2px /**/ !important',
  'border-radius: 1px/**/2px /* a */ /* b */!important',
  'border-radius: 1px/**/2px ! important /**/ ',
  'container-name: a/**/b !important /* x */',
  'margin: 1px/**/2px !important/**/',
  // (an unquoted url() is one token: its /* opens no comment)
  'content: "a"/**/url(a/*b.png) !important',
  'content: "a"/**/URL( a/*b.png )/**/!important',
];
for (const jsdom of [28, 29, 30])
  parity(
    `style: comments around a priority after a value kept as written (jsdom ${jsdom}, #292 review)`,
    (w) =>
      COMMENTED_PRIORITIES.map((text) => {
        const d = w.document;
        const attribute = d.createElement('div');
        attribute.setAttribute('style', text);
        const set = d.createElement('div');
        set.style.cssText = text;
        // (jsdom 28's sheets read /* in an unquoted url() as a comment to
        // the end, and keep no rule: #264 item 88)
        if (jsdom === 28 && /url\(/i.test(text)) return [text, attribute.style.cssText, set.style.cssText];
        const sheet = d.createElement('style');
        sheet.textContent = `p { ${text} }`;
        d.head.appendChild(sheet);
        const rule = sheet.sheet.cssRules[0].cssText;
        sheet.remove();
        return [text, attribute.style.cssText, set.style.cssText, rule];
      }),
    { jsdom },
  );
// A value jsdom keeps as written keeps the comments after it when it has
// more than one part (1px 2px/**/, "a" "b"/**/, 1px/**/2px/**/), and
// setProperty keeps those before it too (/**/1px 2px); one part drops them
// from 28 (1px/**/ is 1px; 27 keeps them in some properties). Sheets from 29 (27 and 28's
// remove comments). Black box, 27.4.0 to 30.1.3 (#264 item 87).
const TRAILING_COMMENTS = [
  ['border-radius', '1px 2px/**/'],
  ['border-radius', '1px 2px /**/ '],
  ['border-radius', '1px 2px /* a */ /* b */'],
  ['border-radius', '1px/**/2px/**/'],
  ['border-radius', '/**/1px 2px'],
  ['border-radius', '/**/1px 2px/**/'],
  ['border-radius', '1px/**/'],
  ['border-radius', '/**/1px'],
  ['container-name', 'a b /**/'],
  ['content', '"a" "b"/**/'],
  ['content', '"a b"/**/'],
  ['grid-template-areas', '"a" "b"/**/'],
  ['transition', 'a 1s/**/'],
  ['box-shadow', '1px 1px red/**/'],
  ['margin', '1px 2px/**/'],
  ['font-family', 'a, b/**/'],
  // A custom property keeps all of it; a comment left open runs to the end
  // (#299 review).
  ['--x', '/*lead*/a b/**/'],
  ['--x', 'a b/**/'],
  ['border-radius', '1px 2px /*u'],
  // Parts with no space between them (#299 review); one item of a list
  // drops it in 27 too.
  ['content', '"a""b"/**/'],
  ['will-change', 'a,b/**/'],
  ['border-radius', '1px/2px/**/'],
  ['grid-template-areas', '"a""b"/**/'],
  ['animation-name', 'foo/**/'],
  ['will-change', 'foo/**/'],
  // A function is its name and arguments, a url() one part, a hex escape
  // ends at one whitespace (#299 review).
  ['transform', 'rotate(45deg)/**/'],
  ['transform', 'translate(1px)translate(2px)/**/'],
  ['transform', 'translate(1px,2px)/**/'],
  ['background-image', 'url("a.png")/**/'],
  ['width', 'calc(1px)/**/'],
  ['container-name', '\\61 b/**/'],
  ['container-name', 'a/**/'],
  // Functions that may not repeat (#299 review).
  ['animation-timing-function', 'steps(/**/2)'],
  ['animation-timing-function', 'steps(2)/**/'],
  ['clip-path', 'circle(10px)/**/'],
  ['filter', 'blur(1px)/**/'],
];
// (jsdom 27 keeps the comments around one part in some properties, as in
// border-radius: 1px/**/; #264 item 84)
const ONE_PART_27 = new Set(['1px/**/', '/**/1px', '"a b"/**/']);
for (const jsdom of [27, 28, 29, 30])
  parity(
    `style: comments after a value of more than one part kept as written (jsdom ${jsdom}, #264 item 87)`,
    (w) => {
      const d = w.document;
      return TRAILING_COMMENTS.filter(([, value]) => jsdom !== 27 || !ONE_PART_27.has(value)).map(([name, value]) => {
        const attribute = d.createElement('div');
        attribute.setAttribute('style', `${name}: ${value}`);
        const set = d.createElement('div');
        set.style.setProperty(name, value);
        const text = d.createElement('div');
        text.style.cssText = `${name}: ${value}; color: red`;
        const sheet = d.createElement('style');
        sheet.textContent = `p { ${name}: ${value} }`;
        d.head.appendChild(sheet);
        // (a comment left open takes the rule's } too)
        const rule = sheet.sheet.cssRules[0]?.style.getPropertyValue(name) ?? null;
        sheet.remove();
        return [
          name,
          value,
          attribute.style.getPropertyValue(name),
          set.style.getPropertyValue(name),
          text.style.getPropertyValue(name),
          rule,
        ];
      });
    },
    { jsdom },
  );
for (const jsdom of [27, 28, 29, 30])
  parity(
    `style: a comment inside a value kept as written (jsdom ${jsdom}, #264 item 61)`,
    (w) => {
      const d = w.document;
      const camel = (name) => name.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
      return INNER_COMMENTS.flatMap(([name, value]) => {
        const set = d.createElement('div');
        set.style.setProperty(name, value);
        const accessor = d.createElement('div');
        accessor.style[camel(name)] = value;
        const text = d.createElement('div');
        text.style.cssText = `${name}: ${value}; color: red`;
        const important = d.createElement('div');
        important.setAttribute('style', `${name}: ${value} !important`);
        const sheet = d.createElement('style');
        sheet.textContent = `p { ${name}: ${value} }`;
        d.head.appendChild(sheet);
        const rule = sheet.sheet.cssRules[0].style.cssText;
        sheet.remove();
        return [
          name,
          value,
          set.style.cssText,
          accessor.style.cssText,
          text.style.cssText,
          important.style.cssText,
          rule,
        ];
      });
    },
    { jsdom },
  );

// The same names in a <style> element's text (jsdom 29 and later also
// report "Could not parse CSS stylesheet" on the console, which warpdom
// does not; docs/differences.md).
test('style: a declaration name with spaces in a style element (#259)', () => {
  const read = (jsdom) => {
    const w = createWindow({ jsdom });
    w.document.head.innerHTML = String.raw`<style>div { --f o o: 1; --a/**/b: 2; --\61 b: 3; --a\\ b: 4; color: red }</style>`;
    return w.document.styleSheets[0].cssRules[0].cssText;
  };
  assert.equal(read('26.1.0'), String.raw`div {--foo: 1; --ab: 2; --\61b: 3; --a\\b: 4; color: red;}`);
  assert.equal(read('27.4.0'), String.raw`div { --f o o: 1; --ab: 2; --\61 b: 3; --a\\ b: 4; color: red; }`);
  assert.equal(read('28.1.0'), String.raw`div { --f o o: 1; --ab: 2; --\61 b: 3; --a\\ b: 4; color: red; }`);
  assert.equal(read('29.1.1'), String.raw`div { --\61 b: 3; color: red; }`);
  assert.equal(read('30.1.3'), String.raw`div { --\61 b: 3; color: red; }`);
});
