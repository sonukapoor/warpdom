// Web Animations behind the modernApis option (#11): Element.animate and
// getAnimations, Document.timeline and getAnimations, Animation,
// KeyframeEffect, DocumentTimeline and AnimationPlaybackEvent, written
// from web-animations-1. Effects are not applied (no rendering).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';
import { resetWindow, snapshotWindow } from '../src/reset.js';
import { closeFrames } from '../src/window-features.js';
import { S } from '../src/internal.js';

const on = () => createWindow({ modernApis: ['webAnimations'] });
const GLOBALS = [
  'Animation',
  'AnimationEffect',
  'AnimationPlaybackEvent',
  'AnimationTimeline',
  'DocumentTimeline',
  'KeyframeEffect',
];
const element = (w) => w.document.body.appendChild(w.document.createElement('div'));
// An animation held at a time (a hold time: no timeline dependence).
function heldAt(w, timing, time) {
  const effect = new w.KeyframeEffect(element(w), [{ opacity: 0 }, { opacity: 1 }], timing);
  const animation = new w.Animation(effect);
  animation.currentTime = time;
  return effect.getComputedTiming();
}
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-4, `${actual} is not near ${expected}`);

parity('no Web Animations by default (#11)', (w) => [
  ...GLOBALS.map((name) => typeof w[name]),
  typeof w.document.body.animate,
  typeof w.document.body.getAnimations,
  'timeline' in w.document,
  'getAnimations' in w.document,
]);

test('Web Animations: on with true or the webAnimations name, off otherwise (#11)', () => {
  for (const modernApis of [true, ['webAnimations']]) {
    const w = createWindow({ modernApis });
    for (const name of GLOBALS) assert.equal(typeof w[name], 'function', name);
    assert.equal(typeof w.document.body.animate, 'function');
    assert.equal(typeof w.document.getAnimations, 'function');
    assert.ok(w.document.timeline instanceof w.DocumentTimeline);
  }
  const w = createWindow({ modernApis: ['dialog'] });
  for (const name of GLOBALS) assert.equal(name in w, false, name);
  const el = w.document.createElement('div');
  assert.equal('animate' in el, false);
  assert.equal('getAnimations' in el.attachShadow({ mode: 'open' }), false);
  assert.throws(() => new (on().AnimationTimeline)(), { name: 'TypeError' });
});

test('Web Animations: animate plays; ready, then finished, then the finish event (#11)', async () => {
  const w = on();
  const el = element(w);
  const animation = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 30, id: 'fade' });
  assert.ok(animation instanceof w.Animation);
  assert.equal(animation.id, 'fade');
  assert.equal(animation.playState, 'running');
  assert.equal(animation.pending, true);
  assert.equal(animation.startTime, null);
  assert.equal(animation.currentTime, 0);
  assert.equal(animation.effect.target, el);
  assert.equal(animation.timeline, w.document.timeline);
  assert.equal(await animation.ready, animation);
  assert.equal(animation.pending, false);
  assert.equal(typeof animation.startTime, 'number');
  const order = [];
  animation.onfinish = (event) =>
    order.push(['event', event.constructor.name, event.currentTime, typeof event.timelineTime]);
  animation.finished.then(() => order.push(['promise']));
  assert.equal(await animation.finished, animation);
  await new Promise((resolve) => w.requestAnimationFrame(resolve));
  await new Promise((resolve) => w.requestAnimationFrame(resolve));
  assert.deepEqual(order, [['promise'], ['event', 'AnimationPlaybackEvent', 30, 'number']]);
  assert.equal(animation.playState, 'finished');
  assert.equal(animation.currentTime, 30);
  closeFrames(w);
});

test('Web Animations: the timing model (#11)', () => {
  const w = on();
  const timing = { duration: 100, delay: 50, iterations: 2, direction: 'alternate', fill: 'both' };
  const before = heldAt(w, timing, 0);
  assert.equal(before.progress, 0);
  assert.equal(before.currentIteration, 0);
  assert.equal(before.endTime, 250);
  assert.equal(before.activeDuration, 200);
  assert.equal(before.localTime, 0);
  assert.equal(heldAt(w, timing, 75).progress, 0.25);
  const second = heldAt(w, timing, 175);
  assert.equal(second.progress, 0.75);
  assert.equal(second.currentIteration, 1);
  const end = heldAt(w, timing, 250);
  assert.equal(end.progress, 0);
  assert.equal(end.currentIteration, 1);
  const none = heldAt(w, { ...timing, fill: 'none' }, 300);
  assert.equal(none.progress, null);
  assert.equal(none.currentIteration, null);
  // fill 'auto' is 'none' for keyframe effects; duration 'auto' is 0.
  const computed = heldAt(w, {}, 0);
  assert.equal(computed.fill, 'none');
  assert.equal(computed.duration, 0);
  // Easing.
  near(heldAt(w, { duration: 100, easing: 'ease' }, 50).progress, 0.8024033877399112);
  assert.equal(heldAt(w, { duration: 100, easing: 'steps(4)' }, 30).progress, 0.25);
  assert.equal(heldAt(w, { duration: 100, easing: 'steps(4, jump-start)' }, 30).progress, 0.5);
  assert.equal(heldAt(w, { duration: 100, easing: 'steps(4, jump-both)' }, 30).progress, 0.4);
  assert.equal(heldAt(w, { duration: 100, easing: 'steps(5, jump-none)' }, 30).progress, 0.25);
  assert.equal(heldAt(w, { duration: 100, easing: 'linear' }, 30).progress, 0.3);
});

test('Web Animations: timing is checked and serialized (#11)', () => {
  const w = on();
  const el = element(w);
  for (const timing of [
    { duration: -1 },
    { duration: 'fast' },
    { duration: '100' },
    { duration: NaN },
    { iterations: -1 },
    { iterations: NaN },
    { iterationStart: -1 },
    { delay: Infinity },
    { fill: 'sideways' },
    { direction: 'up' },
    { easing: 'bogus' },
    { easing: 'cubic-bezier(2, 0, 0, 1)' },
    { easing: 'steps(0)' },
    { easing: 'steps(1, jump-none)' },
    -5,
  ])
    assert.throws(() => el.animate(null, timing), { name: 'TypeError' }, JSON.stringify(timing));
  const effect = el.animate(null, {
    duration: 10,
    easing: 'cubic-bezier(.1, .2, .3, .4)',
    iterations: Infinity,
  }).effect;
  assert.deepEqual(effect.getTiming(), {
    delay: 0,
    endDelay: 0,
    fill: 'auto',
    iterationStart: 0,
    iterations: Infinity,
    duration: 10,
    direction: 'normal',
    easing: 'cubic-bezier(0.1, 0.2, 0.3, 0.4)',
  });
  assert.equal(el.animate(null, { easing: 'steps(2, end)' }).effect.getTiming().easing, 'steps(2)');
  assert.equal(el.animate(null, { easing: 'steps(2, start)' }).effect.getTiming().easing, 'steps(2, start)');
  assert.equal(el.animate(null, 25).effect.getTiming().duration, 25);
  effect.updateTiming({ duration: 'auto', fill: 'forwards' });
  assert.equal(effect.getTiming().duration, 'auto');
  assert.equal(effect.getTiming().fill, 'forwards');
  // An invalid member leaves the timing as it was.
  assert.throws(() => effect.updateTiming({ delay: 5, duration: -1 }), { name: 'TypeError' });
  assert.equal(effect.getTiming().delay, 0);
});

test('Web Animations: keyframes, in both forms (#11)', () => {
  const w = on();
  const el = element(w);
  const strip = (frames) => frames.map((frame) => ({ ...frame }));
  assert.deepEqual(strip(el.animate({ opacity: ['0', 0.5, 1], color: 'red' }).effect.getKeyframes()), [
    { offset: null, computedOffset: 0, easing: 'linear', composite: 'auto', opacity: '0' },
    { offset: null, computedOffset: 0.5, easing: 'linear', composite: 'auto', opacity: '0.5' },
    { offset: null, computedOffset: 1, easing: 'linear', composite: 'auto', color: 'red', opacity: '1' },
  ]);
  // Offsets apply in order, easings repeat; a single value is at offset 1.
  const indexed = el.animate({ left: ['0px', '5px', '10px'], offset: [0, 0.2], easing: ['ease-in', 'linear'] }).effect;
  assert.deepEqual(
    indexed.getKeyframes().map((frame) => [frame.offset, frame.computedOffset, frame.easing]),
    [
      [0, 0, 'ease-in'],
      [0.2, 0.2, 'linear'],
      [null, 1, 'ease-in'],
    ],
  );
  assert.equal(el.animate({ opacity: 0 }).effect.getKeyframes()[0].computedOffset, 1);
  // The list form: missing offsets spaced between their neighbors;
  // unknown and non-animatable properties dropped; custom properties kept.
  const listed = el.animate([
    { opacity: 0, bogus: 1, transitionDuration: '1s', '--size': '1px' },
    { opacity: 0.2 },
    { opacity: 0.5, offset: 0.8, easing: 'step-end', composite: 'add' },
    { opacity: 1 },
  ]).effect;
  const frames = listed.getKeyframes();
  assert.deepEqual(
    frames.map((frame) => frame.computedOffset),
    [0, 0.4, 0.8, 1],
  );
  assert.deepEqual(Object.keys(frames[0]), ['offset', 'computedOffset', 'easing', 'composite', '--size', 'opacity']);
  assert.equal(frames[2].easing, 'step-end');
  assert.equal(frames[2].composite, 'add');
  // Errors.
  for (const keyframes of [
    [{ offset: 0.5 }, { offset: 0.2 }],
    [{ offset: 2 }],
    [{ easing: 'nope' }],
    [5],
    { opacity: [0, 1], easing: ['linear', 'nope'] },
    [{ composite: 'mix' }],
    'opacity',
  ])
    assert.throws(() => el.animate(keyframes), { name: 'TypeError' }, JSON.stringify(keyframes));
  listed.setKeyframes(null);
  assert.deepEqual(listed.getKeyframes(), []);
});

test('Web Animations: pause, play, finish, cancel, reverse and playback rate (#11)', async () => {
  const w = on();
  const el = element(w);
  const animation = el.animate({ opacity: [0, 1] }, 1000);
  animation.pause();
  assert.equal(animation.playState, 'paused');
  assert.equal(animation.pending, true);
  await animation.ready;
  animation.currentTime = 400;
  assert.equal(animation.currentTime, 400);
  assert.equal(animation.effect.getComputedTiming().progress, 0.4);
  animation.finish();
  assert.equal(animation.playState, 'finished');
  assert.equal(animation.currentTime, 1000);
  // play() after the end rewinds.
  animation.play();
  assert.equal(animation.currentTime, 0);
  animation.reverse();
  assert.equal(animation.playbackRate, 1, 'the rate changes when the play task runs');
  await animation.ready;
  assert.equal(animation.playbackRate, -1);
  // (in the middle, so no rate change below finishes it)
  animation.currentTime = 500;
  animation.playbackRate = 2;
  assert.equal(animation.playbackRate, 2);
  animation.updatePlaybackRate(0.5);
  await animation.ready;
  assert.equal(animation.playbackRate, 0.5);
  // cancel: idle, the finished promise rejected, a cancel event.
  const finished = animation.finished;
  const events = [];
  animation.addEventListener('cancel', (event) => events.push([event.type, event.currentTime]));
  animation.cancel();
  assert.equal(animation.playState, 'idle');
  assert.equal(animation.currentTime, null);
  assert.equal(animation.startTime, null);
  await assert.rejects(finished, { name: 'AbortError' });
  assert.notEqual(animation.finished, finished);
  await new Promise((resolve) => w.requestAnimationFrame(resolve));
  await new Promise((resolve) => w.requestAnimationFrame(resolve));
  assert.deepEqual(events, [['cancel', null]]);
  // Infinite effects cannot finish or play backwards.
  const endless = el.animate(null, { duration: 10, iterations: Infinity });
  assert.throws(() => endless.finish(), { name: 'InvalidStateError' });
  endless.cancel();
  assert.throws(() => endless.reverse(), { name: 'InvalidStateError' });
  assert.equal(endless.playbackRate, 1);
  // A resolved current time cannot be made unresolved.
  assert.throws(() => (el.animate(null, 100).currentTime = null), { name: 'TypeError' });
  closeFrames(w);
});

test('Web Animations: getAnimations of elements, the document and shadow roots (#11)', () => {
  const w = on();
  const parent = element(w);
  const child = parent.appendChild(w.document.createElement('span'));
  const host = element(w);
  const inShadow = host.attachShadow({ mode: 'open' }).appendChild(w.document.createElement('b'));
  const a = parent.animate(null, 1000);
  const b = child.animate(null, 1000);
  const c = inShadow.animate(null, 1000);
  assert.deepEqual(parent.getAnimations(), [a]);
  assert.deepEqual(parent.getAnimations({ subtree: true }), [a, b]);
  assert.deepEqual(w.document.getAnimations(), [a, b]);
  assert.deepEqual(host.shadowRoot.getAnimations(), [c]);
  // A finished animation is not relevant unless it fills forwards; a
  // canceled one is not.
  a.finish();
  b.effect.updateTiming({ fill: 'forwards' });
  b.finish();
  c.cancel();
  assert.deepEqual(w.document.getAnimations(), [b]);
  assert.deepEqual(host.shadowRoot.getAnimations(), []);
  // A paused one is.
  const d = new w.Animation(new w.KeyframeEffect(parent, null, 100));
  assert.deepEqual(parent.getAnimations(), []);
  d.currentTime = 50;
  assert.deepEqual(parent.getAnimations(), [d]);
});

test('Web Animations: the constructors (#11)', () => {
  const w = on();
  const el = element(w);
  const effect = new w.KeyframeEffect(el, { opacity: [0, 1] }, { duration: 100, composite: 'add' });
  assert.equal(effect.composite, 'add');
  const copy = new w.KeyframeEffect(effect);
  assert.notEqual(copy, effect);
  assert.equal(copy.target, el);
  assert.deepEqual(copy.getTiming(), effect.getTiming());
  assert.deepEqual(copy.getKeyframes(), effect.getKeyframes());
  assert.throws(() => new w.KeyframeEffect(5, null), { name: 'TypeError' });
  assert.throws(() => new w.KeyframeEffect(el, null, { composite: 'auto' }), { name: 'TypeError' });
  effect.pseudoElement = '::before';
  assert.equal(effect.pseudoElement, '::before');
  assert.throws(() => (effect.pseudoElement = 'before'), { name: 'SyntaxError' });
  // An effect moves to the animation it is given to.
  const first = new w.Animation(effect);
  const second = new w.Animation(effect, null);
  assert.equal(first.effect, null);
  assert.equal(second.effect, effect);
  assert.equal(second.timeline, null);
  assert.equal(second.playState, 'idle');
  assert.equal(new w.Animation().effect, null);
  // DocumentTimeline: its time is performance.now() less originTime.
  const timeline = new w.DocumentTimeline({ originTime: 100 });
  const now = w.performance.now();
  assert.ok(Math.abs(timeline.currentTime - (now - 100)) < 20);
  assert.ok(Math.abs(w.document.timeline.currentTime - now) < 20);
  assert.equal(w.document.implementation.createHTMLDocument('').timeline.currentTime, null);
  const event = new w.AnimationPlaybackEvent('finish', { currentTime: 5, timelineTime: '7' });
  assert.equal(event.currentTime, 5);
  assert.equal(event.timelineTime, 7);
  assert.equal(new w.AnimationPlaybackEvent('cancel').currentTime, null);
});

test('Web Animations: the per-file reset and a close drop animations and their timer (#11)', async () => {
  const w = createWindow({ modernApis: ['webAnimations'], fastFrames: true });
  snapshotWindow(w);
  const animation = element(w).animate(null, 40);
  let finished = 0;
  animation.onfinish = () => finished++;
  await animation.ready;
  assert.notEqual(w[S].animations.wake, null);
  resetWindow(w);
  assert.equal(w[S].animations, null);
  assert.deepEqual(w.document.getAnimations(), []);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(finished, 0);
  const next = element(w).animate(null, 10000);
  await next.ready;
  assert.notEqual(w[S].animations.wake, null);
  closeFrames(w);
  assert.equal(w[S].animations.wake, null);
});

// --- #420 review ---

const frames = async (w, n = 2) => {
  for (let i = 0; i < n; i++) await new Promise((resolve) => w.requestAnimationFrame(resolve));
};
// A promise's value, or 'pending' if it has not settled within ms.
const within = (promise, ms) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('pending'), ms))]);
// The host's setTimeout and clearTimeout, recorded while fn runs.
async function recordTimers(fn) {
  const { setTimeout: set, clearTimeout: clear } = globalThis;
  const log = { set: [], cleared: [] };
  globalThis.setTimeout = function (callback, delay, ...rest) {
    const handle = set.call(this, callback, Math.min(delay, 2147483647), ...rest);
    log.set.push({ handle, delay });
    return handle;
  };
  globalThis.clearTimeout = function (handle) {
    log.cleared.push(handle);
    return clear.call(this, handle);
  };
  try {
    await fn(log);
  } finally {
    globalThis.setTimeout = set;
    globalThis.clearTimeout = clear;
  }
  return log;
}

test('Web Animations: property-indexed values keep their own spacing (#420 review)', () => {
  const w = on();
  const frames = element(w)
    .animate({ opacity: [0, 0.5, 1], left: ['0px', '1px', '2px', '3px'] })
    .effect.getKeyframes();
  const expected = [0, 1 / 3, 0.5, 2 / 3, 1];
  assert.equal(frames.length, 5);
  frames.forEach((frame, i) => {
    near(frame.computedOffset, expected[i]);
    assert.equal(frame.offset, null);
  });
});

test('Web Animations: explicit offsets space the keyframes between them (#420 review)', () => {
  const w = on();
  const offsets = (keyframes) =>
    element(w)
      .animate(keyframes)
      .effect.getKeyframes()
      .map((frame) => frame.computedOffset);
  offsets({ opacity: [0, 0.5, 1], offset: [0.8] }).forEach((value, i) => near(value, [0.8, 0.9, 1][i]));
  offsets({ opacity: [0, 0.5, 1], offset: [0.75, null, 1] }).forEach((value, i) => near(value, [0.75, 0.875, 1][i]));
});

test('Web Animations: cancel resolves the new ready promise (#420 review)', async () => {
  const w = on();
  const animation = element(w).animate(null, 100);
  const ready = animation.ready;
  animation.cancel();
  await assert.rejects(ready, { name: 'AbortError' });
  assert.equal(await within(animation.ready, 200), animation);
  closeFrames(w);
});

test('Web Animations: an effect given away settles its old animation (#420 review)', async () => {
  const w = on();
  const old = element(w).animate(null, { duration: 10, iterations: Infinity });
  await old.ready;
  const next = new w.Animation(old.effect);
  assert.equal(old.effect, null);
  assert.equal(next.effect.getTiming().iterations, Infinity);
  assert.equal(old.playState, 'finished');
  assert.equal(await within(old.finished, 200), old);
  closeFrames(w);
});

test('Web Animations: a finish queued before a reset is dropped (#420 review)', async () => {
  const w = createWindow({ modernApis: ['webAnimations'], fastFrames: true });
  snapshotWindow(w);
  const animation = w.document.body.animate(null, { duration: 100, fill: 'forwards' });
  await animation.ready;
  let finished = 0;
  animation.onfinish = () => finished++;
  animation.startTime = w.document.timeline.currentTime - 200;
  resetWindow(w);
  await frames(w);
  assert.equal(finished, 0);
  assert.deepEqual(w.document.getAnimations(), []);
});

test('Web Animations: a reset in a finish listener stops the events of that update (#420 review)', async () => {
  const w = createWindow({ modernApis: ['webAnimations'], fastFrames: true });
  snapshotWindow(w);
  const first = element(w).animate(null, 10);
  const second = element(w).animate(null, 10);
  let calls = 0;
  first.onfinish = () => resetWindow(w);
  second.onfinish = () => calls++;
  first.finish();
  second.finish();
  // (a timer: the reset drops the frame callbacks pending)
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(calls, 0);
});

test('Web Animations: an animation past its end is due at once, not dropped from the wake (#420 review)', async () => {
  const w = on();
  const short = element(w).animate(null, 20);
  const long = element(w).animate(null, 5000);
  await Promise.all([short.ready, long.ready]);
  const until = performance.now() + 40;
  while (performance.now() < until);
  // (an update in the same turn, with no frame of its own)
  long.playbackRate = 1;
  assert.equal(await within(short.finished, 300), short);
  closeFrames(w);
});

test('Web Animations: a timeline given to a pending animation starts it (#420 review)', async () => {
  const w = on();
  const animation = element(w).animate(null, { duration: 100, timeline: null });
  await frames(w);
  assert.equal(animation.pending, true);
  animation.timeline = w.document.timeline;
  assert.equal(await within(animation.ready, 300), animation);
  closeFrames(w);
});

test('Web Animations: a running animation keeps its start time on a new timeline (#420 review)', async () => {
  const w = on();
  const animation = element(w).animate(null, 10000);
  await animation.ready;
  const start = animation.startTime;
  animation.timeline = new w.DocumentTimeline();
  assert.equal(animation.startTime, start);
  assert.equal(animation.playState, 'running');
  assert.equal(animation.pending, false);
  closeFrames(w);
});

test('Web Animations: one wake scan per update, a clamped delay, and close and discard clear the timer (#420 review)', async () => {
  await recordTimers(async (log) => {
    const w = on();
    const el = element(w);
    const animations = [];
    for (let i = 0; i < 40; i++) animations.push(el.animate(null, 10000 + i));
    await Promise.all(animations.map((a) => a.ready));
    // (the update that ran the 40 play tasks armed the wake once)
    const wakes = log.set.filter((entry) => entry.delay > 1000);
    assert.ok(wakes.length <= 2, `${wakes.length} wake timers set`);
    const handle = w[S].animations.wake;
    assert.ok(handle !== null);
    closeFrames(w);
    assert.ok(log.cleared.includes(handle));
    // A delay past the timer maximum is clamped.
    const far = on();
    await element(far).animate(null, 3e9).ready;
    assert.equal(log.set.at(-1).delay, 2147483647);
    closeFrames(far);
    // A removed iframe's window drops its animations and timer.
    const host = on();
    const iframe = host.document.body.appendChild(host.document.createElement('iframe'));
    const inner = iframe.contentWindow;
    await inner.document.body.animate(null, 10000).ready;
    const innerWake = inner[S].animations.wake;
    iframe.remove();
    assert.equal(inner[S].animations, null);
    assert.ok(log.cleared.includes(innerWake));
    closeFrames(host);
  });
});
