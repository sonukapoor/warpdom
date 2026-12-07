// Web Animations (web-animations-1), behind the modernApis option (#11):
// Element.animate and getAnimations, Document.timeline and getAnimations,
// and the Animation, KeyframeEffect, DocumentTimeline and
// AnimationPlaybackEvent interfaces. The timing model (phases, progress,
// iterations, easing) and the animation model (play states, pending play
// and pause tasks, the finished and ready promises, finish and cancel
// events) are written from the specification. Effects are not applied:
// warpdom does not render, so computed styles do not change while an
// animation runs (docs/modern-apis.md).
//
// Time: a document timeline's current time is the window's
// performance.now(). Pending tasks run, finished states are updated and
// animation events are dispatched in the rendering update, on the beat of
// requestAnimationFrame (window-features.js runFrame calls
// hooks.animations): a frame is requested when there is work for it, and a
// running animation with a finite end wakes the window when it is due to
// finish, so nothing beats while animations only run.
import { S, state, hooks, tooFewArguments, domError, ELEMENT_NODE } from './internal.js';
import { dispatch, eventConstruct, fieldGetters, reportError } from './events.js';
import { requestRendering, windowNow } from './window-features.js';
import { handlerMembers } from './event-handlers.js';
import { STYLE_ACCESSORS } from './css-properties.js';

// --- Easing (CSS Easing Functions 1) ---------------------------------------------------------

const KEYWORD_EASINGS = {
  __proto__: null,
  linear: 'linear',
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
  'step-start': [1, 'jump-start'],
  'step-end': [1, 'jump-end'],
};
const STEP_POSITIONS = new Set(['jump-start', 'jump-end', 'jump-none', 'jump-both', 'start', 'end']);
const STEP_ALIASES = { __proto__: null, start: 'jump-start', end: 'jump-end' };
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const INTEGER = /^[+-]?\d+$/;
const easings = new Map();

// An easing string to { text (serialized), fn(progress, before) }, or null
// when it is not a valid <easing-function>.
function parseEasing(input) {
  const cached = easings.get(input);
  if (cached !== undefined) return cached;
  const result = readEasing(input.trim().toLowerCase());
  if (easings.size < 256) easings.set(input, result);
  return result;
}

function readEasing(text) {
  const keyword = KEYWORD_EASINGS[text];
  if (keyword === 'linear') return { text, fn: linear };
  if (keyword !== undefined)
    return keyword.length === 4 ? { text, fn: cubicBezier(...keyword) } : { text, fn: steps(keyword[0], keyword[1]) };
  const call = /^(cubic-bezier|steps)\(([^()]*)\)$/.exec(text);
  if (call === null) return null;
  const args = call[2].split(',').map((arg) => arg.trim());
  if (call[1] === 'cubic-bezier') {
    if (args.length !== 4 || !args.every((arg) => NUMBER.test(arg))) return null;
    const [x1, y1, x2, y2] = args.map(Number);
    if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null;
    return { text: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`, fn: cubicBezier(x1, y1, x2, y2) };
  }
  if (args.length > 2 || !INTEGER.test(args[0])) return null;
  const count = Number(args[0]);
  const position = args.length === 2 ? args[1] : 'end';
  if (!STEP_POSITIONS.has(position)) return null;
  if (count < (position === 'jump-none' ? 2 : 1)) return null;
  const jump = STEP_ALIASES[position] ?? position;
  // (the default position is left out: steps(2, end) is steps(2))
  const serialized = jump === 'jump-end' ? `steps(${count})` : `steps(${count}, ${args[1]})`;
  return { text: serialized, fn: steps(count, jump) };
}

const linear = (x) => x;

// cubic-bezier: x(t) solved for t by Newton's method, bisection as the
// fallback; outside [0, 1] the curve continues along its end tangents.
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  const solve = (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-7) return t;
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    while (lo < hi) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-7) return t;
      if (x > value) lo = t;
      else hi = t;
      if (hi - lo < 1e-7) break;
      t = (lo + hi) / 2;
    }
    return t;
  };
  return (x) => {
    if (x < 0) {
      if (x1 > 0) return (y1 / x1) * x;
      if (y1 === 0 && x2 > 0) return (y2 / x2) * x;
      return 0;
    }
    if (x > 1) {
      if (x2 < 1) return 1 + ((y2 - 1) / (x2 - 1)) * (x - 1);
      if (y2 === 1 && x1 < 1) return 1 + ((y1 - 1) / (x1 - 1)) * (x - 1);
      return 1;
    }
    if (x === 0 || x === 1) return x;
    return sampleY(solve(x));
  };
}

// steps(): the before flag is set in the before phase, where a jump at
// the start has not happened yet.
function steps(count, position) {
  return (x, before) => {
    let step = Math.floor(x * count);
    if (position === 'jump-start' || position === 'jump-both') step += 1;
    if (before && (x * count) % 1 === 0) step -= 1;
    if (x >= 0 && step < 0) step = 0;
    let jumps = count;
    if (position === 'jump-none') jumps = count - 1;
    else if (position === 'jump-both') jumps = count + 1;
    if (x <= 1 && step > jumps) step = jumps;
    return step / jumps;
  };
}

// --- Timing (EffectTiming) -------------------------------------------------------------------

const FILLS = new Set(['none', 'forwards', 'backwards', 'both', 'auto']);
const DIRECTIONS = new Set(['normal', 'reverse', 'alternate', 'alternate-reverse']);
const COMPOSITES = new Set(['replace', 'add', 'accumulate']);
const KEYFRAME_COMPOSITES = new Set(['replace', 'add', 'accumulate', 'auto']);
const LINEAR = { text: 'linear', fn: linear };

const defaultTiming = () => ({
  delay: 0,
  endDelay: 0,
  fill: 'auto',
  iterationStart: 0,
  iterations: 1,
  duration: 'auto',
  direction: 'normal',
  easing: LINEAR,
});

function enumValue(where, dictionary, member, value, values, type) {
  const text = String(value);
  if (!values.has(text))
    throw new TypeError(
      `Failed to ${where}: Failed to read the '${member}' property from '${dictionary}': The provided value '${text}' is not a valid enum value of type ${type}.`,
    );
  return text;
}

function finiteDouble(where, dictionary, member, value) {
  const number = Number(value);
  if (!Number.isFinite(number))
    throw new TypeError(
      `Failed to ${where}: Failed to read the '${member}' property from '${dictionary}': The provided double value is non-finite.`,
    );
  return number;
}

// The members of an (Optional)EffectTiming dictionary that are present,
// converted and checked (web-animations-1, "updating the timing of an
// animation effect"): read in lexicographic order, then validated.
function readTiming(where, dictionary, input) {
  const changes = {};
  if (input === undefined || input === null) return changes;
  if (typeof input !== 'object' && typeof input !== 'function')
    throw new TypeError(`Failed to ${where}: The provided value is not of type '${dictionary}'.`);
  let value = input.delay;
  if (value !== undefined) changes.delay = finiteDouble(where, dictionary, 'delay', value);
  value = input.direction;
  if (value !== undefined)
    changes.direction = enumValue(where, dictionary, 'direction', value, DIRECTIONS, 'PlaybackDirection');
  value = input.duration;
  // ((unrestricted double or DOMString): a number, else a string, which
  // must be 'auto')
  if (value !== undefined) {
    if (typeof value === 'number') changes.duration = value;
    else if (String(value) === 'auto') changes.duration = 'auto';
    else throw new TypeError(`Failed to ${where}: duration must be non-negative or auto.`);
  }
  value = input.easing;
  if (value !== undefined) changes.easing = String(value);
  value = input.endDelay;
  if (value !== undefined) changes.endDelay = finiteDouble(where, dictionary, 'endDelay', value);
  value = input.fill;
  if (value !== undefined) changes.fill = enumValue(where, dictionary, 'fill', value, FILLS, 'FillMode');
  value = input.iterationStart;
  if (value !== undefined) changes.iterationStart = finiteDouble(where, dictionary, 'iterationStart', value);
  value = input.iterations;
  if (value !== undefined) changes.iterations = Number(value);
  // Validation (the spec's TypeErrors).
  if (changes.iterationStart !== undefined && changes.iterationStart < 0)
    throw new TypeError(`Failed to ${where}: iterationStart must be non-negative.`);
  if (changes.iterations !== undefined && (Number.isNaN(changes.iterations) || changes.iterations < 0))
    throw new TypeError(`Failed to ${where}: iterationCount must be non-negative.`);
  if (changes.duration !== undefined && changes.duration !== 'auto') {
    if (Number.isNaN(changes.duration) || changes.duration < 0)
      throw new TypeError(`Failed to ${where}: duration must be non-negative or auto.`);
  }
  if (changes.easing !== undefined) {
    const easing = parseEasing(changes.easing);
    if (easing === null) throw new TypeError(`Failed to ${where}: '${changes.easing}' is not a valid value for easing`);
    changes.easing = easing;
  }
  return changes;
}

// The effect's timing as getTiming() returns it.
const timingDictionary = (t) => ({
  delay: t.delay,
  endDelay: t.endDelay,
  fill: t.fill,
  iterationStart: t.iterationStart,
  iterations: t.iterations,
  duration: t.duration,
  direction: t.direction,
  easing: t.easing.text,
});

const iterationDuration = (t) => (t.duration === 'auto' ? 0 : t.duration);
function activeDuration(t) {
  const d = iterationDuration(t);
  return d === 0 || t.iterations === 0 ? 0 : d * t.iterations;
}
const effectEndTime = (t) => Math.max(t.delay + activeDuration(t) + t.endDelay, 0);

// Calculations of web-animations-1 section 4.8 for an effect at its
// animation's current time: the phase, the active time, the iteration and
// the transformed progress.
function computeTiming(effect) {
  const es = effect[S];
  const t = es.timing;
  const animation = es.animation;
  const localTime = animation === null ? null : currentTime(animation);
  const active = activeDuration(t);
  const end = effectEndTime(t);
  const result = { localTime, phase: 'idle', activeTime: null, progress: null, currentIteration: null, active, end };
  if (localTime === null) return result;
  const backwards = animation[S].playbackRate < 0;
  const beforeActive = Math.max(Math.min(t.delay, end), 0);
  const activeAfter = Math.max(Math.min(t.delay + active, end), 0);
  let phase = 'active';
  if (localTime < beforeActive || (backwards && localTime === beforeActive)) phase = 'before';
  else if (localTime > activeAfter || (!backwards && localTime === activeAfter)) phase = 'after';
  result.phase = phase;
  const fill = t.fill === 'auto' ? 'none' : t.fill;
  let activeTime = null;
  if (phase === 'before') {
    if (fill === 'backwards' || fill === 'both') activeTime = Math.max(localTime - t.delay, 0);
  } else if (phase === 'active') activeTime = localTime - t.delay;
  else if (fill === 'forwards' || fill === 'both') activeTime = Math.max(Math.min(localTime - t.delay, active), 0);
  result.activeTime = activeTime;
  if (activeTime === null) return result;
  const duration = iterationDuration(t);
  let overall;
  if (duration === 0) overall = phase === 'before' ? t.iterationStart : t.iterationStart + t.iterations;
  else overall = t.iterationStart + activeTime / duration;
  let simple = overall === Infinity ? t.iterationStart % 1 : overall % 1;
  if (simple === 0 && (phase === 'active' || phase === 'after') && activeTime === active && t.iterations !== 0)
    simple = 1;
  let iteration;
  if (phase === 'after' && t.iterations === Infinity) iteration = Infinity;
  else if (simple === 1) iteration = Math.floor(overall) - 1;
  else iteration = Math.floor(overall);
  result.currentIteration = iteration;
  let forwards = true;
  if (t.direction === 'reverse') forwards = false;
  else if (t.direction !== 'normal') {
    let d = iteration;
    if (t.direction === 'alternate-reverse') d += 1;
    forwards = d === Infinity || d % 2 === 0;
  }
  const directed = forwards ? simple : 1 - simple;
  const before = (phase === 'before' && !backwards) || (phase === 'after' && backwards);
  result.progress = t.easing.fn(directed, before);
  return result;
}

// --- Keyframes (web-animations-1, "processing a keyframes argument") -------------------------

// Animatable properties by their IDL names: CSSStyleProperties' camelCase
// accessors (cssFloat for float, cssOffset for offset: offset is the
// keyframe's own member); animation-* and transition-* are not
// animatable. Custom properties (--x) too.
let animatable = null;
function animatableNames() {
  if (animatable === null) {
    animatable = new Set(['cssOffset']);
    for (const name of STYLE_ACCESSORS)
      if (!name.includes('-') && !/^(?:[wW]ebkit)?(?:[aA]nimation|[tT]ransition)/.test(name)) animatable.add(name);
    animatable.delete('offset');
    animatable.delete('float');
  }
  return animatable;
}
const isAnimatable = (name) => name.startsWith('--') || animatableNames().has(name);

// (own enumerable properties, in code unit order)
const propertyNames = (object) => Object.keys(object).filter(isAnimatable).sort();

const keyframesError = (where, message) => new TypeError(`Failed to ${where}: ${message}`);

function offsetValue(where, value) {
  if (value === undefined || value === null) return null;
  const number = Number(value);
  if (!Number.isFinite(number))
    throw keyframesError(where, "Failed to read the 'offset' property: The provided double value is non-finite.");
  return number;
}

// Keyframes: [{ offset, easing (parsed), composite, values: Map }].
function processKeyframes(where, input) {
  if (input === undefined || input === null) return [];
  if (typeof input !== 'object' && typeof input !== 'function')
    throw keyframesError(where, 'The provided value is not of type (sequence<object> or object).');
  const iterator = input[Symbol.iterator];
  const frames =
    iterator === undefined || iterator === null
      ? propertyIndexedKeyframes(where, input)
      : keyframeList(where, input, iterator);
  // Offsets: each null or in [0, 1], and in ascending order.
  let previous = -Infinity;
  for (const frame of frames) {
    if (frame.offset === null) continue;
    if (frame.offset < 0 || frame.offset > 1)
      throw keyframesError(where, 'Offsets must be null or in the range [0,1].');
    if (frame.offset < previous) throw keyframesError(where, 'Offsets must be monotonically non-decreasing.');
    previous = frame.offset;
  }
  for (const frame of frames) {
    const easing = parseEasing(frame.easing);
    if (easing === null) throw keyframesError(where, `'${frame.easing}' is not a valid value for easing`);
    frame.easing = easing;
  }
  return frames;
}

function keyframeList(where, input, iterator) {
  if (typeof iterator !== 'function')
    throw keyframesError(where, 'The object must have a callable @@iterator property.');
  const frames = [];
  for (const item of { [Symbol.iterator]: () => iterator.call(input) }) {
    if (item !== undefined && item !== null && typeof item !== 'object' && typeof item !== 'function')
      throw keyframesError(where, 'Keyframes must be objects.');
    const frame = item ?? {};
    // (BaseKeyframe's members in lexicographic order, then the properties)
    const composite = frame.composite;
    const easing = frame.easing;
    const offset = frame.offset;
    const result = {
      offset: offsetValue(where, offset),
      easing: easing === undefined ? 'linear' : String(easing),
      composite:
        composite === undefined
          ? 'auto'
          : enumValue(where, 'BaseKeyframe', 'composite', composite, KEYFRAME_COMPOSITES, 'CompositeOperationOrAuto'),
      values: new Map(),
    };
    for (const name of propertyNames(frame)) result.values.set(name, String(frame[name]));
    frames.push(result);
  }
  return frames;
}

const asList = (value) =>
  value !== null && typeof value === 'object' && typeof value[Symbol.iterator] === 'function' ? [...value] : [value];

// The property-indexed form: { opacity: [0, 1], offset: [0, 1], easing }:
// a keyframe per computed offset of each property's values, merged.
function propertyIndexedKeyframes(where, input) {
  const byOffset = new Map();
  for (const name of propertyNames(input)) {
    const values = asList(input[name]).map(String);
    values.forEach((value, i) => {
      const computed = values.length === 1 ? 1 : i / (values.length - 1);
      let frame = byOffset.get(computed);
      if (frame === undefined) {
        frame = { offset: null, easing: 'linear', composite: 'auto', values: new Map(), computed };
        byOffset.set(computed, frame);
      }
      frame.values.set(name, value);
    });
  }
  const frames = [...byOffset.values()].sort((a, b) => a.computed - b.computed);
  const offsets = input.offset === undefined ? [] : asList(input.offset).map((value) => offsetValue(where, value));
  const easingInput = input.easing;
  const easingList = easingInput === undefined ? [] : asList(easingInput).map(String);
  const compositeInput = input.composite;
  const composites =
    compositeInput === undefined
      ? []
      : asList(compositeInput).map((value) =>
          enumValue(
            where,
            'BasePropertyIndexedKeyframe',
            'composite',
            value,
            KEYFRAME_COMPOSITES,
            'CompositeOperationOrAuto',
          ),
        );
  // Offsets apply in order; easings and composites repeat when fewer (the
  // extra easings are still checked).
  for (let i = 0; i < frames.length && i < offsets.length; i++) frames[i].offset = offsets[i];
  for (const easing of easingList.slice(frames.length))
    if (parseEasing(easing) === null) throw keyframesError(where, `'${easing}' is not a valid value for easing`);
  if (easingList.length > 0) frames.forEach((frame, i) => (frame.easing = easingList[i % easingList.length]));
  if (composites.length > 0) frames.forEach((frame, i) => (frame.composite = composites[i % composites.length]));
  return frames;
}

// Computed offsets: a keyframe's offset, else the one its property's
// values gave it (the property-indexed form spaces each property's values
// on its own: three opacities at 0, 1/2, 1 and four lefts at 0, 1/3, 2/3,
// 1; #420 review), used only when no keyframe has an explicit offset, so
// explicit offsets stay anchors and the rest space evenly between them
// (#420 review); missing first and last are 0 and 1 (1 for a single
// keyframe), others spaced evenly between their neighbors with offsets.
function computedOffsets(frames) {
  const explicit = frames.some((frame) => frame.offset !== null);
  const offsets = frames.map((frame) => (explicit ? frame.offset : (frame.computed ?? null)));
  const n = offsets.length;
  if (n === 0) return offsets;
  if (n === 1) {
    if (offsets[0] === null) offsets[0] = 1;
    return offsets;
  }
  if (offsets[0] === null) offsets[0] = 0;
  if (offsets[n - 1] === null) offsets[n - 1] = 1;
  let start = 0;
  for (let i = 1; i < n; i++) {
    if (offsets[i] === null) continue;
    for (let j = start + 1; j < i; j++)
      offsets[j] = offsets[start] + ((offsets[i] - offsets[start]) * (j - start)) / (i - start);
    start = i;
  }
  return offsets;
}

// --- Timelines ---------------------------------------------------------------------------------

function timelineTime(timeline) {
  if (timeline === null) return null;
  const s = timeline[S];
  const doc = s.doc;
  if (doc[S].noView) return null;
  return windowNow(s.window) - s.originTime;
}

function newTimeline(window, doc, originTime) {
  const timeline = Object.create(window[S].protos.DocumentTimeline);
  timeline[S] = { window, doc, originTime };
  return timeline;
}

// The document's default timeline (one per document, made when asked for).
function documentTimeline(doc) {
  const ds = doc[S];
  return (ds.timeline ??= newTimeline(ds.window, doc, 0));
}

// --- Animations ----------------------------------------------------------------------------------

// The window's animations, in the order made (the composite order of
// script animations; kept until the per-file reset, getAnimations picks
// the relevant ones), and its animation events waiting for the next
// rendering update.
const animationsOf = (ws) =>
  (ws.animations ??= { list: new Set(), events: [], wake: null, clear: null, updating: false });
let animationSequence = 0;

const endTime = (animation) => {
  const effect = animation[S].effect;
  return effect === null ? 0 : effectEndTime(effect[S].timing);
};

function currentTime(animation) {
  const s = animation[S];
  if (s.holdTime !== null) return s.holdTime;
  const time = timelineTime(s.timeline);
  if (time === null || s.startTime === null) return null;
  return (time - s.startTime) * s.playbackRate;
}

function playState(animation) {
  const s = animation[S];
  const current = currentTime(animation);
  if (current === null && s.startTime === null && s.pendingTask === null) return 'idle';
  if (s.pendingTask === 'pause' || (s.startTime === null && s.pendingTask !== 'play')) return 'paused';
  if (current !== null) {
    if ((s.playbackRate > 0 && current >= endTime(animation)) || (s.playbackRate < 0 && current <= 0))
      return 'finished';
  }
  return 'running';
}

const timelineActive = (s) => timelineTime(s.timeline) !== null;

function newPromise(s, key) {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  s[key] = { promise, resolve, reject, settled: false };
}
function resolvePromise(s, key, value) {
  const p = s[key];
  if (p.settled) return;
  p.settled = true;
  p.resolve(value);
}
// A rejected promise nobody waits for is not an unhandled rejection
// (marked as handled, as the spec says).
function rejectPromise(s, key, error) {
  const p = s[key];
  if (p.settled) return;
  p.settled = true;
  p.promise.catch(() => {});
  p.reject(error);
}

function applyPendingRate(s) {
  if (s.pendingRate === null) return;
  s.playbackRate = s.pendingRate;
  s.pendingRate = null;
}

// Work for the next rendering update: a pending task, or an event.
function needFrame(s) {
  const ws = s.window[S];
  animationsOf(ws).list.add(s.self);
  ws.animationFrameDue = true;
  hooks.animations = updateAnimations;
  requestRendering(s.window);
}

function silentlySetCurrentTime(animation, seek) {
  const s = animation[S];
  if (seek === null) {
    if (currentTime(animation) !== null)
      throw new TypeError(
        "Failed to set the 'currentTime' property on 'Animation': currentTime may not be changed from resolved to unresolved",
      );
    return;
  }
  const time = timelineTime(s.timeline);
  if (s.holdTime !== null || s.startTime === null || time === null || s.playbackRate === 0) s.holdTime = seek;
  else s.startTime = time - seek / s.playbackRate;
  if (time === null) s.startTime = null;
  s.previousCurrentTime = null;
}

function setCurrentTime(animation, seek) {
  const s = animation[S];
  silentlySetCurrentTime(animation, seek);
  if (s.pendingTask === 'pause') {
    s.holdTime = seek;
    applyPendingRate(s);
    s.startTime = null;
    s.pendingTask = null;
    resolvePromise(s, 'ready', animation);
  }
  updateFinishedState(animation, true, false);
}

function setStartTime(animation, start) {
  const s = animation[S];
  const time = timelineTime(s.timeline);
  if (time === null && start !== null) s.holdTime = null;
  const previous = currentTime(animation);
  applyPendingRate(s);
  s.startTime = start;
  if (start !== null) {
    if (s.playbackRate !== 0) s.holdTime = null;
  } else s.holdTime = previous;
  if (s.pendingTask !== null) {
    s.pendingTask = null;
    resolvePromise(s, 'ready', animation);
  }
  updateFinishedState(animation, true, false);
}

function play(animation, autoRewind) {
  const s = animation[S];
  const abortedPause = s.pendingTask === 'pause';
  let hasPendingReady = false;
  let seek = null;
  const rate = s.pendingRate ?? s.playbackRate;
  const current = currentTime(animation);
  const end = endTime(animation);
  if (autoRewind) {
    if (rate >= 0 && (current === null || current < 0 || current >= end)) seek = 0;
    else if (rate < 0 && (current === null || current <= 0 || current > end)) {
      if (end === Infinity)
        throw domError(
          "Failed to execute 'play' on 'Animation': Cannot play reversed Animation with infinite target effect end.",
          'InvalidStateError',
        );
      seek = end;
    }
  }
  if (seek === null && rate === 0 && current === null) seek = 0;
  if (seek !== null) {
    s.holdTime = seek;
    s.startTime = null;
  }
  if (s.pendingTask !== null) {
    s.pendingTask = null;
    hasPendingReady = true;
  }
  if (s.holdTime === null && seek === null && !abortedPause && s.pendingRate === null) return;
  if (s.holdTime !== null) s.startTime = null;
  if (!hasPendingReady) newPromise(s, 'ready');
  s.pendingTask = 'play';
  needFrame(s);
  updateFinishedState(animation, false, false);
}

function pause(animation) {
  const s = animation[S];
  if (s.pendingTask === 'pause' || playState(animation) === 'paused') return;
  let seek = null;
  if (currentTime(animation) === null) {
    if (s.playbackRate >= 0) seek = 0;
    else {
      const end = endTime(animation);
      if (end === Infinity)
        throw domError(
          "Failed to execute 'pause' on 'Animation': Cannot pause, Animation has infinite target effect end.",
          'InvalidStateError',
        );
      seek = end;
    }
  }
  if (seek !== null) s.holdTime = seek;
  if (s.pendingTask === 'play') s.pendingTask = null;
  else newPromise(s, 'ready');
  s.pendingTask = 'pause';
  needFrame(s);
  updateFinishedState(animation, false, false);
}

// The pending play or pause task, run at the ready time (the timeline's
// time at the rendering update).
function runPendingTask(animation) {
  const s = animation[S];
  const ready = timelineTime(s.timeline);
  if (ready === null) return;
  const task = s.pendingTask;
  s.pendingTask = null;
  if (task === 'play') {
    if (s.holdTime !== null) {
      applyPendingRate(s);
      s.startTime = s.playbackRate === 0 ? ready : ready - s.holdTime / s.playbackRate;
      if (s.playbackRate !== 0) s.holdTime = null;
    } else if (s.startTime !== null && s.pendingRate !== null) {
      const match = (ready - s.startTime) * s.playbackRate;
      applyPendingRate(s);
      if (s.playbackRate === 0) s.holdTime = match;
      else s.startTime = ready - match / s.playbackRate;
    }
  } else {
    if (s.startTime !== null && s.holdTime === null) s.holdTime = (ready - s.startTime) * s.playbackRate;
    applyPendingRate(s);
    s.startTime = null;
  }
  resolvePromise(s, 'ready', animation);
  updateFinishedState(animation, false, false);
}

function updateFinishedState(animation, didSeek, synchronously) {
  const s = animation[S];
  const time = timelineTime(s.timeline);
  let unconstrained;
  if (didSeek) unconstrained = currentTime(animation);
  else if (time === null || s.startTime === null) unconstrained = s.holdTime;
  else unconstrained = (time - s.startTime) * s.playbackRate;
  if (unconstrained !== null && s.startTime !== null && s.pendingTask === null) {
    const end = endTime(animation);
    if (s.playbackRate > 0 && unconstrained >= end) {
      if (didSeek) s.holdTime = unconstrained;
      else s.holdTime = s.previousCurrentTime !== null && s.previousCurrentTime > end ? s.previousCurrentTime : end;
    } else if (s.playbackRate < 0 && unconstrained <= 0) {
      if (didSeek) s.holdTime = unconstrained;
      else s.holdTime = s.previousCurrentTime !== null && s.previousCurrentTime < 0 ? s.previousCurrentTime : 0;
    } else if (s.playbackRate !== 0 && time !== null) {
      if (didSeek && s.holdTime !== null) s.startTime = time - s.holdTime / s.playbackRate;
      s.holdTime = null;
    }
  }
  s.previousCurrentTime = currentTime(animation);
  const finished = playState(animation) === 'finished';
  if (finished && !s.finished.settled) {
    if (synchronously) {
      s.notifyQueued = false;
      finishNotification(animation);
    } else if (!s.notifyQueued) {
      s.notifyQueued = true;
      // (a per-file reset before the microtask drops it: the window's
      // animations record is not the one it was queued with; #420 review)
      const record = animationsOf(s.window[S]);
      queueMicrotask(() => {
        if (!s.notifyQueued) return;
        s.notifyQueued = false;
        if (s.window[S].animations === record) finishNotification(animation);
      });
    }
  }
  if (!finished && s.finished.settled) newPromise(s, 'finished');
  // (the rendering update scans for the next wake once, at its end)
  const record = s.window[S].animations;
  if (record === null || !record.updating) scheduleWake(s.window);
}

function finishNotification(animation) {
  const s = animation[S];
  if (playState(animation) !== 'finished') return;
  resolvePromise(s, 'finished', animation);
  queueAnimationEvent(animation, 'finish', currentTime(animation), timelineTime(s.timeline));
}

function queueAnimationEvent(animation, type, current, time) {
  const s = animation[S];
  animationsOf(s.window[S]).events.push({
    animation,
    type,
    currentTime: current,
    timelineTime: time,
    order: animationSequence++,
  });
  needFrame(s);
}

function resetPendingTasks(animation) {
  const s = animation[S];
  if (s.pendingTask === null) return;
  s.pendingTask = null;
  applyPendingRate(s);
  rejectPromise(s, 'ready', domError('The user aborted a request.', 'AbortError'));
  // (the new ready promise is a resolved one; #420 review)
  newPromise(s, 'ready');
  resolvePromise(s, 'ready', animation);
}

function cancel(animation) {
  const s = animation[S];
  if (playState(animation) !== 'idle') {
    resetPendingTasks(animation);
    rejectPromise(s, 'finished', domError('The user aborted a request.', 'AbortError'));
    newPromise(s, 'finished');
    queueAnimationEvent(animation, 'cancel', null, timelineTime(s.timeline));
  }
  s.holdTime = null;
  s.startTime = null;
}

function finish(animation) {
  const s = animation[S];
  const rate = s.pendingRate ?? s.playbackRate;
  const end = endTime(animation);
  if (rate === 0)
    throw domError(
      "Failed to execute 'finish' on 'Animation': Cannot finish Animation with a playbackRate of 0.",
      'InvalidStateError',
    );
  if (rate > 0 && end === Infinity)
    throw domError(
      "Failed to execute 'finish' on 'Animation': Cannot finish Animation with an infinite target effect end.",
      'InvalidStateError',
    );
  applyPendingRate(s);
  const limit = s.playbackRate > 0 ? end : 0;
  silentlySetCurrentTime(animation, limit);
  const time = timelineTime(s.timeline);
  if (s.startTime === null && time !== null) s.startTime = time - limit / s.playbackRate;
  if (s.pendingTask === 'pause' && s.startTime !== null) {
    s.holdTime = null;
    s.pendingTask = null;
    resolvePromise(s, 'ready', animation);
  }
  if (s.pendingTask === 'play' && s.startTime !== null) {
    s.pendingTask = null;
    resolvePromise(s, 'ready', animation);
  }
  updateFinishedState(animation, true, true);
}

function updatePlaybackRate(animation, rate) {
  const s = animation[S];
  const previous = playState(animation);
  s.pendingRate = rate;
  if (s.pendingTask !== null) return;
  if (previous === 'idle' || previous === 'paused' || currentTime(animation) === null) applyPendingRate(s);
  else if (previous === 'finished') {
    const time = timelineTime(s.timeline);
    const unconstrained = time === null ? null : (time - s.startTime) * s.playbackRate;
    s.startTime = rate === 0 || unconstrained === null ? time : time - unconstrained / rate;
    applyPendingRate(s);
    updateFinishedState(animation, false, false);
  } else play(animation, false);
}

function setPlaybackRate(animation, rate) {
  const s = animation[S];
  s.pendingRate = null;
  const previous = currentTime(animation);
  s.playbackRate = rate;
  if (previous !== null) setCurrentTime(animation, previous);
}

function setEffect(animation, effect) {
  const s = animation[S];
  if (effect === s.effect) return;
  if (effect !== null) {
    // (its old animation loses it, and updates its finished state; #420
    // review)
    const previous = effect[S].animation;
    if (previous !== null) setEffect(previous, null);
    effect[S].animation = animation;
  }
  if (s.effect !== null) s.effect[S].animation = null;
  s.effect = effect;
  updateFinishedState(animation, false, false);
}

// The rendering update's "update animations and send events": pending
// tasks run, finished states are updated, then the queued events are
// dispatched in time order.
function updateAnimations(window) {
  const ws = window[S];
  const record = ws.animations;
  if (record === undefined || record === null) return false;
  ws.animationFrameDue = false;
  // (the list is a Set: animations made by the steps below are visited too)
  record.updating = true;
  try {
    for (const animation of record.list) {
      if (animation[S].pendingTask !== null) runPendingTask(animation);
      else updateFinishedState(animation, false, false);
    }
  } finally {
    record.updating = false;
  }
  scheduleWake(window);
  if (record.events.length > 0) {
    const events = record.events.sort((a, b) => {
      const at = a.timelineTime ?? -Infinity;
      const bt = b.timelineTime ?? -Infinity;
      return at === bt ? a.order - b.order : at - bt;
    });
    record.events = [];
    const AnimationPlaybackEvent = ws.interfaceObject('AnimationPlaybackEvent');
    for (const e of events) {
      // (a listener that reset the window ends the batch; #420 review)
      if (ws.animations !== record) break;
      try {
        dispatch(
          e.animation,
          new AnimationPlaybackEvent(e.type, { currentTime: e.currentTime, timelineTime: e.timelineTime }),
        );
      } catch (error) {
        reportError(window, error);
      }
    }
  }
  return ws.animationFrameDue === true;
}

const MAX_DELAY = 2147483647;

// A running animation's natural finish: a timer on the realm's global
// (as the frames' beat is) wakes the window when the earliest one is due.
function scheduleWake(window) {
  const ws = window[S];
  const record = ws.animations;
  if (record === undefined || record === null) return;
  let due = Infinity;
  for (const animation of record.list) {
    const s = animation[S];
    if (s.pendingTask !== null || s.startTime === null || s.playbackRate === 0) continue;
    const current = currentTime(animation);
    if (current === null) continue;
    const play = playState(animation);
    // (one past its end whose finish is not yet processed is due now: the
    // turn that passed the end may have replaced its wake; #420 review)
    if (play === 'finished' && !s.finished.settled) {
      due = 0;
      break;
    }
    if (play !== 'running') continue;
    const target = s.playbackRate > 0 ? endTime(animation) : 0;
    const wait = (target - current) / s.playbackRate;
    if (Number.isFinite(wait) && wait < due) due = wait;
  }
  if (record.wake !== null) {
    record.clear.call(globalThis, record.wake);
    record.wake = null;
  }
  if (due === Infinity || ws.discarded || ws.framesClosed === true) return;
  record.clear = globalThis.clearTimeout;
  record.wake = globalThis.setTimeout(
    () => {
      record.wake = null;
      ws.animationFrameDue = true;
      hooks.animations = updateAnimations;
      requestRendering(window);
    },
    // (at most the timers' maximum: a longer wait is woken again then)
    Math.min(MAX_DELAY, Math.max(0, Math.ceil(due))),
  );
}

// A per-file reset or a close: the window's animations are dropped and
// its wake timer cleared.
export function forgetAnimations(ws) {
  const record = ws.animations;
  if (record === undefined || record === null) return;
  if (record.wake !== null) record.clear.call(globalThis, record.wake);
  ws.animations = null;
  ws.animationFrameDue = false;
}

function newAnimation(window, effect, timeline, animation = Object.create(window[S].protos.Animation)) {
  const s = {
    window,
    self: animation,
    id: '',
    effect: null,
    timeline,
    startTime: null,
    holdTime: null,
    playbackRate: 1,
    pendingRate: null,
    pendingTask: null,
    previousCurrentTime: null,
    replaceState: 'active',
    notifyQueued: false,
    order: animationSequence++,
    ready: null,
    finished: null,
  };
  animation[S] = s;
  newPromise(s, 'ready');
  resolvePromise(s, 'ready', animation);
  newPromise(s, 'finished');
  if (effect !== null) setEffect(animation, effect);
  animationsOf(window[S]).list.add(animation);
  return animation;
}

// Relevant animations (current or in effect, not removed): getAnimations.
function isRelevant(animation) {
  const s = animation[S];
  if (s.effect === null || s.replaceState === 'removed') return false;
  const timing = computeTiming(s.effect);
  if (timing.activeTime !== null) return true;
  if (timing.phase === 'active') return true;
  if (timing.phase === 'before' && s.playbackRate > 0) return true;
  return timing.phase === 'after' && s.playbackRate < 0;
}

function animationsWhere(ws, accept) {
  const record = ws.animations;
  if (record === undefined || record === null) return [];
  const result = [];
  for (const animation of record.list) {
    const effect = animation[S].effect;
    if (effect === null) continue;
    const target = effect[S].target;
    if (target === null || !accept(target)) continue;
    if (isRelevant(animation)) result.push(animation);
  }
  return result.sort((a, b) => a[S].order - b[S].order);
}

function inclusiveDescendant(root, node) {
  for (let n = node; n; n = n[S].parent) if (n === root) return true;
  return false;
}

// --- Interfaces --------------------------------------------------------------------------------

function keyframeOptions(where, options) {
  if (options === undefined || options === null) return { timing: {}, composite: 'replace' };
  if (typeof options === 'number' || typeof options !== 'object') {
    if (typeof options === 'function')
      return { timing: readTiming(where, 'KeyframeEffectOptions', options), composite: 'replace' };
    const duration = Number(options);
    if (Number.isNaN(duration) || duration < 0)
      throw new TypeError(`Failed to ${where}: duration must be non-negative or auto.`);
    return { timing: { duration }, composite: 'replace' };
  }
  const composite = options.composite;
  const timing = readTiming(where, 'KeyframeEffectOptions', options);
  return {
    timing,
    composite:
      composite === undefined
        ? 'replace'
        : enumValue(where, 'KeyframeEffectOptions', 'composite', composite, COMPOSITES, 'CompositeOperation'),
  };
}

function targetArgument(where, target) {
  if (target === null || target === undefined) return null;
  if (target[S] === undefined || target[S].type !== ELEMENT_NODE)
    throw new TypeError(`Failed to ${where}: parameter 1 is not of type 'Element'.`);
  return target;
}

function initEffect(window, self, target, frames, options) {
  const timing = defaultTiming();
  Object.assign(timing, options.timing);
  self[S] = {
    window,
    target,
    keyframes: frames,
    timing,
    composite: options.composite,
    pseudoElement: null,
    animation: null,
  };
  return self;
}

function copyEffect(window, self, source) {
  const ss = source[S];
  self[S] = {
    window,
    target: ss.target,
    keyframes: ss.keyframes.map((frame) => ({ ...frame, values: new Map(frame.values) })),
    timing: { ...ss.timing },
    composite: ss.composite,
    pseudoElement: ss.pseudoElement,
    animation: null,
  };
  return self;
}

const PSEUDO_ELEMENTS = new Set(['::before', '::after', '::marker', ':before', ':after', ':marker']);

const updateTimingOf = (effect) => {
  const animation = effect[S].animation;
  if (animation !== null) updateFinishedState(animation, false, false);
};

const ANIMATION_EVENT_FIELDS = { currentTime: null, timelineTime: null };
const constructPlaybackEvent = eventConstruct('AnimationPlaybackEvent', ANIMATION_EVENT_FIELDS);
function playbackEventInit(init) {
  if (init === undefined || init === null) return init;
  const nullableTime = (value) => (value === undefined || value === null ? null : Number(value));
  return {
    bubbles: init.bubbles,
    cancelable: init.cancelable,
    composed: init.composed,
    currentTime: nullableTime(init.currentTime),
    timelineTime: nullableTime(init.timelineTime),
  };
}

const nullableNumber = (value) => (value === null || value === undefined ? null : Number(value));

export const ANIMATION_INTERFACES = [
  {
    name: 'AnimationTimeline',
    members: {
      get currentTime() {
        return timelineTime(state(this) && this);
      },
    },
  },
  {
    name: 'DocumentTimeline',
    parent: 'AnimationTimeline',
    construct: (window, self, [options]) => {
      const originTime = options === undefined || options === null ? 0 : Number(options.originTime ?? 0);
      if (!Number.isFinite(originTime))
        throw new TypeError(
          "Failed to construct 'DocumentTimeline': Failed to read the 'originTime' property from 'DocumentTimelineOptions': The provided double value is non-finite.",
        );
      self[S] = { window, doc: window.document, originTime };
      return self;
    },
    members: {},
  },
  {
    name: 'AnimationEffect',
    members: {
      getTiming() {
        return timingDictionary(state(this).timing);
      },
      getComputedTiming() {
        const t = state(this).timing;
        const c = computeTiming(this);
        return {
          ...timingDictionary(t),
          duration: iterationDuration(t),
          fill: t.fill === 'auto' ? 'none' : t.fill,
          endTime: c.end,
          activeDuration: c.active,
          localTime: c.localTime,
          progress: c.progress,
          currentIteration: c.currentIteration,
        };
      },
      updateTiming(timing = undefined) {
        const s = state(this);
        Object.assign(
          s.timing,
          readTiming("execute 'updateTiming' on 'AnimationEffect'", 'OptionalEffectTiming', timing),
        );
        updateTimingOf(this);
      },
    },
  },
  {
    name: 'KeyframeEffect',
    parent: 'AnimationEffect',
    construct: (window, self, args) => {
      const where = "construct 'KeyframeEffect'";
      if (args.length === 0) throw new TypeError(`Failed to ${where}: 1 argument required, but only 0 present.`);
      // new KeyframeEffect(source): a copy.
      if (
        args.length === 1 &&
        args[0] !== null &&
        args[0]?.[S]?.keyframes !== undefined &&
        args[0][S].timing !== undefined
      )
        return copyEffect(window, self, args[0]);
      if (args.length === 1) throw new TypeError(`Failed to ${where}: 2 arguments required, but only 1 present.`);
      const target = targetArgument(where, args[0]);
      const frames = processKeyframes(where, args[1]);
      return initEffect(window, self, target, frames, keyframeOptions(where, args[2]));
    },
    members: {
      get target() {
        return state(this).target;
      },
      set target(value) {
        state(this).target = targetArgument("set the 'target' property on 'KeyframeEffect'", value);
      },
      get pseudoElement() {
        return state(this).pseudoElement;
      },
      set pseudoElement(value) {
        const s = state(this);
        if (value === null) {
          s.pseudoElement = null;
          return;
        }
        const text = String(value);
        if (!PSEUDO_ELEMENTS.has(text))
          throw domError(
            `Failed to set the 'pseudoElement' property on 'KeyframeEffect': A valid pseudo-selector must be null or start with ::.`,
            'SyntaxError',
          );
        // (the legacy one-colon forms are kept with two)
        s.pseudoElement = text.startsWith('::') ? text : `:${text}`;
      },
      get composite() {
        return state(this).composite;
      },
      set composite(value) {
        const s = state(this);
        const text = String(value);
        // (an invalid enum value is ignored, as WebIDL says for attributes)
        if (COMPOSITES.has(text)) s.composite = text;
      },
      getKeyframes() {
        const s = state(this);
        const offsets = computedOffsets(s.keyframes);
        return s.keyframes.map((frame, i) => {
          const out = {
            offset: frame.offset,
            computedOffset: offsets[i],
            easing: frame.easing.text,
            composite: frame.composite,
          };
          for (const [name, value] of frame.values) out[name] = value;
          return out;
        });
      },
      setKeyframes(keyframes) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('KeyframeEffect', 'setKeyframes', 1, 0);
        s.keyframes = processKeyframes("execute 'setKeyframes' on 'KeyframeEffect'", keyframes);
      },
    },
  },
  {
    name: 'Animation',
    parent: 'EventTarget',
    construct: (window, self, args) => {
      const where = "construct 'Animation'";
      const effect = args[0] ?? null;
      if (effect !== null && (effect[S] === undefined || effect[S].timing === undefined))
        throw new TypeError(`Failed to ${where}: parameter 1 is not of type 'AnimationEffect'.`);
      let timeline = args.length < 2 || args[1] === undefined ? documentTimeline(window.document) : args[1];
      if (timeline !== null && (timeline[S] === undefined || timeline[S].originTime === undefined))
        throw new TypeError(`Failed to ${where}: parameter 2 is not of type 'AnimationTimeline'.`);
      return newAnimation(window, effect, timeline, self);
    },
    members: {
      get id() {
        return state(this).id;
      },
      set id(value) {
        state(this).id = String(value);
      },
      get effect() {
        return state(this).effect;
      },
      set effect(value) {
        state(this);
        if (value !== null && (value?.[S] === undefined || value[S].timing === undefined))
          throw new TypeError(
            "Failed to set the 'effect' property on 'Animation': The provided value is not of type 'AnimationEffect'.",
          );
        setEffect(this, value);
      },
      get timeline() {
        return state(this).timeline;
      },
      set timeline(value) {
        const s = state(this);
        if (value !== null && (value?.[S] === undefined || value[S].originTime === undefined))
          throw new TypeError(
            "Failed to set the 'timeline' property on 'Animation': The provided value is not of type 'AnimationTimeline'.",
          );
        if (value === s.timeline) return;
        // ("setting the timeline of an animation": a resolved start time
        // is kept, the hold time dropped; a pending task gets a frame on
        // an active timeline; #420 review)
        s.timeline = value;
        if (s.startTime !== null) s.holdTime = null;
        if (s.pendingTask !== null && timelineActive(s)) needFrame(s);
        updateFinishedState(this, false, false);
      },
      get startTime() {
        return state(this).startTime;
      },
      set startTime(value) {
        state(this);
        setStartTime(this, nullableNumber(value));
      },
      get currentTime() {
        state(this);
        return currentTime(this);
      },
      set currentTime(value) {
        state(this);
        setCurrentTime(this, nullableNumber(value));
      },
      get playbackRate() {
        return state(this).playbackRate;
      },
      set playbackRate(value) {
        state(this);
        const rate = Number(value);
        if (!Number.isFinite(rate))
          throw new TypeError(
            "Failed to set the 'playbackRate' property on 'Animation': The provided double value is non-finite.",
          );
        setPlaybackRate(this, rate);
      },
      get playState() {
        state(this);
        return playState(this);
      },
      get replaceState() {
        return state(this).replaceState;
      },
      get pending() {
        return state(this).pendingTask !== null;
      },
      get ready() {
        return state(this).ready.promise;
      },
      get finished() {
        return state(this).finished.promise;
      },
      ...handlerMembers(['onfinish', 'oncancel', 'onremove']),
      cancel() {
        state(this);
        cancel(this);
      },
      finish() {
        state(this);
        finish(this);
      },
      play() {
        state(this);
        play(this, true);
      },
      pause() {
        state(this);
        pause(this);
      },
      updatePlaybackRate(playbackRate) {
        state(this);
        if (arguments.length === 0) tooFewArguments('Animation', 'updatePlaybackRate', 1, 0);
        const rate = Number(playbackRate);
        if (!Number.isFinite(rate))
          throw new TypeError(
            "Failed to execute 'updatePlaybackRate' on 'Animation': The provided double value is non-finite.",
          );
        updatePlaybackRate(this, rate);
      },
      reverse() {
        const s = state(this);
        if (!timelineActive(s))
          throw domError(
            "Failed to execute 'reverse' on 'Animation': Cannot reverse an animation with no active timeline.",
            'InvalidStateError',
          );
        const original = s.pendingRate;
        s.pendingRate = -(s.pendingRate ?? s.playbackRate);
        try {
          play(this, true);
        } catch (error) {
          s.pendingRate = original;
          throw error;
        }
      },
      persist() {
        state(this).replaceState = 'persisted';
      },
    },
  },
  {
    name: 'AnimationPlaybackEvent',
    parent: 'Event',
    construct: (window, self, [type, init]) => constructPlaybackEvent(window, self, [type, playbackEventInit(init)]),
    members: fieldGetters(ANIMATION_EVENT_FIELDS),
  },
];

// Element's Animatable members.
export const ANIMATABLE_MEMBERS = {
  animate(keyframes, options = undefined) {
    const s = state(this);
    if (arguments.length === 0) tooFewArguments('Element', 'animate', 1, 0);
    const where = "execute 'animate' on 'Element'";
    const window = s.doc[S].window;
    const frames = processKeyframes(where, keyframes);
    const effectOptions = keyframeOptions(where, options);
    const effect = Object.create(window[S].protos.KeyframeEffect);
    initEffect(window, effect, this, frames, effectOptions);
    let timeline = documentTimeline(s.doc);
    let id = '';
    if (options !== null && typeof options === 'object') {
      if (options.id !== undefined) id = String(options.id);
      if ('timeline' in options && options.timeline !== undefined) timeline = options.timeline;
    }
    const animation = newAnimation(window, effect, timeline);
    animation[S].id = id;
    play(animation, true);
    return animation;
  },
  getAnimations(options = undefined) {
    const s = state(this);
    const subtree = options !== undefined && options !== null && Boolean(options.subtree);
    const element = this;
    return animationsWhere(s.doc[S].window[S], (target) =>
      subtree ? inclusiveDescendant(element, target) : target === element,
    );
  },
};

// Document's (DocumentOrShadowRoot's) getAnimations: the animations whose
// targets are in this document or shadow root; Document's timeline.
export const DOCUMENT_ANIMATION_MEMBERS = {
  get timeline() {
    return documentTimeline(state(this) && this);
  },
  getAnimations() {
    const ds = state(this);
    const doc = this;
    return animationsWhere(ds.window[S], (target) => inclusiveDescendant(doc, target));
  },
};
export const SHADOW_ROOT_ANIMATION_MEMBERS = {
  getAnimations() {
    const rs = state(this);
    const root = this;
    return animationsWhere(rs.doc[S].window[S], (target) => inclusiveDescendant(root, target) && target !== root);
  },
};
