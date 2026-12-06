// Web APIs jsdom lacks, written from their standards, on only with the
// modernApis option (#5; window-features.js modernApisOf): code that
// feature-detects them takes other paths when they exist, so by default a
// window has jsdom's set. docs/modern-apis.md says what each does without
// layout.
import { S, state, hooks, tooFewArguments, ELEMENT_NODE } from './internal.js';
import { dispatch, eventConstruct, fieldGetters, reportError } from './events.js';
import { requestRendering } from './window-features.js';
import { handlerMembers } from './event-handlers.js';
import { readMediaQueryList, mediaQueryListMatches } from './cssom.js';

// (the option's names and the globals of each: window-features.js
// MODERN_APIS)

// --- matchMedia (CSSOM View, 4.2) ------------------------------------------------------------
//
// Queries are read and evaluated as jsdom 31 does in style sheets
// (conditions31.js), in a viewport of the window's innerWidth and
// innerHeight (as the test sets them: window.innerWidth = 500), with the
// document's color scheme. matches is evaluated on each read. The change
// events of "evaluate media queries and report changes" fire at the
// rendering update, before the animation frame callbacks, and after a
// resize event dispatched at the window (tests resize so).

// The global that stands for the window (the test environment's), where
// tests assign innerWidth.
const hostOf = (window) => window.document?.defaultView ?? window;

function evaluate(list) {
  const s = list[S];
  const host = hostOf(s.window);
  return mediaQueryListMatches(s.sources, s.window.document, Number(host.innerWidth), Number(host.innerHeight));
}

// Evaluate media queries and report changes: each list whose result
// changed since it was made or last reported fires change, in the order
// the lists were made. Lists are held weakly: React hooks make one per
// render.
// A report started while one runs (a change listener dispatches resize)
// runs after it, so lists report in order and each result once (#415
// review): windows reporting, and those asked again meanwhile.
const reporting = new Set();
const reportAgain = new Set();
function reportMediaChanges(window) {
  if (reporting.has(window)) {
    reportAgain.add(window);
    return;
  }
  reporting.add(window);
  try {
    do {
      reportAgain.delete(window);
      reportOnce(window);
    } while (reportAgain.has(window));
  } finally {
    reporting.delete(window);
    reportAgain.delete(window);
  }
}

function reportOnce(window) {
  const refs = window[S].mediaQueryLists;
  if (refs === null) return;
  let live = 0;
  const changed = [];
  for (let i = 0; i < refs.length; i++) {
    const list = refs[i].deref();
    if (list === undefined) continue;
    refs[live++] = refs[i];
    const matches = evaluate(list);
    if (matches !== list[S].matches) {
      list[S].matches = matches;
      changed.push(list, matches);
    }
  }
  refs.length = live;
  const Event = window[S].interfaceObject('MediaQueryListEvent');
  // (each with the result found here; a listener can change the window
  // meanwhile, which the next report shows)
  for (let i = 0; i < changed.length; i += 2) {
    dispatch(changed[i], new Event('change', { media: changed[i][S].media, matches: changed[i + 1] }));
  }
}

export const MODERN_WINDOW_MEMBERS = {
  matchMedia(query) {
    const ws = state(this);
    if (arguments.length === 0) tooFewArguments('Window', 'matchMedia', 1, 0);
    const window = this;
    const { media, sources } = readMediaQueryList(String(query));
    const list = Object.create(ws.protos.MediaQueryList);
    list[S] = { window, media, sources, matches: false };
    list[S].matches = evaluate(list);
    (ws.mediaQueryLists ??= []).push(new WeakRef(list));
    hooks.mediaQueries = reportMediaChanges;
    return list;
  },
};

// --- ResizeObserver (Resize Observer) ---------------------------------------------------------
//
// Without layout every box is 0 x 0. An observation starts with no size
// reported, so each reports once, with zero sizes (as browsers report a
// hidden element), and never again: its sizes do not change. Observations
// are broadcast at the rendering update after the animation frame
// callbacks (window-features.js runFrame), observers in the order they
// were made; observing asks for that update (requestRendering), on the
// beat animation frames use. One made in a callback reports at the next
// update.

const BOXES = new Set(['content-box', 'border-box', 'device-pixel-content-box']);
// Observers are numbered as made: those with an observation to report are
// broadcast in that order.
let observers = 0;

const isElement = (value) => value?.[S]?.type === ELEMENT_NODE;
function elementArgument(method, target) {
  if (!isElement(target))
    throw new TypeError(`Failed to execute '${method}' on 'ResizeObserver': parameter 1 is not of type 'Element'.`);
}

// An observer with an observation not reported yet waits in its window's
// set until the next update.
function pending(observer) {
  const s = observer[S];
  const ws = s.window[S];
  (ws.resizeObservers ??= new Set()).add(observer);
  hooks.resizeObservers = broadcast;
  requestRendering(s.window);
}

// Broadcast active observations: one callback per observer with entries
// for its observations not reported yet.
function broadcast(window) {
  const ws = window[S];
  const ready = [...ws.resizeObservers].sort((a, b) => a[S].order - b[S].order);
  ws.resizeObservers = null;
  // The observations to report are taken before any callback runs: one
  // made in a callback reports at the next update (#415 review). An
  // observation made before a per-file reset (an older resizeEpoch) is
  // dropped.
  const due = ready.map((observer) => {
    const records = [];
    for (const [target, observation] of observer[S].observations) {
      if (observation.epoch !== ws.resizeEpoch) observer[S].observations.delete(target);
      else if (!observation.reported) records.push(target, observation);
    }
    return records;
  });
  for (let o = 0; o < ready.length; o++) {
    const observer = ready[o];
    const s = observer[S];
    const records = due[o];
    const entries = [];
    for (let i = 0; i < records.length; i += 2) {
      const target = records[i];
      const observation = records[i + 1];
      // (unobserve(), disconnect(), a new observe() or a reset in a
      // callback before; #415 review)
      if (s.observations.get(target) !== observation || observation.reported || observation.epoch !== ws.resizeEpoch)
        continue;
      observation.reported = true;
      entries.push(newEntry(window, target));
    }
    if (entries.length === 0) continue;
    try {
      s.callback.call(observer, entries, observer);
    } catch (error) {
      reportError(window, error);
    }
  }
}

function newSize(window) {
  const size = Object.create(window[S].protos.ResizeObserverSize);
  size[S] = {};
  return size;
}

function newEntry(window, target) {
  const entry = Object.create(window[S].protos.ResizeObserverEntry);
  const sizes = () => Object.freeze([newSize(window)]);
  entry[S] = {
    target,
    contentRect: new (window[S].interfaceObject('DOMRectReadOnly'))(0, 0, 0, 0),
    borderBoxSize: sizes(),
    contentBoxSize: sizes(),
    devicePixelContentBoxSize: sizes(),
  };
  return entry;
}

const RESIZE_OBSERVER_INTERFACES = [
  {
    name: 'ResizeObserver',
    construct: (window, self, args) => {
      if (args.length === 0)
        throw new TypeError("Failed to construct 'ResizeObserver': 1 argument required, but only 0 present.");
      if (typeof args[0] !== 'function')
        throw new TypeError("Failed to construct 'ResizeObserver': parameter 1 is not of type 'Function'.");
      self[S] = { window, callback: args[0], observations: new Map(), order: observers++ };
      return self;
    },
    members: {
      observe(target, options = undefined) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('ResizeObserver', 'observe', 1, 0);
        elementArgument('observe', target);
        const box = options?.box === undefined ? 'content-box' : String(options.box);
        if (!BOXES.has(box))
          throw new TypeError(
            `Failed to execute 'observe' on 'ResizeObserver': Failed to read the 'box' property from 'ResizeObserverOptions': The provided value '${box}' is not a valid enum value of type ResizeObserverBoxOptions.`,
          );
        // (observing a target again replaces its observation, which then
        // reports again)
        s.observations.delete(target);
        s.observations.set(target, { box, reported: false, epoch: s.window[S].resizeEpoch });
        pending(this);
      },
      unobserve(target) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('ResizeObserver', 'unobserve', 1, 0);
        elementArgument('unobserve', target);
        s.observations.delete(target);
      },
      disconnect() {
        state(this).observations.clear();
      },
    },
  },
  {
    name: 'ResizeObserverEntry',
    members: {
      get target() {
        return state(this).target;
      },
      get contentRect() {
        return state(this).contentRect;
      },
      get borderBoxSize() {
        return state(this).borderBoxSize;
      },
      get contentBoxSize() {
        return state(this).contentBoxSize;
      },
      get devicePixelContentBoxSize() {
        return state(this).devicePixelContentBoxSize;
      },
    },
  },
  {
    name: 'ResizeObserverSize',
    members: {
      get inlineSize() {
        state(this);
        return 0;
      },
      get blockSize() {
        state(this);
        return 0;
      },
    },
  },
];

const MEDIA_QUERY_LIST_EVENT_FIELDS = { media: '', matches: false };
const constructMediaQueryListEvent = eventConstruct('MediaQueryListEvent', MEDIA_QUERY_LIST_EVENT_FIELDS);
// MediaQueryListEventInit: media a DOMString ('' when missing), matches a
// boolean.
// The members are read, not spread, so inherited ones count (#415 review).
function mediaQueryListEventInit(init) {
  if (init === undefined || init === null) return init;
  const media = init.media;
  return {
    bubbles: init.bubbles,
    cancelable: init.cancelable,
    composed: init.composed,
    matches: Boolean(init.matches),
    media: media === undefined ? '' : String(media),
  };
}

export const MODERN_INTERFACES = [
  {
    name: 'MediaQueryList',
    parent: 'EventTarget',
    members: {
      get media() {
        return state(this).media;
      },
      get matches() {
        state(this);
        return evaluate(this);
      },
      // The legacy listeners are change listeners (CSSOM View).
      addListener(callback) {
        state(this);
        if (callback !== null) this.addEventListener('change', callback);
      },
      removeListener(callback) {
        state(this);
        if (callback !== null) this.removeEventListener('change', callback);
      },
      ...handlerMembers(['onchange']),
    },
  },
  {
    name: 'MediaQueryListEvent',
    parent: 'Event',
    construct: (window, self, [type, init]) =>
      constructMediaQueryListEvent(window, self, [type, mediaQueryListEventInit(init)]),
    members: fieldGetters(MEDIA_QUERY_LIST_EVENT_FIELDS),
  },
  ...RESIZE_OBSERVER_INTERFACES,
];
