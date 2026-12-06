// Web APIs jsdom lacks, behind the modernApis option (#5): off by default,
// so a window has what jsdom's has; true or a list of names turns them on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';
import { resetWindow, snapshotWindow } from '../src/reset.js';

const frame = (w) => new Promise((resolve) => w.requestAnimationFrame(resolve));

parity('no matchMedia by default (#5)', (w) => [
  'matchMedia' in w,
  typeof w.MediaQueryList,
  typeof w.MediaQueryListEvent,
]);

test('modernApis: off by default, on with true or a list (#5)', () => {
  for (const window of [createWindow(), createWindow({ modernApis: false }), createWindow({ modernApis: [] })]) {
    assert.equal('matchMedia' in window, false);
    assert.equal('MediaQueryList' in window, false);
    assert.equal('MediaQueryListEvent' in window, false);
  }
  for (const modernApis of [true, ['matchMedia']]) {
    const window = createWindow({ modernApis });
    assert.equal(typeof window.matchMedia, 'function');
    assert.equal(typeof window.MediaQueryList, 'function');
    assert.equal(typeof window.MediaQueryListEvent, 'function');
    assert.equal(Object.hasOwn(window.Window.prototype, 'matchMedia'), true);
  }
});

test('modernApis: an unknown name or value throws, naming the known ones (#5)', () => {
  assert.throws(() => createWindow({ modernApis: ['matchMeda'] }), {
    name: 'TypeError',
    message: /unknown API 'matchMeda'.*matchMedia/,
  });
  assert.throws(() => createWindow({ modernApis: 'matchMedia' }), { name: 'TypeError' });
});

test('modernApis: frames inherit it (#5)', () => {
  for (const modernApis of [true, false]) {
    const window = createWindow({ modernApis });
    const iframe = window.document.createElement('iframe');
    window.document.body.appendChild(iframe);
    assert.equal('matchMedia' in iframe.contentWindow, modernApis);
  }
});

test('matchMedia: media written in standard form (#6)', () => {
  const w = createWindow({ modernApis: true });
  const media = (q) => w.matchMedia(q).media;
  assert.equal(media('(MIN-WIDTH:600PX)'), '(min-width: 600px)');
  assert.equal(media('screen and (max-width:100px)'), 'screen and (max-width: 100px)');
  assert.equal(media('print,(width>=600px)'), 'print, (width >= 600px)');
  assert.equal(media(''), '');
  assert.equal(media('(width'), 'not all');
  assert.equal(media('$'), 'not all');
  assert.equal(media({ toString: () => 'all' }), 'all');
  assert.throws(() => w.matchMedia(), {
    name: 'TypeError',
    message: "Failed to execute 'matchMedia' on 'Window': 1 argument required, but only 0 present.",
  });
});

test('matchMedia: matches against the window size, live (#6)', () => {
  const w = createWindow({ modernApis: true });
  const wide = w.matchMedia('(min-width: 800px)');
  const portrait = w.matchMedia('(orientation: portrait)');
  assert.equal(wide instanceof w.MediaQueryList, true);
  assert.equal(wide instanceof w.EventTarget, true);
  assert.deepEqual([wide.matches, portrait.matches], [true, false]);
  w.innerWidth = 500;
  assert.deepEqual([wide.matches, portrait.matches], [false, true]);
  assert.equal(w.matchMedia('(max-width: 500px) and (min-height: 768px)').matches, true);
  assert.equal(w.matchMedia('').matches, true);
  assert.equal(w.matchMedia('print').matches, false);
  assert.equal(w.matchMedia('print, screen').matches, true);
  assert.equal(w.matchMedia('$').matches, false);
  assert.equal(w.matchMedia('(hover: hover)').matches, true);
  assert.equal(w.matchMedia('(prefers-reduced-motion: reduce)').matches, false);
});

test('matchMedia: prefers-color-scheme follows the meta color-scheme (#6)', () => {
  const w = createWindow({ modernApis: true });
  const dark = w.matchMedia('(prefers-color-scheme: dark)');
  assert.equal(dark.matches, false);
  const meta = w.document.createElement('meta');
  meta.name = 'color-scheme';
  meta.content = 'dark';
  w.document.head.appendChild(meta);
  assert.equal(dark.matches, true);
});

test('matchMedia: change after a resize event, in listener order (#6)', () => {
  const w = createWindow({ modernApis: true });
  const mql = w.matchMedia('(max-width: 600px)');
  const seen = [];
  mql.addEventListener('change', (e) => seen.push(['listener', e.constructor.name, e.media, e.matches, e.isTrusted]));
  mql.onchange = (e) => seen.push(['onchange', e.matches]);
  const legacy = (e) => seen.push(['addListener', e.matches, e.target === mql]);
  mql.addListener(legacy);
  w.addEventListener('resize', () => seen.push(['resize', mql.matches]));
  w.innerWidth = 500;
  assert.deepEqual(seen, []);
  w.dispatchEvent(new w.Event('resize'));
  assert.deepEqual(seen, [
    ['resize', true],
    ['listener', 'MediaQueryListEvent', '(max-width: 600px)', true, true],
    ['onchange', true],
    ['addListener', true, true],
  ]);
  seen.length = 0;
  w.dispatchEvent(new w.Event('resize'));
  assert.deepEqual(seen, [['resize', true]]);
  mql.removeListener(legacy);
  mql.onchange = null;
  w.innerWidth = 1024;
  w.dispatchEvent(new w.Event('resize'));
  assert.deepEqual(seen, [
    ['resize', true],
    ['resize', false],
    ['listener', 'MediaQueryListEvent', '(max-width: 600px)', false, true],
  ]);
});

test('matchMedia: change at the next animation frame, before its callbacks (#6)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const mql = w.matchMedia('(min-width: 800px)');
  const seen = [];
  mql.addEventListener('change', (e) => seen.push(['change', e.matches]));
  w.innerWidth = 400;
  await new Promise((resolve) =>
    w.requestAnimationFrame(() => {
      seen.push(['frame']);
      resolve();
    }),
  );
  assert.deepEqual(seen, [['change', false], ['frame']]);
  await frame(w);
  assert.deepEqual(seen, [['change', false], ['frame']]);
});

test('MediaQueryListEvent: constructed from its init (#6)', () => {
  const w = createWindow({ modernApis: true });
  const e = new w.MediaQueryListEvent('change', { media: '(x)', matches: true });
  assert.deepEqual([e.type, e.media, e.matches, e instanceof w.Event], ['change', '(x)', true, true]);
  const d = new w.MediaQueryListEvent('change');
  assert.deepEqual([d.media, d.matches], ['', false]);
  assert.throws(() => new w.MediaQueryList(), { name: 'TypeError' });
});

test('modernApis: Vitest environmentOptions.warpdom.modernApis (#5)', async () => {
  const { default: environment } = await import('../src/vitest.js');
  for (const [options, expected] of [
    [{}, ['undefined', false]],
    [{ warpdom: { modernApis: true } }, ['function', true]],
    [{ warpdom: { modernApis: ['matchMedia'] } }, ['function', true]],
  ]) {
    const global = {};
    const result = environment.setup(global, options);
    try {
      const { matchMedia } = global;
      const matches = typeof matchMedia === 'function' && matchMedia('(min-width: 1px)').matches;
      assert.deepEqual([typeof matchMedia, matches], expected, JSON.stringify(options));
    } finally {
      result.teardown();
    }
  }
});

test('matchMedia: the per-file reset drops the lists made before (#6)', () => {
  const w = createWindow({ modernApis: true });
  snapshotWindow(w);
  const mql = w.matchMedia('(max-width: 600px)');
  let changes = 0;
  mql.addEventListener('change', () => changes++);
  resetWindow(w);
  w.innerWidth = 500;
  w.dispatchEvent(new w.Event('resize'));
  assert.equal(changes, 0);
  assert.equal(mql.matches, true);
});

test('MediaQueryListEvent: init members converted (#6, #414 review)', () => {
  const w = createWindow({ modernApis: true });
  const e = new w.MediaQueryListEvent('change', { media: 5, matches: 1 });
  assert.deepEqual([e.media, e.matches], ['5', true]);
  const n = new w.MediaQueryListEvent('change', { media: null, matches: '' });
  assert.deepEqual([n.media, n.matches], ['null', false]);
});

test('matchMedia: the reset drops the lists of a frame it keeps (#6, #414 review)', () => {
  const w = createWindow({ modernApis: true });
  snapshotWindow(w);
  const d = w.document;
  const body = d.body;
  body.remove();
  const kept = body.attachShadow({ mode: 'open' }).appendChild(d.createElement('iframe'));
  d.documentElement.append(body);
  const child = kept.contentWindow;
  const mql = child.matchMedia('(max-width: 600px)');
  let changes = 0;
  mql.addEventListener('change', () => changes++);
  resetWindow(w);
  assert.equal(kept.contentWindow, child);
  child.innerWidth = 500;
  child.dispatchEvent(new child.Event('resize'));
  assert.equal(changes, 0);
  // Lists made after the reset report.
  const next = child.matchMedia('(min-width: 600px)');
  let nextChanges = 0;
  next.addEventListener('change', () => nextChanges++);
  child.innerWidth = 700;
  child.dispatchEvent(new child.Event('resize'));
  assert.equal(nextChanges, 1);
});

test('modernApis: windows share the resolved selection and hidden names (#5, #414 review)', () => {
  const S = Object.getOwnPropertySymbols(createWindow()).find((k) => createWindow()[k]?.compat);
  const of = (options) => createWindow(options)[S].compat;
  for (const options of [{}, { modernApis: true }, { modernApis: ['matchMedia'] }, { jsdom: 26 }]) {
    const [a, b] = [of(options), of(options)];
    assert.equal(a.hiddenGlobals, b.hiddenGlobals, JSON.stringify(options));
    assert.equal(a.modernApis, b.modernApis, JSON.stringify(options));
  }
  const w = createWindow({ modernApis: ['matchMedia'] });
  const iframe = w.document.body.appendChild(w.document.createElement('iframe'));
  assert.equal(iframe.contentWindow[S].compat.modernApis, w[S].compat.modernApis);
});

test('matchMedia: a resize in a change listener reports after the current report (#6, #415 review)', () => {
  const w = createWindow({ modernApis: true });
  const a = w.matchMedia('(min-width: 800px)');
  const b = w.matchMedia('(min-width: 900px)');
  const seen = [];
  a.addEventListener('change', (e) => {
    seen.push(['a', e.matches]);
    if (!e.matches) {
      w.innerWidth = 1024;
      w.dispatchEvent(new w.Event('resize'));
    }
  });
  b.addEventListener('change', (e) => seen.push(['b', e.matches]));
  w.innerWidth = 500;
  w.dispatchEvent(new w.Event('resize'));
  assert.deepEqual(seen, [
    ['a', false],
    ['b', false],
    ['a', true],
    ['b', true],
  ]);
});

test('MediaQueryListEvent: inherited init members are read (#6, #415 review)', () => {
  const w = createWindow({ modernApis: true });
  const init = Object.create({ bubbles: true, cancelable: true, composed: true, media: 'x', matches: true });
  const e = new w.MediaQueryListEvent('change', init);
  assert.deepEqual([e.bubbles, e.cancelable, e.composed, e.media, e.matches], [true, true, true, 'x', true]);
});
