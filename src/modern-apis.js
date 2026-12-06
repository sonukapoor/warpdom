// Web APIs jsdom lacks, written from their standards, on only with the
// modernApis option (#5; window-features.js modernApisOf): code that
// feature-detects them takes other paths when they exist, so by default a
// window has jsdom's set. docs/modern-apis.md says what each does without
// layout.
import { S, state, hooks, tooFewArguments } from './internal.js';
import { dispatch, eventConstruct, fieldGetters } from './events.js';
import { handlerMembers } from './event-handlers.js';
import { readMediaQueryList, mediaQueryListMatches } from './cssom.js';

// The APIs the option names, with the globals each brings.
export const MODERN_APIS = {
  __proto__: null,
  matchMedia: { globals: ['MediaQueryList', 'MediaQueryListEvent'] },
};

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
function reportMediaChanges(window) {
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
      changed.push(list);
    }
  }
  refs.length = live;
  const Event = window[S].interfaceObject('MediaQueryListEvent');
  for (const list of changed) {
    dispatch(list, new Event('change', { media: list[S].media, matches: list[S].matches }));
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

const MEDIA_QUERY_LIST_EVENT_FIELDS = { media: '', matches: false };
const constructMediaQueryListEvent = eventConstruct('MediaQueryListEvent', MEDIA_QUERY_LIST_EVENT_FIELDS);
// MediaQueryListEventInit: media a DOMString ('' when missing), matches a
// boolean.
function mediaQueryListEventInit(init) {
  if (init === undefined || init === null) return init;
  return { ...init, media: init.media === undefined ? '' : String(init.media), matches: Boolean(init.matches) };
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
];
