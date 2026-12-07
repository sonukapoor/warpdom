// Web APIs jsdom lacks, written from their standards, on only with the
// modernApis option (#5; window-features.js modernApisOf): code that
// feature-detects them takes other paths when they exist, so by default a
// window has jsdom's set. docs/modern-apis.md says what each does without
// layout.
import { S, state, hooks, tooFewArguments, domError, connected, ELEMENT_NODE, DOCUMENT_NODE } from './internal.js';
import { dispatch, eventConstruct, fieldGetters, reportError } from './events.js';
import { requestRendering, windowNow } from './window-features.js';
import { handlerMembers } from './event-handlers.js';
import { readMediaQueryList, mediaQueryListMatches } from './cssom.js';
import { writeAttribute, removeAttributeByName } from './attributes.js';
import { focus, isFocusableElement } from './focus.js';
import { webidlString } from './encoding.js';
import { structuredClone as cloneStructured } from './structured-clone.js';
import { parseInteger } from './reflect.js';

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
  // (structured-clone.js; #12)
  structuredClone(value) {
    state(this);
    return cloneStructured(this, arguments);
  },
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

// --- Element.scrollIntoView (CSSOM View, 7.4) ----------------------------------------------------
//
// Without layout nothing scrolls: the argument is converted and checked,
// and undefined is returned (browsers return undefined; the standard's
// newer promise is not what code meets).

const SCROLL_BEHAVIORS = new Set(['auto', 'instant', 'smooth']);
const LOGICAL_POSITIONS = new Set(['start', 'center', 'end', 'nearest']);
const CONTAINERS = new Set(['all', 'nearest']);

function enumMember(options, member, type, values) {
  const value = options[member];
  if (value === undefined) return;
  const text = webidlString(
    value,
    `The provided value`,
    `Failed to execute 'scrollIntoView' on 'Element': Failed to read the '${member}' property from 'ScrollIntoViewOptions'`,
  );
  if (!values.has(text))
    throw new TypeError(
      `Failed to execute 'scrollIntoView' on 'Element': Failed to read the '${member}' property from 'ScrollIntoViewOptions': The provided value '${text}' is not a valid enum value of type ${type}.`,
    );
}

export const MODERN_ELEMENT_MEMBERS = {
  // (boolean or ScrollIntoViewOptions): an object, null or undefined is the
  // dictionary, read in its order (the inherited behavior first); any
  // other value a boolean.
  scrollIntoView(arg = undefined) {
    state(this);
    if (arg === undefined || arg === null || typeof arg === 'object' || typeof arg === 'function') {
      const options = arg ?? {};
      enumMember(options, 'behavior', 'ScrollBehavior', SCROLL_BEHAVIORS);
      enumMember(options, 'block', 'ScrollLogicalPosition', LOGICAL_POSITIONS);
      enumMember(options, 'container', 'ScrollIntoViewContainer', CONTAINERS);
      enumMember(options, 'inline', 'ScrollLogicalPosition', LOGICAL_POSITIONS);
    }
    return undefined;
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
function elementArgument(observer, method, target) {
  if (!isElement(target))
    throw new TypeError(`Failed to execute '${method}' on '${observer}': parameter 1 is not of type 'Element'.`);
}

// An observer with an observation not reported yet waits in its window's
// set until the next update (ResizeObserver and IntersectionObserver).
function pending(observer) {
  const s = observer[S];
  const ws = s.window[S];
  (ws.renderObservers ??= new Set()).add(observer);
  hooks.renderObservers = broadcast;
  requestRendering(s.window);
}

// The rendering update's observer steps: ResizeObservers broadcast their
// active observations, then IntersectionObservers queue their entries and
// are notified, each kind in the order its observers were made.
function broadcast(window) {
  const ws = window[S];
  const epoch = ws.observationEpoch;
  const ready = [...ws.renderObservers].sort((a, b) => a[S].order - b[S].order);
  ws.renderObservers = null;
  ws.broadcasting = ready;
  try {
    deliver(window, ws, ready, epoch);
  } finally {
    ws.broadcasting = null;
  }
}

function deliver(window, ws, ready, epoch) {
  // The observations to report are taken before any callback runs: one
  // made in a callback reports at the next update (#415 review). An
  // observation made before a per-file reset (an older observationEpoch)
  // is dropped.
  const due = ready.map((observer) => {
    const records = [];
    for (const [target, observation] of observer[S].observations) {
      // (a reported one stays observed, as the reset leaves it; #416 review)
      if (observation.reported) continue;
      if (observation.epoch === ws.observationEpoch) records.push(target, observation);
      else observer[S].observations.delete(target);
    }
    return records;
  });
  // (still observed, and not by an observe() made in a callback before, nor
  // reset since; #415 review)
  const current = (s, target, observation) =>
    s.observations.get(target) === observation && !observation.reported && observation.epoch === ws.observationEpoch;
  for (let o = 0; o < ready.length; o++) {
    const observer = ready[o];
    const s = observer[S];
    if (s.queue !== undefined) continue;
    const records = due[o];
    const entries = [];
    for (let i = 0; i < records.length; i += 2) {
      if (!current(s, records[i], records[i + 1])) continue;
      records[i + 1].reported = true;
      entries.push(newEntry(window, records[i]));
    }
    if (entries.length > 0) notify(window, observer, entries);
  }
  // Update intersection observations (all queued first, then each observer
  // notified with what is still queued: a callback can take another's
  // records).
  let time = 0;
  for (let o = 0; o < ready.length; o++) {
    const s = ready[o][S];
    if (s.queue === undefined) continue;
    const records = due[o];
    for (let i = 0; i < records.length; i += 2) {
      if (!current(s, records[i], records[i + 1])) continue;
      records[i + 1].reported = true;
      if (time === 0) time = windowNow(window);
      s.queue.push(newIntersectionEntry(window, s, records[i], time));
    }
  }
  for (let o = 0; o < ready.length; o++) {
    const s = ready[o][S];
    if (s.queue === undefined || s.queue.length === 0) continue;
    const entries = s.queue;
    s.queue = [];
    // (a reset in a callback before drops what was queued)
    if (ws.observationEpoch !== epoch) continue;
    notify(window, ready[o], entries);
  }
}

function notify(window, observer, entries) {
  try {
    observer[S].callback.call(observer, entries, observer);
  } catch (error) {
    reportError(window, error);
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
        elementArgument('ResizeObserver', 'observe', target);
        const box = options?.box === undefined ? 'content-box' : String(options.box);
        if (!BOXES.has(box))
          throw new TypeError(
            `Failed to execute 'observe' on 'ResizeObserver': Failed to read the 'box' property from 'ResizeObserverOptions': The provided value '${box}' is not a valid enum value of type ResizeObserverBoxOptions.`,
          );
        // (observing a target again replaces its observation, which then
        // reports again)
        s.observations.delete(target);
        s.observations.set(target, { box, reported: false, epoch: s.window[S].observationEpoch });
        pending(this);
      },
      unobserve(target) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('ResizeObserver', 'unobserve', 1, 0);
        elementArgument('ResizeObserver', 'unobserve', target);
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

// --- IntersectionObserver (Intersection Observer) ----------------------------------------------
//
// Without layout no element is rendered, so each observation reports once,
// not intersecting (every rectangle and ratio 0), as browsers report an
// element that is not rendered, and never again. rootBounds is the root's
// area grown by rootMargin: the viewport (innerWidth x innerHeight) for no
// root or a document root, 0 x 0 for an element root. Entries are queued
// and the observers notified at the rendering update, after the
// ResizeObservers.

const construct = (message) => `Failed to construct 'IntersectionObserver': ${message}`;

// Parse a margin (rootMargin, scrollMargin): one to four lengths in px or
// percentages, as the CSS margin shorthand fills them; none is 0px.
const MARGIN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(px|%)$/i;
function parseMargin(name, value) {
  const text = String(value).trim();
  const tokens = text === '' ? ['0px'] : text.split(/[\t\n\f\r ]+/);
  if (tokens.length > 4) throw domError(construct(`${name} must be specified in pixels or percent.`), 'SyntaxError');
  const margin = tokens.map((token) => {
    const match = MARGIN.exec(token);
    if (match === null) throw domError(construct(`${name} must be specified in pixels or percent.`), 'SyntaxError');
    return { value: Number(match[1]), percent: match[2] === '%' };
  });
  const [top, right = top, bottom = top, left = right] = margin;
  return [top, right, bottom, left];
}

const serializeMargin = (margin) => margin.map((m) => `${m.value}${m.percent ? '%' : 'px'}`).join(' ');

function thresholdsOf(value) {
  let list;
  if (value === undefined) list = [0];
  else if (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof value[Symbol.iterator] === 'function'
  )
    list = Array.from(value, Number);
  else list = [Number(value)];
  for (const threshold of list) {
    if (!Number.isFinite(threshold)) throw new TypeError(construct('The provided double value is non-finite.'));
    if (threshold < 0 || threshold > 1)
      throw new RangeError(construct('Threshold values must be numbers between 0 and 1'));
  }
  if (list.length === 0) list.push(0);
  return Object.freeze(list.sort((a, b) => a - b));
}

function rootOf(root) {
  if (root === undefined || root === null) return null;
  const type = root?.[S]?.type;
  if (type === ELEMENT_NODE || type === DOCUMENT_NODE) return root;
  throw new TypeError(
    construct(
      "Failed to read the 'root' property from 'IntersectionObserverInit': The provided value is not of type '(Document or Element)'.",
    ),
  );
}

// The root intersection rectangle grown by rootMargin: percentages of its
// width for left and right, of its height for top and bottom, as Chromium
// and Firefox resolve them (the standard's text says the width for all
// four; #416 review).
function rootBounds(window, s) {
  let width = 0;
  let height = 0;
  if (s.root === null || s.root[S].type === DOCUMENT_NODE) {
    const view = s.root === null ? window : (s.root.defaultView ?? null);
    if (view !== null) {
      const host = hostOf(view);
      width = Number(host.innerWidth);
      height = Number(host.innerHeight);
    }
  }
  const [top, right, bottom, left] = s.rootMargin.map((m, i) => {
    if (!m.percent) return m.value;
    return (m.value / 100) * (i % 2 === 0 ? height : width);
  });
  // (0 - x: a margin of 0 gives 0, not -0)
  return newRect(window, 0 - left, 0 - top, width + left + right, height + top + bottom);
}

const newRect = (window, x, y, width, height) =>
  new (window[S].interfaceObject('DOMRectReadOnly'))(x, y, width, height);

function newIntersectionEntry(window, s, target, time) {
  const entry = Object.create(window[S].protos.IntersectionObserverEntry);
  entry[S] = {
    time,
    rootBounds: rootBounds(window, s),
    boundingClientRect: newRect(window, 0, 0, 0, 0),
    intersectionRect: newRect(window, 0, 0, 0, 0),
    isIntersecting: false,
    isVisible: false,
    intersectionRatio: 0,
    target,
  };
  return entry;
}

// IntersectionObserverEntryInit: every member required, read in the
// dictionary's (lexicographic) order.
const ENTRY_INIT_MEMBERS = [
  'boundingClientRect',
  'intersectionRatio',
  'intersectionRect',
  'isIntersecting',
  'isVisible',
  'rootBounds',
  'target',
  'time',
];

function finiteDouble(member, value) {
  const number = Number(value);
  if (!Number.isFinite(number))
    throw new TypeError(
      `Failed to construct 'IntersectionObserverEntry': Failed to read the '${member}' property from 'IntersectionObserverEntryInit': The provided double value is non-finite.`,
    );
  return number;
}

function constructIntersectionEntry(window, self, args) {
  if (args.length === 0)
    throw new TypeError("Failed to construct 'IntersectionObserverEntry': 1 argument required, but only 0 present.");
  const init = args[0] ?? {};
  const read = {};
  for (const member of ENTRY_INIT_MEMBERS) {
    const value = init[member];
    if (value === undefined)
      throw new TypeError(
        `Failed to construct 'IntersectionObserverEntry': Failed to read the '${member}' property from 'IntersectionObserverEntryInit': Required member is undefined.`,
      );
    read[member] = value;
  }
  if (!isElement(read.target))
    throw new TypeError(
      "Failed to construct 'IntersectionObserverEntry': Failed to read the 'target' property from 'IntersectionObserverEntryInit': Failed to convert value to 'Element'.",
    );
  const DOMRectReadOnly = window[S].interfaceObject('DOMRectReadOnly');
  // A DOMRectInit: null is an empty dictionary, another primitive is not
  // one (#416 review); rootBounds is nullable.
  const rectOf = (member, value) => {
    if (value === null) return DOMRectReadOnly.fromRect({});
    if (typeof value !== 'object' && typeof value !== 'function')
      throw new TypeError(
        `Failed to construct 'IntersectionObserverEntry': Failed to read the '${member}' property from 'IntersectionObserverEntryInit': The provided value is not of type 'DOMRectInit'.`,
      );
    return DOMRectReadOnly.fromRect(value);
  };
  self[S] = {
    time: finiteDouble('time', read.time),
    rootBounds: read.rootBounds === null ? null : rectOf('rootBounds', read.rootBounds),
    boundingClientRect: rectOf('boundingClientRect', read.boundingClientRect),
    intersectionRect: rectOf('intersectionRect', read.intersectionRect),
    isIntersecting: Boolean(read.isIntersecting),
    isVisible: Boolean(read.isVisible),
    intersectionRatio: finiteDouble('intersectionRatio', read.intersectionRatio),
    target: read.target,
  };
  return self;
}

const entryGetter = (name) =>
  Object.getOwnPropertyDescriptor(
    {
      get [name]() {
        return state(this)[name];
      },
    },
    name,
  );

const INTERSECTION_OBSERVER_INTERFACES = [
  {
    name: 'IntersectionObserver',
    construct: (window, self, args) => {
      if (args.length === 0) throw new TypeError(construct('1 argument required, but only 0 present.'));
      if (typeof args[0] !== 'function') throw new TypeError(construct("parameter 1 is not of type 'Function'."));
      const options = args[1] ?? {};
      if (typeof options !== 'object' && typeof options !== 'function')
        throw new TypeError(construct("The provided value is not of type 'IntersectionObserverInit'."));
      // (the dictionary's members in lexicographic order)
      const delayOption = options.delay;
      const root = rootOf(options.root);
      const rootMargin = parseMargin('rootMargin', options.rootMargin === undefined ? '0px' : options.rootMargin);
      const scrollMargin = parseMargin(
        'scrollMargin',
        options.scrollMargin === undefined ? '0px' : options.scrollMargin,
      );
      const thresholds = thresholdsOf(options.threshold);
      const trackVisibility = Boolean(options.trackVisibility);
      let delay = delayOption === undefined ? 0 : Number(delayOption) | 0;
      if (trackVisibility && delay < 100) delay = 100;
      self[S] = {
        window,
        callback: args[0],
        observations: new Map(),
        order: observers++,
        queue: [],
        root,
        rootMargin,
        rootMarginText: serializeMargin(rootMargin),
        scrollMarginText: serializeMargin(scrollMargin),
        thresholds,
        delay,
        trackVisibility,
      };
      return self;
    },
    members: {
      get root() {
        return state(this).root;
      },
      get rootMargin() {
        return state(this).rootMarginText;
      },
      get scrollMargin() {
        return state(this).scrollMarginText;
      },
      get thresholds() {
        return state(this).thresholds;
      },
      get delay() {
        return state(this).delay;
      },
      get trackVisibility() {
        return state(this).trackVisibility;
      },
      observe(target) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('IntersectionObserver', 'observe', 1, 0);
        elementArgument('IntersectionObserver', 'observe', target);
        // (a target observed already is left as it is)
        if (s.observations.has(target)) return;
        s.observations.set(target, { reported: false, epoch: s.window[S].observationEpoch });
        pending(this);
      },
      unobserve(target) {
        const s = state(this);
        if (arguments.length === 0) tooFewArguments('IntersectionObserver', 'unobserve', 1, 0);
        elementArgument('IntersectionObserver', 'unobserve', target);
        s.observations.delete(target);
      },
      disconnect() {
        state(this).observations.clear();
      },
      takeRecords() {
        const s = state(this);
        const records = s.queue;
        s.queue = [];
        return records;
      },
    },
  },
  {
    name: 'IntersectionObserverEntry',
    construct: constructIntersectionEntry,
    members: Object.defineProperties(
      {},
      Object.fromEntries(
        [
          'time',
          'rootBounds',
          'boundingClientRect',
          'intersectionRect',
          'isIntersecting',
          'isVisible',
          'intersectionRatio',
          'target',
        ].map((name) => [name, entryGetter(name)]),
      ),
    ),
  },
];

// --- The dialog element (HTML 4.11.4) ---------------------------------------------------------
//
// show(), showModal(), close() and requestClose(), with returnValue and
// closedBy. Without a top layer or rendering, a modal dialog does not make
// the rest of the document inert and matches no :modal; no toggle events.
// Each dialog's state is kept here, made when it is first opened or read.
const dialogs = new WeakMap();
const dialogOf = (el) => {
  let d = dialogs.get(el);
  if (d === undefined)
    dialogs.set(
      el,
      (d = {
        modal: false,
        returnValue: '',
        previouslyFocused: null,
        requestCloseValue: null,
        // (counts the openings: a close request made for one does not close
        // the next; #417 review)
        opening: 0,
        cancelling: false,
      }),
    );
  return d;
};
const isOpen = (el) => el[S].attrs.get('open') !== undefined;
const isModal = (el) => dialogOf(el).modal && isOpen(el);

// The open modal dialogs of each document: removing a node makes those no
// longer connected not modal (the dialog removing steps; #417 review).
const modals = new WeakMap();
function forgetRemovedModals(doc) {
  const open = modals.get(doc);
  if (open === undefined || open.size === 0) return;
  for (const el of open) {
    if (connected(el)) continue;
    dialogOf(el).modal = false;
    open.delete(el);
  }
}

const invalidState = (method, message) =>
  domError(`Failed to execute '${method}' on 'HTMLDialogElement': ${message}`, 'InvalidStateError');
const domString = (value, what, context) => webidlString(value, what, context);
const argument = (method, value) =>
  value === undefined ? null : domString(value, 'parameter 1', `Failed to execute '${method}' on 'HTMLDialogElement'`);
// (a document with a browsing context: one made by createHTMLDocument has
// none)
const isActive = (el) => connected(el) && !el[S].doc[S].noView;

// The focused area, when it is the dialog or in it (shadow-including).
function focusIsIn(el) {
  const doc = el[S].doc;
  for (let n = doc[S].focused; n && n !== doc;) {
    if (n === el) return true;
    const s = n[S];
    n = s.parent ?? (s.shadow ? s.host : null);
  }
  return false;
}

// The descendants of an element or shadow root, in tree order.
function* descendants(container) {
  for (let n = container[S].first; n !== null && n !== container;) {
    yield n;
    if (n[S].first) n = n[S].first;
    else {
      while (n !== container && n[S].next === null) n = n[S].parent;
      if (n !== container) n = n[S].next;
    }
  }
}

const isElementNode = (n) => n[S].type === ELEMENT_NODE;
const delegatingRoot = (el) => {
  const root = el[S].shadowRoot;
  return root && root[S].delegatesFocus ? root : null;
};
function isSequentiallyFocusable(el) {
  if (!isFocusableElement(el)) return false;
  const tabindex = el[S].attrs.get('tabindex');
  const value = tabindex === undefined ? null : parseInteger(tabindex);
  return value === null || value >= 0;
}
// Getting the focusable area of an element: itself, or the focus delegate
// of a host that delegates focus.
function focusableArea(el) {
  if (isFocusableElement(el)) return el;
  const root = delegatingRoot(el);
  return root === null ? null : focusDelegate(root, false);
}
// The focus delegate (HTML): an autofocus descendant's focusable area, else
// the first descendant that is focusable (sequentially focusable, for a
// dialog), or the delegate of a host that delegates focus (#417 review).
function focusDelegate(whereToLook, dialog) {
  for (const n of descendants(whereToLook)) {
    if (!isElementNode(n) || n[S].attrs.get('autofocus') === undefined) continue;
    const area = focusableArea(n);
    if (area !== null) return area;
  }
  for (const n of descendants(whereToLook)) {
    if (!isElementNode(n)) continue;
    if (dialog ? isSequentiallyFocusable(n) : isFocusableElement(n)) return n;
    const root = delegatingRoot(n);
    const delegate = root === null ? null : focusDelegate(root, false);
    if (delegate !== null) return delegate;
  }
  return null;
}

// The dialog focusing steps: the dialog when it has autofocus, else its
// focus delegate, else the dialog itself, focusable or not.
function focusDialog(el) {
  const control = el[S].attrs.get('autofocus') !== undefined ? null : focusDelegate(el, true);
  if (control !== null) focus(control);
  else if (isActive(el)) focus(el, true);
}

// (the state set before the attribute changes, so attribute callbacks see
// it; #417 review)
function openDialog(el, modal) {
  const d = dialogOf(el);
  d.modal = modal;
  d.opening++;
  const doc = el[S].doc;
  if (modal) {
    let open = modals.get(doc);
    if (open === undefined) modals.set(doc, (open = new Set()));
    open.add(el);
    hooks.dialogs = forgetRemovedModals;
  }
  writeAttribute(el, 'open', '');
  d.previouslyFocused = doc[S].focused && doc[S].focused !== doc ? doc[S].focused : null;
  focusDialog(el);
}

// Close the dialog: the open attribute removed, the result kept, focus
// back where it was (when it is in the dialog, or the dialog was modal),
// and a close event in a task.
function closeDialog(el, result) {
  if (!isOpen(el)) return;
  const wasModal = isModal(el);
  const d = dialogOf(el);
  d.modal = false;
  modals.get(el[S].doc)?.delete(el);
  if (result !== null) d.returnValue = result;
  d.requestCloseValue = null;
  removeAttributeByName(el, 'open');
  const previous = d.previouslyFocused;
  d.previouslyFocused = null;
  if (previous !== null && (wasModal || focusIsIn(el))) focus(previous);
  const window = el[S].doc[S].window;
  if (!window) return;
  window[S].setTimeout(() => dispatch(el, new (window[S].interfaceObject('Event'))('close')), 0);
}

const CLOSED_BY = new Set(['any', 'closerequest', 'none']);

const DIALOG_MEMBERS = {
  get returnValue() {
    state(this);
    return dialogOf(this).returnValue;
  },
  set returnValue(value) {
    state(this);
    dialogOf(this).returnValue = domString(
      value,
      'The provided value',
      "Failed to set the 'returnValue' property on 'HTMLDialogElement'",
    );
  },
  // (closedby, an enumerated attribute; missing or invalid is Auto: close
  // requests for a modal dialog, none otherwise)
  get closedBy() {
    state(this);
    const value = this[S].attrs.get('closedby')?.toLowerCase();
    if (CLOSED_BY.has(value)) return value;
    return isModal(this) ? 'closerequest' : 'none';
  },
  set closedBy(value) {
    state(this);
    const text = domString(value, 'The provided value', "Failed to set the 'closedBy' property on 'HTMLDialogElement'");
    writeAttribute(this, 'closedby', text);
  },
  show() {
    state(this);
    if (isOpen(this)) {
      if (!isModal(this)) return;
      throw invalidState(
        'show',
        'The dialog is already open as a modal dialog, and therefore cannot be opened as a non-modal dialog.',
      );
    }
    openDialog(this, false);
  },
  showModal() {
    state(this);
    if (isOpen(this)) {
      if (isModal(this)) return;
      throw invalidState(
        'showModal',
        "The element already has an 'open' attribute, and therefore cannot be opened modally.",
      );
    }
    if (!connected(this)) throw invalidState('showModal', 'The element is not in a Document.');
    if (this[S].doc[S].noView) throw invalidState('showModal', 'The document is not fully active.');
    openDialog(this, true);
  },
  close(returnValue = undefined) {
    state(this);
    closeDialog(this, argument('close', returnValue));
  },
  // A close request from script: a cancel event that can be canceled, then
  // close with the value given. None for a dialog without a close watcher
  // (not in an active document), nor while a cancel event of it runs, and
  // the dialog closed only if it is still the opening the request was made
  // for (#417 review).
  requestClose(returnValue = undefined) {
    state(this);
    const value = argument('requestClose', returnValue);
    if (!isOpen(this) || !isActive(this)) return;
    const d = dialogOf(this);
    if (d.cancelling) return;
    d.requestCloseValue = value;
    const opening = d.opening;
    const window = this[S].doc[S].window;
    const cancel = new (window[S].interfaceObject('Event'))('cancel', { cancelable: true });
    let proceed;
    d.cancelling = true;
    try {
      proceed = dispatch(this, cancel);
    } finally {
      d.cancelling = false;
    }
    if (!proceed || d.opening !== opening || !isOpen(this)) {
      if (d.opening === opening) d.requestCloseValue = null;
      return;
    }
    closeDialog(this, d.requestCloseValue);
  },
};

const DIALOG_INTERFACES = [
  {
    name: 'HTMLDialogElement',
    parent: 'HTMLElement',
    members: DIALOG_MEMBERS,
    compat(proto, compat) {
      if (compat.modernApis.has('dialog')) return;
      for (const name of Object.keys(DIALOG_MEMBERS)) delete proto[name];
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
  ...INTERSECTION_OBSERVER_INTERFACES,
  ...DIALOG_INTERFACES,
];
