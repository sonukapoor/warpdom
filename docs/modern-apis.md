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
