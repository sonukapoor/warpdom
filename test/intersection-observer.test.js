// IntersectionObserver behind the modernApis option (#8): without layout no
// element is rendered, so each observation reports once, not intersecting,
// at the next rendering update (after ResizeObserver's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';
import { resetWindow, snapshotWindow } from '../src/reset.js';
import { S } from '../src/internal.js';

const frame = (w) => new Promise((resolve) => w.requestAnimationFrame(resolve));
const rect = (r) => r && [r.constructor.name, r.x, r.y, r.width, r.height];
const on = (options = {}) => createWindow({ modernApis: ['IntersectionObserver'], fastFrames: true, ...options });
const div = (w, id) => Object.assign(w.document.createElement('div'), { id });

parity('no IntersectionObserver by default (#8)', (w) => [
  typeof w.IntersectionObserver,
  typeof w.IntersectionObserverEntry,
]);

test('IntersectionObserver: on with true or its name (#8)', () => {
  for (const modernApis of [true, ['IntersectionObserver']]) {
    const w = createWindow({ modernApis });
    for (const name of ['IntersectionObserver', 'IntersectionObserverEntry'])
      assert.equal(typeof w[name], 'function', name);
  }
  assert.equal('IntersectionObserver' in createWindow({ modernApis: ['ResizeObserver'] }), false);
  assert.equal('ResizeObserver' in on(), false);
});

test('IntersectionObserver: one entry per observation, not intersecting, after the frame callbacks (#8)', async () => {
  const w = on();
  const [a, b] = [div(w, 'a'), div(w, 'b')];
  w.document.body.append(a);
  const seen = [];
  const observer = new w.IntersectionObserver(function (entries, o) {
    assert.equal(o, observer);
    assert.equal(this, observer);
    seen.push(
      ...entries.map((e) => ({
        target: e.target.id,
        isIntersecting: e.isIntersecting,
        isVisible: e.isVisible,
        intersectionRatio: e.intersectionRatio,
        boundingClientRect: rect(e.boundingClientRect),
        intersectionRect: rect(e.intersectionRect),
        rootBounds: rect(e.rootBounds),
        time: typeof e.time,
        entry: e.constructor.name,
      })),
    );
  });
  observer.observe(a);
  observer.observe(b);
  w.requestAnimationFrame(() => seen.push('raf'));
  await frame(w);
  const zero = ['DOMRectReadOnly', 0, 0, 0, 0];
  const entry = (target) => ({
    target,
    isIntersecting: false,
    isVisible: false,
    intersectionRatio: 0,
    boundingClientRect: zero,
    intersectionRect: zero,
    rootBounds: ['DOMRectReadOnly', 0, 0, 1024, 768],
    time: 'number',
    entry: 'IntersectionObserverEntry',
  });
  assert.deepEqual(seen, ['raf', entry('a'), entry('b')]);
  await frame(w);
  await frame(w);
  assert.equal(seen.length, 3);
});

test('IntersectionObserver: rootBounds is the root grown by rootMargin (#8)', async () => {
  const w = on();
  w.innerWidth = 500;
  w.innerHeight = 400;
  const bounds = [];
  const observe = (options) =>
    new w.IntersectionObserver((entries) => bounds.push(rect(entries[0].rootBounds)), options).observe(div(w));
  observe({ rootMargin: '10px 10%' });
  observe({ root: w.document });
  observe({ root: div(w), rootMargin: '10px' });
  await frame(w);
  assert.deepEqual(bounds, [
    ['DOMRectReadOnly', -50, -10, 600, 420],
    ['DOMRectReadOnly', 0, 0, 500, 400],
    ['DOMRectReadOnly', -10, -10, 20, 20],
  ]);
});

test('IntersectionObserver: options read as the spec reads them (#8)', () => {
  const w = on();
  const observer = new w.IntersectionObserver(() => {});
  assert.equal(observer.root, null);
  assert.equal(observer.rootMargin, '0px 0px 0px 0px');
  assert.equal(observer.scrollMargin, '0px 0px 0px 0px');
  assert.deepEqual(observer.thresholds, [0]);
  assert.equal(Object.isFrozen(observer.thresholds), true);
  assert.equal(observer.thresholds, observer.thresholds);
  assert.equal(observer.delay, 0);
  assert.equal(observer.trackVisibility, false);
  const root = div(w);
  const o = new w.IntersectionObserver(() => {}, {
    root,
    rootMargin: ' 5px 1.50PX -2% ',
    scrollMargin: '',
    threshold: [1, 0.5, 0],
    delay: 50.9,
    trackVisibility: 1,
  });
  assert.equal(o.root, root);
  assert.equal(o.rootMargin, '5px 1.5px -2% 1.5px');
  assert.equal(o.scrollMargin, '0px 0px 0px 0px');
  assert.deepEqual(o.thresholds, [0, 0.5, 1]);
  assert.equal(o.delay, 100);
  assert.equal(o.trackVisibility, true);
  assert.deepEqual(new w.IntersectionObserver(() => {}, { threshold: 0.25 }).thresholds, [0.25]);
  assert.deepEqual(new w.IntersectionObserver(() => {}, { threshold: [] }).thresholds, [0]);
  assert.deepEqual(new w.IntersectionObserver(() => {}, { threshold: new Set([0.5]) }).thresholds, [0.5]);
  assert.equal(new w.IntersectionObserver(() => {}, { root: w.document }).root, w.document);
  assert.equal(new w.IntersectionObserver(() => {}, null).root, null);
  assert.equal(new w.IntersectionObserver(() => {}, { delay: 20 }).delay, 20);
});

test('IntersectionObserver: argument checks (#8)', () => {
  const w = on();
  const make =
    (...args) =>
    () =>
      new w.IntersectionObserver(...args);
  const f = () => {};
  assert.throws(make(), { name: 'TypeError' });
  assert.throws(make({}), { name: 'TypeError' });
  assert.throws(make(f, 5), { name: 'TypeError' });
  assert.throws(make(f, { root: {} }), { name: 'TypeError' });
  for (const rootMargin of ['5', '5em', '1px 2px 3px 4px 5px', 'auto', '5px,'])
    assert.throws(make(f, { rootMargin }), { name: 'SyntaxError' }, rootMargin);
  assert.throws(make(f, { scrollMargin: 'x' }), { name: 'SyntaxError' });
  for (const threshold of [2, -0.1, [0, 1.5]]) assert.throws(make(f, { threshold }), { name: 'RangeError' });
  for (const threshold of [NaN, [Infinity]]) assert.throws(make(f, { threshold }), { name: 'TypeError' });
  const observer = new w.IntersectionObserver(f);
  assert.throws(() => observer.observe(), { name: 'TypeError' });
  assert.throws(() => observer.observe({}), { name: 'TypeError' });
  assert.throws(() => observer.unobserve({}), { name: 'TypeError' });
  assert.throws(() => w.IntersectionObserver.prototype.observe.call({}, div(w)), { name: 'TypeError' });
});

test('IntersectionObserver: observing again, unobserve and disconnect (#8)', async () => {
  const w = on();
  const [a, b, c] = [div(w, 'a'), div(w, 'b'), div(w, 'c')];
  const seen = [];
  const observer = new w.IntersectionObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  observer.observe(a);
  observer.observe(a);
  observer.observe(b);
  observer.unobserve(b);
  await frame(w);
  observer.observe(a);
  await frame(w);
  assert.deepEqual(seen, [['a']]);
  observer.unobserve(a);
  observer.observe(a);
  observer.observe(c);
  observer.disconnect();
  observer.observe(b);
  await frame(w);
  assert.deepEqual(seen, [['a'], ['b']]);
});

test('IntersectionObserver: takeRecords takes the entries queued and the callback is not called (#8)', async () => {
  const w = on();
  const seen = [];
  let second;
  const first = new w.IntersectionObserver(() => {
    seen.push(
      'first',
      second.takeRecords().map((e) => e.target.id),
    );
  });
  second = new w.IntersectionObserver(() => seen.push('second'));
  assert.deepEqual(first.takeRecords(), []);
  first.observe(div(w, 'a'));
  second.observe(div(w, 'b'));
  assert.deepEqual(second.takeRecords(), []);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, ['first', ['b']]);
});

test('IntersectionObserver: after the ResizeObservers of the update, in the order made (#8)', async () => {
  const w = createWindow({ modernApis: true, fastFrames: true });
  const seen = [];
  const a = div(w);
  new w.IntersectionObserver(() => seen.push('io 1')).observe(a);
  new w.ResizeObserver(() => seen.push('ro')).observe(a);
  new w.IntersectionObserver(() => seen.push('io 2')).observe(a);
  await frame(w);
  assert.deepEqual(seen, ['ro', 'io 1', 'io 2']);
});

test('IntersectionObserver: an error in a callback is reported, the others still run (#8)', async () => {
  const w = on();
  const seen = [];
  w.addEventListener('error', (event) => {
    event.preventDefault();
    seen.push(event.error.message);
  });
  new w.IntersectionObserver(() => {
    throw new Error('boom');
  }).observe(div(w));
  new w.IntersectionObserver(() => seen.push('second')).observe(div(w));
  await frame(w);
  assert.deepEqual(seen, ['boom', 'second']);
});

test('IntersectionObserver: delivered without a requestAnimationFrame of the page (#8)', async () => {
  for (const fastFrames of [false, true]) {
    const w = on({ fastFrames });
    let calls = 0;
    new w.IntersectionObserver(() => calls++).observe(div(w));
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(calls, 1, `fastFrames: ${fastFrames}`);
  }
});

test('IntersectionObserver: the per-file reset drops pending observations and lets go of their targets (#8)', async () => {
  const w = on();
  snapshotWindow(w);
  let calls = 0;
  const observer = new w.IntersectionObserver(() => calls++);
  observer.observe(div(w));
  resetWindow(w);
  assert.equal(observer[S].observations.size, 0);
  const b = div(w, 'b');
  const kept = [];
  const later = new w.IntersectionObserver((entries) => kept.push(entries.map((e) => e.target.id)));
  later.observe(b);
  await frame(w);
  await frame(w);
  assert.equal(calls, 0);
  assert.deepEqual(kept, [['b']]);
});

test("IntersectionObserver: a reset in an observer's callback drops the later observers' entries (#8)", async () => {
  const w = on();
  snapshotWindow(w);
  const seen = [];
  new w.IntersectionObserver(() => {
    seen.push('first');
    resetWindow(w);
  }).observe(div(w));
  new w.IntersectionObserver(() => seen.push('second')).observe(div(w));
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, ['first']);
});

test('IntersectionObserverEntry: made from its init (#8)', () => {
  const w = on();
  const target = div(w);
  const entry = new w.IntersectionObserverEntry({
    time: 5,
    rootBounds: null,
    boundingClientRect: { x: 1, y: 2, width: 3, height: 4 },
    intersectionRect: {},
    isIntersecting: 1,
    isVisible: 0,
    intersectionRatio: '0.5',
    target,
  });
  assert.equal(entry.time, 5);
  assert.equal(entry.rootBounds, null);
  assert.deepEqual(rect(entry.boundingClientRect), ['DOMRectReadOnly', 1, 2, 3, 4]);
  assert.deepEqual(rect(entry.intersectionRect), ['DOMRectReadOnly', 0, 0, 0, 0]);
  assert.equal(entry.isIntersecting, true);
  assert.equal(entry.isVisible, false);
  assert.equal(entry.intersectionRatio, 0.5);
  assert.equal(entry.target, target);
  const init = { time: 0, rootBounds: {}, boundingClientRect: {}, intersectionRect: {}, isIntersecting: false };
  assert.throws(() => new w.IntersectionObserverEntry(), { name: 'TypeError' });
  assert.throws(() => new w.IntersectionObserverEntry(init), { name: 'TypeError' });
  const full = { ...init, isVisible: false, intersectionRatio: 0, target };
  assert.equal(rect(new w.IntersectionObserverEntry(full).rootBounds)[0], 'DOMRectReadOnly');
  assert.throws(() => new w.IntersectionObserverEntry({ ...full, target: {} }), { name: 'TypeError' });
  assert.throws(() => new w.IntersectionObserverEntry({ ...full, time: NaN }), { name: 'TypeError' });
});

test('IntersectionObserver: a target reported before a reset stays observed (#8, #416 review)', async () => {
  const w = on();
  snapshotWindow(w);
  const [a, b] = [div(w, 'a'), div(w, 'b')];
  const seen = [];
  const observer = new w.IntersectionObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  observer.observe(a);
  await frame(w);
  resetWindow(w);
  observer.observe(b);
  await frame(w);
  observer.observe(a);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, [['a'], ['b']]);
});

test('IntersectionObserver: top and bottom percentages of rootMargin are of the height, as browsers resolve them (#8, #416 review)', async () => {
  const w = on();
  w.innerWidth = 500;
  w.innerHeight = 400;
  const bounds = [];
  new w.IntersectionObserver((entries) => bounds.push(rect(entries[0].rootBounds)), { rootMargin: '10%' }).observe(
    div(w),
  );
  await frame(w);
  assert.deepEqual(bounds, [['DOMRectReadOnly', -50, -40, 600, 480]]);
});

test('IntersectionObserver: a reset in a callback reaches the observers of that update (#8, #416 review)', async () => {
  const w = on();
  snapshotWindow(w);
  const [a, b] = [div(w, 'a'), div(w, 'b')];
  const seen = [];
  let second;
  new w.IntersectionObserver(() => {
    resetWindow(w);
    seen.push(second.takeRecords().length);
  }).observe(a);
  second = new w.IntersectionObserver((entries) => seen.push(entries.map((e) => e.target.id)));
  second.observe(b);
  await frame(w);
  second.observe(b);
  await frame(w);
  await frame(w);
  assert.deepEqual(seen, [0, ['b']]);
});

test('IntersectionObserverEntry: its rectangles are DOMRectInit dictionaries (#8, #416 review)', () => {
  const w = on();
  const init = {
    time: 0,
    rootBounds: null,
    boundingClientRect: null,
    intersectionRect: {},
    isIntersecting: false,
    isVisible: false,
    intersectionRatio: 0,
    target: div(w),
  };
  assert.deepEqual(rect(new w.IntersectionObserverEntry(init).boundingClientRect), ['DOMRectReadOnly', 0, 0, 0, 0]);
  for (const member of ['boundingClientRect', 'intersectionRect', 'rootBounds'])
    assert.throws(() => new w.IntersectionObserverEntry({ ...init, [member]: 5 }), { name: 'TypeError' }, member);
});

test('IntersectionObserver: a margin token needs digits after its decimal point (#8, #416 review)', () => {
  const w = on();
  assert.throws(() => new w.IntersectionObserver(() => {}, { rootMargin: '1.px' }), { name: 'SyntaxError' });
  assert.equal(new w.IntersectionObserver(() => {}, { rootMargin: '.5%' }).rootMargin, '0.5% 0.5% 0.5% 0.5%');
});
