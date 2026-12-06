// ResizeObserver behind the modernApis option (#7): without layout every
// size is 0, and each observation reports once, with zero sizes, at the
// next rendering update (after the animation frame callbacks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';
import { resetWindow, snapshotWindow } from '../src/reset.js';
import { S } from '../src/internal.js';

const frame = (w) => new Promise((resolve) => w.requestAnimationFrame(resolve));
const sizes = (list) => list.map((s) => [s.constructor.name, s.inlineSize, s.blockSize]);

parity('no ResizeObserver by default (#7)', (w) => [
  typeof w.ResizeObserver,
  typeof w.ResizeObserverEntry,
  typeof w.ResizeObserverSize,
]);

test('ResizeObserver: on with true or its name (#7)', () => {
  for (const modernApis of [true, ['ResizeObserver']]) {
    const w = createWindow({ modernApis });
    for (const name of ['ResizeObserver', 'ResizeObserverEntry', 'ResizeObserverSize'])
      assert.equal(typeof w[name], 'function', name);
  }
  const w = createWindow({ modernApis: ['matchMedia'] });
  assert.equal('ResizeObserver' in w, false);
  assert.equal('matchMedia' in createWindow({ modernApis: ['ResizeObserver'] }), false);
});

test('ResizeObserver: one entry per observation with zero sizes, after the frame callbacks (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const a = w.document.body.appendChild(w.document.createElement('div'));
  const b = w.document.createElement('span');
  const seen = [];
  const observer = new w.ResizeObserver(function (entries, o) {
    seen.push(['callback', this === observer, o === observer, entries.length]);
    for (const e of entries) {
      const r = e.contentRect;
      seen.push([
        e.constructor.name,
        e.target.localName,
        r.constructor.name,
        [r.x, r.y, r.width, r.height, r.top, r.left, r.bottom, r.right],
        sizes(e.borderBoxSize),
        sizes(e.contentBoxSize),
        sizes(e.devicePixelContentBoxSize),
        Object.isFrozen(e.contentBoxSize),
        e.contentBoxSize === e.contentBoxSize,
      ]);
    }
  });
  observer.observe(a);
  observer.observe(b, { box: 'border-box' });
  assert.deepEqual(seen, []);
  w.requestAnimationFrame(() => seen.push(['frame']));
  await frame(w);
  const zero = [['ResizeObserverSize', 0, 0]];
  const entry = (name) => [
    'ResizeObserverEntry',
    name,
    'DOMRectReadOnly',
    [0, 0, 0, 0, 0, 0, 0, 0],
    zero,
    zero,
    zero,
    true,
    true,
  ];
  assert.deepEqual(seen, [['frame'], ['callback', true, true, 2], entry('div'), entry('span')]);
  // Sizes never change: nothing more.
  await frame(w);
  await frame(w);
  assert.equal(seen.length, 4);
});

test('ResizeObserver: delivered without a requestAnimationFrame of the page (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const seen = [];
  const observer = new w.ResizeObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  const el = w.document.createElement('p');
  el.id = 'p';
  observer.observe(el);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(seen, [['p']]);
});

test('ResizeObserver: unobserve, disconnect and observing again (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const [a, b, c] = ['a', 'b', 'c'].map((id) => Object.assign(w.document.createElement('div'), { id }));
  const seen = [];
  const observer = new w.ResizeObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  observer.observe(a);
  observer.observe(b);
  observer.observe(a);
  observer.unobserve(b);
  await frame(w);
  assert.deepEqual(seen, [['a']]);
  // A target observed again reports again.
  observer.unobserve(a);
  observer.observe(a);
  observer.observe(c);
  await frame(w);
  assert.deepEqual(seen, [['a'], ['a', 'c']]);
  observer.observe(b);
  observer.disconnect();
  await frame(w);
  assert.deepEqual(seen, [['a'], ['a', 'c']]);
});

test('ResizeObserver: observers report in the order they were made (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const el = w.document.createElement('div');
  const seen = [];
  const first = new w.ResizeObserver(() => seen.push('first'));
  const second = new w.ResizeObserver(() => seen.push('second'));
  second.observe(el);
  first.observe(el);
  await frame(w);
  assert.deepEqual(seen, ['first', 'second']);
});

test('ResizeObserver: an error in a callback is reported, the others still run (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const errors = [];
  w.addEventListener('error', (e) => {
    errors.push(e.error.message);
    e.preventDefault();
  });
  const el = w.document.createElement('div');
  const seen = [];
  new w.ResizeObserver(() => {
    throw new Error('boom');
  }).observe(el);
  new w.ResizeObserver(() => seen.push('ran')).observe(el);
  await frame(w);
  assert.deepEqual([errors, seen], [['boom'], ['ran']]);
});

test('ResizeObserver: argument checks (#7)', () => {
  const w = createWindow({ modernApis: true });
  assert.throws(() => new w.ResizeObserver(), { name: 'TypeError' });
  assert.throws(() => new w.ResizeObserver({}), { name: 'TypeError' });
  assert.throws(() => w.ResizeObserver(() => {}), { name: 'TypeError' });
  const observer = new w.ResizeObserver(() => {});
  assert.throws(() => observer.observe(), { name: 'TypeError' });
  assert.throws(() => observer.observe(w.document), { name: 'TypeError' });
  assert.throws(() => observer.observe(w.document.body, { box: 'padding-box' }), {
    name: 'TypeError',
    message: /'padding-box' is not a valid enum value of type ResizeObserverBoxOptions/,
  });
  assert.throws(() => observer.unobserve({}), { name: 'TypeError' });
  assert.throws(() => new w.ResizeObserverEntry(), { name: 'TypeError' });
  assert.throws(() => new w.ResizeObserverSize(), { name: 'TypeError' });
});

test('ResizeObserver: the per-file reset drops pending observations (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  snapshotWindow(w);
  let calls = 0;
  new w.ResizeObserver(() => calls++).observe(w.document.createElement('div'));
  resetWindow(w);
  await frame(w);
  await frame(w);
  assert.equal(calls, 0);
});

test('ResizeObserver: a closed window delivers nothing and keeps no timer (#7)', async () => {
  const w = createWindow({ modernApis: true });
  let calls = 0;
  const observer = new w.ResizeObserver(() => calls++);
  observer.observe(w.document.createElement('div'));
  w.close();
  const { closeFrames } = await import('../src/window-features.js');
  closeFrames(w);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(calls, 0);
});

test('ResizeObserver: an element observed in a callback reports at the next update (#7)', async () => {
  for (const fastFrames of [false, true]) {
    const w = createWindow({ modernApis: true, fastFrames });
    const [a, b] = ['a', 'b'].map((id) => Object.assign(w.document.createElement('div'), { id }));
    const seen = [];
    const observer = new w.ResizeObserver((entries) => {
      seen.push(entries.map((e) => e.target.id));
      if (seen.length === 1) observer.observe(b);
    });
    observer.observe(a);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(seen, [['a'], ['b']], `fastFrames: ${fastFrames}`);
    const frames = w[Object.getOwnPropertySymbols(w).find((k) => w[k]?.frames)]?.frames;
    assert.equal(frames?.timer ?? null, null, 'the beat stopped');
  }
});

test('ResizeObserver: the reset drops the observations of a frame it keeps (#7)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  snapshotWindow(w);
  const d = w.document;
  const body = d.body;
  body.remove();
  const kept = body.attachShadow({ mode: 'open' }).appendChild(d.createElement('iframe'));
  d.documentElement.append(body);
  const child = kept.contentWindow;
  let calls = 0;
  new child.ResizeObserver(() => calls++).observe(child.document.body);
  resetWindow(w);
  assert.equal(kept.contentWindow, child);
  await frame(child);
  await frame(child);
  assert.equal(calls, 0);
});

test("ResizeObserver: an observation made in another observer's callback waits for the next update (#7, #415 review)", async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const [a, b] = ['a', 'b'].map((id) => Object.assign(w.document.createElement('div'), { id }));
  const seen = [];
  let second = null;
  const first = new w.ResizeObserver(() => {
    seen.push(['first']);
    second.observe(b);
  });
  second = new w.ResizeObserver((entries) => seen.push(['second', ...entries.map((e) => e.target.id)]));
  first.observe(a);
  second.observe(a);
  await frame(w);
  assert.deepEqual(seen, [['first'], ['second', 'a']]);
  await frame(w);
  assert.deepEqual(seen, [['first'], ['second', 'a'], ['second', 'b']]);
});

test("ResizeObserver: a callback that unobserves a later observer's target drops it (#7, #415 review)", async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const a = w.document.createElement('div');
  const seen = [];
  let second;
  const first = new w.ResizeObserver(() => {
    seen.push('first');
    second.unobserve(a);
  });
  second = new w.ResizeObserver(() => seen.push('second'));
  first.observe(a);
  second.observe(a);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, ['first']);
});

test('ResizeObserver: after a reset, an observer kept reports only what it observed since (#7, #415 review)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  snapshotWindow(w);
  const [a, b] = ['a', 'b'].map((id) => Object.assign(w.document.createElement('div'), { id }));
  const seen = [];
  const observer = new w.ResizeObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  observer.observe(a);
  resetWindow(w);
  observer.observe(b);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, [['b']]);
});

test("ResizeObserver: a reset in an observer's callback drops the later observers' observations (#7, #415 review)", async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  snapshotWindow(w);
  const a = w.document.createElement('div');
  const seen = [];
  const first = new w.ResizeObserver(() => {
    seen.push('first');
    resetWindow(w);
  });
  const second = new w.ResizeObserver(() => seen.push('second'));
  first.observe(a);
  second.observe(a);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, ['first']);
});

test('ResizeObserver: the reset lets go of the targets of pending observations (#7, #415 review)', () => {
  const w = createWindow({ modernApis: true });
  snapshotWindow(w);
  const observer = new w.ResizeObserver(() => {});
  observer.observe(w.document.createElement('div'));
  resetWindow(w);
  assert.equal(observer[S].observations.size, 0);
});
