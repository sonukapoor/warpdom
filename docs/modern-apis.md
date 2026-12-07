# Modern APIs (opt-in)

warpdom's default is jsdom's results, so by default a window has only the
web APIs the jsdom version it follows has. Some APIs that browsers have and
jsdom lacks are written from their standards and can be turned on with the
`modernApis` option. They are off by default because code that checks for
an API (`if (window.matchMedia)`) takes another path when it exists, which
can change a test's result.

## Turning them on

| Where | Setting |
|---|---|
| `createWindow` | `createWindow({ modernApis: true })` |
| Vitest | `test.environmentOptions.warpdom.modernApis` |
| Jest | `testEnvironmentOptions.modernApis` |

`true` turns on all of them, including APIs added in later warpdom
releases. A list turns on only the APIs it names (`['matchMedia']`), so a
project that pins the list keeps the same set when warpdom adds more.
`false` or `[]` (the default) turns all of them off. An unknown name throws
a `TypeError` that lists the known ones. Frames inherit the setting of the
window they are in.

```js
// vitest.config.js
export default {
  test: {
    environment: 'warpdom',
    environmentOptions: { warpdom: { modernApis: ['matchMedia'] } },
  },
};
```

A test file that mocks one of these APIs (`window.matchMedia = vi.fn(...)`)
keeps working with the option on: the mock replaces warpdom's.

## The APIs

| Name | Brings | Standard |
|---|---|---|
| `matchMedia` | `window.matchMedia()`, `MediaQueryList`, `MediaQueryListEvent` | [CSSOM View](https://drafts.csswg.org/cssom-view/#dom-window-matchmedia) |
| `ResizeObserver` | `ResizeObserver`, `ResizeObserverEntry`, `ResizeObserverSize` | [Resize Observer](https://drafts.csswg.org/resize-observer/) |
| `IntersectionObserver` | `IntersectionObserver`, `IntersectionObserverEntry` | [Intersection Observer](https://w3c.github.io/IntersectionObserver/) |
| `dialog` | `show()`, `showModal()`, `close()`, `requestClose()`, `returnValue` and `closedBy` on `HTMLDialogElement` (no new globals) | [HTML](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element) |
| `scrollIntoView` | `Element.prototype.scrollIntoView()` (no new globals) | [CSSOM View](https://drafts.csswg.org/cssom-view/#dom-element-scrollintoview) |
| `structuredClone` | `window.structuredClone()` | [HTML](https://html.spec.whatwg.org/multipage/structured-data.html#dom-structuredclone) |
| `webAnimations` | `Element.prototype.animate()` and `getAnimations()`, `document.timeline` and `getAnimations()`, `ShadowRoot.prototype.getAnimations()`, `Animation`, `AnimationEffect`, `KeyframeEffect`, `AnimationTimeline`, `DocumentTimeline`, `AnimationPlaybackEvent` | [Web Animations](https://drafts.csswg.org/web-animations-1/) |

### matchMedia

warpdom has no layout, so the viewport is the window's `innerWidth` and
`innerHeight` (1024 × 768 unless a test sets them):

- **Queries** are read and written in standard form, as warpdom's jsdom 31
  profile reads media queries in style sheets: `matchMedia('(MIN-WIDTH:600PX)').media`
  is `'(min-width: 600px)'`, and a query that does not parse is `'not all'`.
- **`matches`** is evaluated each time it is read, so it follows
  `window.innerWidth = 500` at once. `width`, `height`, `aspect-ratio` and
  `orientation` come from that size. The other features describe a
  screen at 1 dppx with 8 bits per color, a fine pointer that can hover,
  scripting enabled and no user preferences (no reduced motion, contrast or
  transparency). `prefers-color-scheme` is `dark` only when the document's
  first `<meta name="color-scheme">` asks for dark alone.
- **`change` events** (`MediaQueryListEvent`, through `addEventListener`,
  `onchange` or the legacy `addListener`) fire when a list's result has
  changed since it was made or last reported. The check runs where a browser
  runs it, at the rendering update before the `requestAnimationFrame`
  callbacks, and also right after a `resize` event dispatched at the window,
  the way tests resize:

  ```js
  window.innerWidth = 500;
  window.dispatchEvent(new Event('resize')); // resize listeners, then change events
  ```

- **Limit:** viewport units inside a query (`(width > 50vw)`) use the
  default 1024 × 768 viewport.
- In fast mode (no isolation), each test file starts without the lists that
  earlier files made: their `change` events stop.

### ResizeObserver

warpdom has no layout, so every box is 0 × 0:

- **One entry per observation.** Each observed element reports once, with
  every size 0 (`contentRect` is a `DOMRectReadOnly` of zeros, and
  `borderBoxSize`, `contentBoxSize` and `devicePixelContentBoxSize` each hold
  one `ResizeObserverSize` of 0 × 0), as browsers report a hidden element.
  The sizes never change, so nothing is reported after that.
- **When:** at the next rendering update, after that frame's
  `requestAnimationFrame` callbacks, whether or not the page asked for a
  frame. The frame runs on the same timer as animation frames, so the
  `fastFrames` option and fake timers apply to it the same way.
- **Order:** observers report in the order they were made, each with its
  entries in the order its elements were observed. An error thrown in a
  callback is reported on the window, as from an event listener, and the
  other observers still run.
- `unobserve()` and `disconnect()` drop observations not reported yet.
  Observing an element again (after `unobserve()`, or with `observe()`
  while it is observed) reports it again.
- In fast mode (no isolation), observations an earlier test file left
  unreported are dropped.

### IntersectionObserver

warpdom has no layout, so no element is rendered:

- **One entry per observation.** Each observed element reports once, as
  browsers report an element that is not rendered: `isIntersecting` and
  `isVisible` are `false`, `intersectionRatio` is 0, and
  `boundingClientRect` and `intersectionRect` are `DOMRectReadOnly`s of
  zeros. Nothing is reported after that. A test that needs an element to
  come into view still mocks `IntersectionObserver`, or makes the entries it
  needs with `new IntersectionObserverEntry({...})`.
- **`rootBounds`** is the root's area grown by `rootMargin`: the viewport
  (`innerWidth` × `innerHeight`) with no root or a document root, and 0 × 0
  with an element root. Percentages in `rootMargin` are of that area's
  width for left and right and of its height for top and bottom, as
  Chromium and Firefox resolve them (the standard's text says the width for
  all four).
- **When:** at the next rendering update, after the ResizeObservers of that
  update (which come after the `requestAnimationFrame` callbacks). The
  entries of all observers are queued first, then each observer with
  entries is called, in the order the observers were made; `takeRecords()`
  takes an observer's queued entries, and that observer is then not
  called. Errors in callbacks are reported as for ResizeObserver.
- **Options** are read and checked as the standard says: `rootMargin` and
  `scrollMargin` take one to four lengths in `px` or `%` (anything else
  throws a `SyntaxError` `DOMException`) and read back as four
  (`'0px 0px 0px 0px'`); `threshold` values must be between 0 and 1
  (`RangeError`) and `thresholds` is sorted; `trackVisibility: true` raises
  `delay` to at least 100.
- Observing an element it observes already does nothing; after
  `unobserve()` or `disconnect()`, observing it again reports it again.
- In fast mode (no isolation), observations an earlier test file left
  unreported are dropped.

### dialog

The `<dialog>` element exists in every jsdom, with only its `open`
attribute. The `dialog` option adds its methods:

- **`show()` and `showModal()`** add the `open` attribute and focus the
  dialog's content: the dialog itself if it has `autofocus`, else its first
  focusable element with `autofocus`, else its first element that is
  focusable with Tab (not `tabindex="-1"`), looking into shadow roots made
  with `delegatesFocus`, else the dialog itself. `showModal()` throws an
  `InvalidStateError` for a dialog that is open but not modal, not in a
  document, or in a document without a window (one from
  `createHTMLDocument()`); `show()` throws one for a modal dialog.
- **`close(returnValue)`** removes `open`, sets `returnValue` when one is
  given, puts focus back on the element focused before the dialog opened
  (when focus is in the dialog, or the dialog was modal), and fires
  `close` in a task (`await` a timer, or advance fake timers, to see it).
- **`requestClose(returnValue)`** fires a `cancel` event that a listener can
  cancel; unless it is canceled, the dialog closes with that value. It does
  nothing for a dialog not in a document with a window, or when called from
  that dialog's own `cancel` listener.
- **`closedBy`** reads the `closedby` attribute (`any`, `closerequest` or
  `none`); without a valid one it is `closerequest` for a modal dialog and
  `none` otherwise.
- **Limits:** there is no top layer, so a modal dialog does not make the
  rest of the page inert, and `:modal` matches nothing; no `beforetoggle`
  or `toggle` events; pressing Escape does not close a dialog (browsers
  ignore key events a script dispatches, which is how user-event and
  Testing Library press keys). A modal dialog removed from the document
  stops being modal.

### scrollIntoView

Component libraries call `element.scrollIntoView()` (Radix, Vuetify,
floating-ui), and jsdom has no such method, so test setups stub it. With
the `scrollIntoView` option warpdom has it:

- **Nothing scrolls**, as there is no layout: no `scroll` events, and
  `scrollTop` and `window.scrollY` stay 0. It returns `undefined`, as
  browsers do.
- **The argument is checked** as the standard says: a boolean, or an
  options object whose `behavior` (`auto`, `instant`, `smooth`), `block`
  and `inline` (`start`, `center`, `end`, `nearest`) and `container`
  (`all`, `nearest`) must be valid names, or it throws a `TypeError`.
- A test that spies on it (`vi.spyOn(Element.prototype, 'scrollIntoView')`)
  works without first assigning a stub.

### structuredClone

jsdom's window has no `structuredClone`. Under Vitest, Node's global one
usually fills in; under Jest, whose test globals are the window, code gets
`structuredClone is not defined`. With the `structuredClone` option the
window has its own:

- **Made in the window's realm.** The clone's objects come from the test's
  realm (Jest's VM context), so `structuredClone(value) instanceof Array`
  and `toEqual` work there, which a clone made by Node's own function
  would not.
- **What is cloned** is what HTML's structured clone algorithm clones:
  primitives (not symbols), `Boolean`, `Number`, `BigInt` and `String`
  objects, `Date`, `RegExp` (not its `lastIndex`), `ArrayBuffer`
  (resizable ones keep their maximum), typed arrays and `DataView`, `Map`,
  `Set`, arrays (holes kept), errors (`Error` and its six standard kinds,
  with message and stack), `DOMException`, and plain objects (their own
  enumerable string-keyed properties; prototypes, getters and
  non-enumerable properties are not kept, getters are read). Shared and
  cyclic references stay shared and cyclic. Of warpdom's own objects,
  `Blob`, `File`, `DOMRect` and `DOMRectReadOnly` are cloned.
- **What throws** a `DataCloneError`: functions, symbols, DOM nodes,
  documents, events, windows and warpdom's other platform objects,
  `Promise`, `WeakMap`, `WeakSet`, `WeakRef`, `SharedArrayBuffer`, and
  detached buffers.
- **`transfer`** takes `ArrayBuffer`s (no other transferables): the clone
  takes their bytes and they are detached, only once the whole value has
  been cloned.
- **Limit:** a `Proxy` is not detected (JavaScript cannot tell one
  apart); browsers throw. A proxy of an ordinary object or array is
  cloned as one, from its own enumerable properties read through the
  proxy. A proxy of a built-in with internal data (`Map`, `Set`, `Date`,
  ...) fails the built-in's checks and is cloned as a plain object, so
  that data (entries, time value) is lost.

### webAnimations

jsdom has no `element.animate()`; code that calls it (component libraries'
transitions, Storybook's story freezer, which pauses or finishes
`document.getAnimations()`) needs a stub. With the `webAnimations` option
the window has the Web Animations API, written from the specification:

- **Timing model:** `delay`, `endDelay`, `fill`, `iterationStart`,
  `iterations`, `duration`, `direction` and `easing` (keywords,
  `cubic-bezier()` and `steps()`), checked as the specification says, and
  `getComputedTiming()`'s phase-based `progress`, `currentIteration`,
  `localTime`, `activeDuration` and `endTime`.
- **Keyframes** in both forms (a list, or `{ opacity: [0, 1] }`) with
  offsets, easings and composite operations; `getKeyframes()` gives each
  one's `computedOffset`.
- **Animations:** `play()`, `pause()`, `finish()`, `cancel()`,
  `reverse()`, `updatePlaybackRate()`, `persist()`, `currentTime`,
  `startTime`, `playbackRate`, `playState`, `pending`, the `ready` and
  `finished` promises, and `finish` and `cancel` events
  (`AnimationPlaybackEvent`).
- **Time:** `document.timeline.currentTime` is `performance.now()`. As in
  a browser, a play or pause takes effect at the next animation frame
  (`pending` until then, when `ready` resolves). During playback, an
  animation's `finished` promise resolves at the first frame after its
  end, so `await animation.finished` waits that long in real time; its
  `finish` event fires one frame later, as in a browser. A seek that
  puts the animation in the finished state does not wait for a frame:
  `finish()` resolves `finished` at once (its callbacks run in a
  microtask), and setting `currentTime` or `startTime` past the end
  resolves it in a microtask, so `finish()`'s callbacks run first. The
  `finish` event still waits for the next frame. Setting `currentTime`
  past the end of a paused animation keeps it paused, and `finished`
  stays pending; setting `startTime` far enough back unpauses it into
  the finished state and resolves `finished`.
- **`getAnimations()`** returns the relevant animations (running, paused,
  or finished and filling), in the order they were made.
- **No effect on styles:** warpdom does not render, so an animation does
  not change `getComputedStyle()` while it runs. `commitStyles()`,
  replacement of finished animations (`replaceState` stays `'active'`
  unless `persist()` is called; there are no `remove` events), CSS
  animations and transitions (`CSSAnimation`, `CSSTransition`), scroll
  timelines and `linear()` easing are not implemented.

