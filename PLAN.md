# warpdom plan

> This plan lives in the warpdom repository (github.com/sonukapoor/warpdom,
> public since 2026-10-14) since 2026-10-09. Measurement tools and
> reports stay in the dom-api-tracer repository; `docs/...` paths below that
> are not in this repo refer to it.

## Goal

A new DOM implementation for JavaScript testing: faster than happy-dom, with
near-jsdom spec correctness, shipped as a drop-in Vitest/Jest environment.
Long term: replace jsdom and happy-dom for unit tests, then expand to SSR and
edge runtimes (the core must not depend on Node built-ins).

Adoption evidence matters as much as code: reproducible benchmarks, public
WPT conformance numbers, and real projects migrating.

## Roadmap

Revised 2026-10-17. The aim is to become the default DOM for unit tests. That
takes more than API count: switching must be risk-free, warpdom must be clearly
faster, more complete than jsdom, used in public by well-known projects,
built into the test runners, and maintained in a way large projects can rely
on. "All APIs" is not the goal: without a rendering engine, real layout,
canvas drawing, WebGL or media cannot be meaningful (that is what Vitest's
browser mode is for). The goal is the most complete DOM for unit tests:
every API that makes sense without layout, behaving as the standards say.

Done so far (stages 1-3 of the original plan):
- **Measure:** dom-api-tracer traced DOM API use across the corpus
  (see Corpus).
- **Build:** this repository, an independent implementation of the WHATWG
  and W3C standards that reproduces each jsdom version's observable behavior.
- **Prove:** the JWE paper (submitted 2026-10-16), public WPT numbers and
  benchmarks on 25 real suites; drop-in 1.2-1.9x faster than jsdom on the
  tuning suites, 4.5x on Ant Design.

Milestones from here, each with its exit criterion:

**M1: Parity with jsdom (0.1.x).** warpdom's API set includes jsdom's for
every modeled jsdom version, and every measured suite gives jsdom's results.
- #1-#4: crypto, TextEncoder/TextDecoder, Blob/File, performance (done,
  0.1.5).
- #23, #25, #27, #28, #32: console, URL, URLSearchParams, Headers,
  WebAssembly (branch feat/parity-group1, 2026-10-18 below).
- #20, #31, #33, #34, #52-#54, #56-#59, #65, #66: ElementInternals,
  PromiseRejectionEvent, BlobEvent, PageTransitionEvent, the device
  motion member interfaces, the plugin API, media track lists,
  CSSMediaRule.matches, CSSNestedDeclarations (branch fix/misc-parity,
  2026-10-19 below).
- #26: WebSocket, the host's (branch fix/websocket-window, 2026-10-19
  below). #22, #30: XMLHttpRequest, on by default (decided 2026-10-19;
  branch feat/xhr, 2026-10-20 below).
- #67, #68, #69, #77: XPathException, getSVGDocument(), event handlers per
  version, Window member kinds and prototype chain, `<search>` and
  `<selectedcontent>` (branch fix/small-parity, 2026-10-20 below).
- #18: a CI test that warpdom's window has every interface and member jsdom's
  has, per version, so a gap cannot reappear unnoticed. Test in place (branch
  test/jsdom-api-superset, 2026-10-19 below); its KNOWN list holds what is
  still open.
- #19: WPT on all test-DOM-relevant areas by default, results published.
- #17: the DOMParity audit is automated: the weekly upstream watch
  (scripts/api-gaps.mjs) opens one parity issue per interface with gaps
  (at most 15 a run, largest first) and keeps one "Beyond jsdom" checklist
  of core APIs only other test DOMs have, for M2. 2026-10-17 data: 41 parity
  interfaces beyond #1-#4 (ElementInternals, SVGSVGElement, XMLHttpRequest,
  console, URL, URLSearchParams, WebSocket, Headers, ...), 119 checklist items.
- #13 (done), #14, #15: differences found while adopting (Ant Design,
  Element Plus on jsdom 16, Storybook on happy-dom); #80: Mantine (the user
  agent style sheet, branch fix/mantine-floating-ui, 2026-10-20 below).
- Exit: #18 green on every jsdom version; 0 unexplained differing tests in
  the corpus and the adoption projects; DOMParity's "Test DOM core" coverage
  for warpdom at or above jsdom's (2026-10-17: 52.8% vs 57.1%).

**M2: Modern APIs, opt-in (0.2).** The web APIs jsdom lacks, written from the
standards, behind an opt-in so default results stay jsdom's.
- #5: the opt-in design (an environment option, per API and all at once):
  option `modernApis` (2026-12-06), true or a list of names.
- #6-#12: matchMedia (done 2026-12-06), ResizeObserver (done 2026-12-06), IntersectionObserver, dialog
  show/showModal/close, scrollIntoView, Web Animations, structuredClone; then
  the remaining core gaps that DOMParity (#17) lists, by measured usage.
- Each API ships with its WPT area passing (as far as possible without
  layout) and a note in docs on what "without layout" means for it.
- Exit: with the opt-in on, warpdom has the highest "Test DOM core" coverage
  of all test DOMs on DOMParity, with behavior checks passing.

**M3: Modern APIs on by default (0.3 or 1.0).** After the opt-in has been
used in real projects for at least one release cycle without regressions,
turn it on by default for new installs (or per jsdom profile: projects that
pin an old jsdom version keep the old API set). Documented as a breaking
change, with `warpdom migrate` and `warpdom compare` showing any test whose
result would change.
- Exit: the corpus and the adopted projects show no unexplained result
  changes with the APIs on.

**M4: Adoption.** Projects running their tests on warpdom in public. The
traction plan below (2026-10-21) sets the order of work.
- Lesson (2026-10-21): two large libraries declined adoption PRs, Vuetify
  ("1-2 years if it gets enough traction") and Mantine ("not while warpdom is
  pre-1.0"). Libraries are conservative; applications, which pay for CI
  minutes, are where test environments get switched (the public switches to
  happy-dom were Gitea, cylc-ui, pulfalight, Element Web). First merged
  adoptions: applications whose jsdom unit jobs set their CI time.
- A full switch replaces jsdom completely (no two DOM packages). A
  non-blocking side job that runs `warpdom compare` next to jsdom is also
  acceptable: it keeps jsdom and reports result differences and time saved
  on every run.
- Open PRs: MUI, Radix, handsontable, floating-ui, downshift (and the
  solid-primitives bug fix). Closed: Vuetify, Mantine, Ant Design (bot).
- Exit: at least ten well-known projects running on warpdom, with their CI
  time saved documented.

**M5: Documented and widely used with the test runners.** Vitest does not add
or promote further built-in environments (a maintainer on
vitest-dev/vitest#7842, closed as not planned), so the goal is not a built-in
`environment: 'warpdom'` but: warpdom in Vitest's ecosystem CI
(vitest-dev/vitest-ecosystem-ci, run three times a week and visible to the
Vitest team), listed in awesome-vitest (done) and awesome-jest, and used by
the projects of M4.

**M6: Sustainable maintenance.** What large projects ask before depending on
a single maintainer: GitHub Sponsors (live 2026-10-17), contributor docs and
labeled issues, a release process with the weekly upstream watch, security
policy, and more maintainers over time. What 1.0 means and needs, and the
support policy: docs/road-to-1.0.md, docs/stability.md and SECURITY.md
(2026-10-21 below).

**Later:** SSR and edge runtimes (the core already avoids Node built-ins).

## Traction plan (2026-10-21)

Why: the adoption PRs showed that numbers alone don't convince maintainers;
what they ask for is maturity (1.0; its criteria are proposed in
[#99](https://github.com/sonukapoor/warpdom/pull/99), docs/road-to-1.0.md)
and traction (other users). This plan builds both. Research of 2026-10-21;
status updated as items land.

| # | Action | Effort | Why | Status |
|---|---|---|---|---|
| 1 | Publish from GitHub Actions with npm trusted publishing and provenance | ~1 h + one-time npm setup by Sonu | jsdom, happy-dom and Vitest publish with provenance; it's the first thing a security review checks | PR in progress |
| 2 | OpenSSF Scorecard action, actions pinned to SHAs, branch protection on main; optionally the OpenSSF Best Practices badge | 2-3 h | Visible trust signals for a single-maintainer project | PR in progress: Scorecard workflow and badge, every action pinned to a commit SHA except CVE Lite CLI (`@v1` on purpose), Dependabot for actions, CVE Lite dependency scan in CI (2026-10-21: no known vulnerabilities). Branch protection and the Best Practices badge are Sonu's settings |
| 3 | A `warpdom compare` GitHub Action for a non-blocking side job (keeps jsdom, posts result differences and time saved) | 1-2 days | The cheapest yes for a conservative maintainer; builds evidence on their own suite over time (precedents: eslint-plugin-oxlint next to ESLint, rolldown-vite, react-compiler-healthcheck) | Open |
| 4 | First adoptions in applications whose jsdom unit jobs set CI time (candidates below); open a PR only after `compare` shows zero differences and a measured speedup | ~1 day each | Applications switch test environments; libraries wait | Open |
| 5 | Join Vitest's ecosystem CI (a `tests/warpdom.ts` like vitest-pool-example; its helpers assume pnpm) | ~½ day | Runs against Vitest main three times a week, visible to the Vitest team | Open |
| 6 | Add warpdom to awesome-jest (jest-community/awesome-jest, "Environments") | 15 min | Lasting discoverability for Jest users | Open |
| 7 | "Show and tell" in Vitest Discussions and the Vitest Discord: the reproducible benchmark, WPT numbers, `npx warpdom compare`, and where warpdom loses | ~2 h | Early users from the right audience, within Vitest's "custom environments are fine" stance | Open |
| 8 | Bus factor and 1.0: road to 1.0 and stability policy ([#99](https://github.com/sonukapoor/warpdom/pull/99)), CONTRIBUTING with labeled good first issues, a second npm maintainer when possible | ongoing | Exactly what the "pre-1.0" answers point at | 1.0 doc in review |

Candidate applications (jsdom unit suites that dominate CI shards; job
minutes from one default-branch run, including install):

| Project | Runner | Unit DOM jobs | Note |
|---|---|---|---|
| n8n-io/n8n | Vitest, `environment: 'jsdom'` | ~63 job-min (4 frontend shards x 2 Node) | |
| grafana/grafana | Jest, `testEnvironment: 'jsdom'` | ~49 job-min (16 shards) | |
| mattermost/mattermost | Jest, `testEnvironment: 'jsdom'` | ~32 job-min (4 shards) | |
| apache/superset | Jest, custom environment extending jsdom | ~37 job-min (8 shards) | |
| getsentry/sentry | Jest, custom jsdom-based environment | ~32 job-min (16 shards) | needs an extendable warpdom environment |
| backstage/backstage | Jest, jsdom + @jest/environment-jsdom-abstract | not comparable | needs an extendable base; its CI skips tests that passed before (success cache; pull requests also test only changed packages), so a default-branch run has no DOM job-minutes to compare (2026-10-21, run 39624431674: 2 jobs, test step 11-14 s) |
| RocketChat/Rocket.Chat, twentyhq/twenty, PostHog/posthog | Jest, jsdom | smaller or mixed | |
| excalidraw/excalidraw, mastodon/mastodon | Vitest, jsdom | 2-3 min | small savings, well-known |

Product work this implies: an extendable environment for projects that
subclass jsdom's (Sentry, Superset, Backstage), and the compare Action (3).

Current numbers to beat (2026-10-21): 4 stars, about 420 npm downloads a
month, one maintainer. A competitor, vitest-environment-rsdom ("drop-in jsdom
replacement accelerated with Rust"), appeared on 2026-10-09.

## Adoption plan after the library declines (2026-10-23)

Why: Vuetify (closed), Mantine (closed 2026-10-21) and MUI
([mui/material-ui#49502](https://github.com/mui/material-ui/issues/49502),
on hold 2026-10-23) accepted the speed and parity numbers and declined a
young dependency in their test stack. MUI also said it may drop jsdom for
real-browser tests. So the next stretch is about being a safe dependency,
not about more speed or parity. This plan extends the traction plan above
and is worked through in order.

Positioning: warpdom is for projects that keep a simulated DOM in their
unit tests for speed: applications, mid-size libraries and Jest users.
Projects moving their DOM tests to real browsers are not the audience.

Outreach rules until 1.0, or until two or three projects run warpdom in
CI:
- No new adoption PRs to large libraries (Ant Design, Radix, React
  Spectrum and similar). Open RFCs and PRs (MUI) stay open and quiet: no
  pushes, rebases or pings; one short reply where a maintainer answered.
  Ant Design #59606 is not reopened for now.
- Go back to a library only with a concrete trigger: 1.0, or a named
  project that has run warpdom in CI for a few months.
- Applications first, after `compare --rounds 3` (or more) on their own
  suite shows zero differences with nothing left out (no files or projects reported as not
  compared or not run, no flaky baseline or warpdom results; check the Vitest grouping
  caveat in the README) and a measured speedup.

| # | Step | Why | Status |
|---|---|---|---|
| A1 | Release 0.1.8, the first from CI with npm provenance | The release history and provenance are the first maturity signals | Waiting on #118 (Ant Design regression from #103) and merges |
| A2 | Release every one to two weeks, small, with release notes | A steady npm history answers "two weeks old" | Starts after 0.1.8 |
| A3 | README: how warpdom is verified (black-box measurement against 19 jsdom versions, WPT, the corpus of 20+ real suites run before every merge, review on every change, benchmarks on every PR) | Answers the quality concern behind "mostly AI generated" with evidence, not argument | Open |
| A4 | Publicly checkable compatibility: DOMParity and WPT pass rates updated automatically | "Same results as jsdom" becomes something anyone can check | DOMParity live; automation open |
| A5 | The compare GitHub Action (traction item 3): a non-blocking job that runs a project's suite on jsdom and warpdom and reports differences and time saved | Evidence on other projects' own CI without asking for a decision | Open |
| A6 | Applications (traction item 4): screen n8n, Grafana, Mattermost and Superset by jsdom unit-test CI time, run `compare`, then one carefully measured PR | Applications care about CI minutes and adopt younger tools | Open |
| A7 | Easy way back: document an opt-in setup with a one-line revert, and the compare mode as a safety net | Lowers the cost of saying yes | Open |
| A8 | Cascade parity found while fixing #117: #121 (jsdom 20 to 28.0 ignore specificity), #122, #123; found with #121: #136, #137, #138 | Suites on jsdom 26/27, Ant Design among them | #121 in review (fix/document-order-cascade) |

The MUI reply (to be posted by Sonu) accepts the hold, leaves the draft
PR open, and names the 1.0 criteria as the bar.

## Product

**warpdom: a DOM for unit tests that loads almost instantly and behaves like
jsdom**, shipped as a drop-in Vitest and Jest environment. An independent
implementation of the WHATWG DOM/HTML standards (not a fork or wrapper),
jsdom-compatible where tests can observe it, scoped by measured usage.

## Status

Stage 1 data collection is complete (2026-10-08): 20 projects, 4,151 test
files, ~80,000 tests, jsdom and happy-dom, traced with the final tracer on
Node 22.23.3; every project passes the same tests with and without the
tracer. First report draft: `docs/stage1-report.md` (figures from
`scripts/report-data.mjs`).

Corpus result (`.corpus/report/`, regenerate with the harness):

- 1,159 DOM members used. The catalog (7,431) is the union of several jsdom
  and happy-dom versions, so per-environment coverage is the fairer figure
  for the report.
- 1,148 members used; per environment 17.1% of jsdom's catalog, 17.4% of
  happy-dom's. 165 members are used by at least half of the projects
  ("core"); 815 by at least two.
- 56 members cover 90% of the 282M recorded operations; 8 cover 50%. Three
  projects (AG Grid, React Spectrum, Mantine) make 76% of operations, so the
  report ranks members with every project weighted equally.
- Used by every project except Svelte's runtime suite (which reads almost
  nothing outside its own compiled output): `Document#body`,
  `Document#createElement`, `Node#appendChild`,
  `EventTarget#addEventListener`, `Node#parentNode`, `Element#setAttribute`,
  `Element#getAttribute`, `Element#querySelectorAll`, `Node#nodeType`,
  `Element#attributes`, `Element#innerHTML`, ...
- `window#navigator` is read by all 20, probably environment detection in
  test tooling (runner and library code is counted).
- Raw operation counts are concentrated in a few files and suites (see the
  Testing Library `waitFor` finding and the grid findings below).
- Tracer overhead: mostly 0-20%; Jest + jsdom suites with heavy DOM work
  up to ~2x (Handsontable core 2.1x, Mantine 1.9x).

## Corpus

Run with `node scripts/trace-corpus.mjs --repos-dir ~/Projects`. Why each
package is included or excluded is in the `notes` field of `corpus/corpus.json`.

Same-status survey on warpdom (2026-10-11, after the jsdom profile, cookies,
base URLs, FileReader, AbortSignal, trusted events, window operations and
targets): tests whose status differs from jsdom's. 0 in react-hook-form,
Vuetify, svelte, floating-ui, emoji-picker-element, analog, Radix, MUI,
CopilotKit. react-spectrum 1 (304 a day earlier; left: CSS value validation,
ProgressBar width undefined%). handsontable 16 (CSS value validation).
ark-ui 1 (Editable: a typing race that fails about 1 run in 3 under load).
solid 1 (fails on jsdom too in some file orders, isolate: false). ariakit:
9 tests fail on jsdom and pass on warpdom (proxy defineProperty, a
CompositionEvent view check).

Latest survey (after CSS validation, lazy interfaces, the range fast path,
XML, WebIDL collections, CSSOM, DOM methods and the html/dom work; main at
8a78ca5): 0 differences in react-spectrum, react-hook-form, Vuetify, svelte,
floating-ui, emoji-picker-element, analog, Radix, MUI, CopilotKit (its local
checkout lacks some package builds: 231 files fail to load on both DOMs).
handsontable 3 (all in jsdomThemeCssFilter.unit.js: a jsdom style sheet
parse error warpdom deliberately does not reproduce). ark-ui 1 (NumberInput
largeStep, fails on jsdom too with the current checkout). solid 1 (as
above). ariakit 9 (as above).

| Project | Framework / kind | DOM | Status (2026-10-08) | Files | Tests | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| floating-ui | React, Vue positioning | jsdom | traced | 24 | 340 | |
| solid | Solid runtime | jsdom | traced | 27 | 482 | `isolate: false` |
| analog | Angular | jsdom | traced | 18 | 194 | needs release build; 1 package browser-only |
| CopilotKit | React, Vue, Angular, web components | jsdom | traced | 327 | 3,860 | needs build; some files fail in both runs |
| handsontable | data grid | jsdom | traced | 554 | 8,082 | core + React/Vue/Angular wrappers |
| ag-grid | data grid | happy-dom | traced | 717 | 11,694 | release branch b36.2.0 |
| material-ui | React design system | jsdom | traced | 266 | 6,770 | needs Node >= 22.23.3 |
| ariakit | React + Solid a11y | happy-dom (+ some jsdom files) | traced | 264 | 1,857 | |
| element-plus | Vue design system | jsdom (+ some happy-dom files) | traced | 161 | 2,634 | |
| ngx-formly | Angular forms | happy-dom (Jest) | traced | 60 | 854 | |
| kobalte | Solid headless | jsdom | traced | 23 | 192 | one early run showed 182 vs 189 passing; all later runs 189/189 |
| radix-primitives | React headless | jsdom | traced | 45 | 982 | |
| react-hook-form | React forms | jsdom (Jest) | traced | 124 | 1,515 | |
| vuetify | Vue design system | jsdom | traced | 73 | 947 | browser project excluded |
| svelte | Svelte runtime | jsdom | traced | 9 | 7,879 | coarse: few files, many samples |
| react-spectrum | React design system, a11y | jsdom (Jest) | traced | 384 | 8,456 | |
| emoji-picker-element | web component, shadow DOM | jsdom | traced | 31 | 160 | only jsdom-tested WC library found |
| mantine | React design system | jsdom (Jest) | traced | 727 | 17,861 | TS Jest config; tracer overhead 1.9x |
| nuxt-ui | Vue/Nuxt design system | happy-dom | traced | 143 | 4,056 | needs `dev:prepare` |
| ark-ui | React/Vue/Solid/Svelte headless | happy-dom + jsdom | traced | 174 | 1,245 | needs bun 1.4 (via npx) |
| taiga-ui | Angular design system | jsdom (Jest) | deferred | | | needs Node >= 26 and an Nx build |
| motion | React | | candidate | | | Jest, not installed |
| preact | Preact | | rejected | | | Vitest browser mode |
| cve-lite-cli `examples/*` | - | | rejected | | | lockfile-only fixtures |
| Angular Material, Chart.js | Angular, - | | rejected | | | Karma (real browser) |

All traced projects pass the same tests with and without the tracer. Every
project was (re-)traced on 2026-10-08 with the final tracer on Node 22.23.3.

**Shortlist (2026-10-07 survey of 45 repos on GitHub; not cloned yet).**
Verdicts are from configs only; builds and per-file environments unverified.

| # | Project | Framework / kind | Runner, DOM | Notes |
| --- | --- | --- | --- | --- |
| 1 | mui/material-ui | React design system | Vitest, jsdom | ~380 files; needs `TEST_SCOPE=node`, `TZ=UTC` |
| 2 | adobe/react-spectrum | React design system, a11y | Jest, jsdom | ~460 files; yarn 4; `STRICT_MODE=1 VIRT_ON=1` |
| 3 | ariakit/ariakit | React + Solid a11y | Vitest, **happy-dom** | ~480 files |
| 4 | element-plus/element-plus | Vue design system | Vitest, jsdom | ~160 files |
| 5 | nuxt/ui | Vue/Nuxt design system | Vitest, **happy-dom** | ~150 files; `--project vue`; may need `nuxt prepare` |
| 6 | chakra-ui/ark | React/Vue/Solid/Svelte headless | Vitest, happy-dom (React, Vue), jsdom (Solid, Svelte) | ~176 files; bun |
| 7 | mantinedev/mantine | React design system | Jest, jsdom | ~725 files; `jest.config.ts` |
| 8 | taiga-family/taiga-ui | Angular design system | Jest, jsdom | ~300 files; config in package.json, run via nx |
| 9 | ngx-formly/ngx-formly | Angular forms | Jest, **happy-dom** | ~60 files; first Jest + happy-dom suite |
| 10 | react-hook-form | React forms | Jest, jsdom | ~124 files; `TEST_ENV=web` |
| 11 | sveltejs/svelte | Svelte runtime | Vitest, jsdom (per-file comment) | ~20 files driving ~2,300 samples; coarse per-file data |
| 12 | radix-ui/primitives | React headless | Vitest, jsdom | ~45 files |
| 13 | vuetifyjs/vuetify | Vue design system | Vitest, jsdom | ~73 unit files; `--project unit` |
| 14 | primevue or reka-ui | Vue | Vitest, jsdom | ~80 files each |
| 15 | kobaltedev/kobalte | Solid headless | Vitest, jsdom, no-isolate | ~42 files |
| 16 | vuejs/core | Vue runtime | Vitest, jsdom | ~32 files; `--project unit-jsdom` |
| 17 | ant-design/ant-design | React design system | Jest, jsdom | ~640 files; huge |
| 18 | emoji-picker-element | vanilla custom element, shadow DOM | Vitest, jsdom | ~31 files; only usable web-component suite found |
| 19 | vueuse or vee-validate | Vue composables / forms | Vitest, jsdom | |

Alternates: chakra-ui, solid-primitives, melt-ui, TanStack/router (build
first), headlessui (Jest 26 / jsdom 16), formkit (build first).

Rejected by the survey: lit, shoelace/webawesome, FAST, LWC, Ionic core
(real browser or Stencil mock-doc); angular/components, ng-bootstrap,
ng-zorro, primeng, spartan (real browser); skeleton, bits-ui components,
primer/react, preact, @preact/signals (Vitest browser mode); formik,
final-form, TanStack table/virtual/form (too little DOM use).

**Gap:** web components and Lit are almost all tested in real browsers, so the
corpus will be thin there (emoji-picker-element, plus CopilotKit's
web-components package).

## Deliberate deviations from jsdom

Where jsdom departs from the standard in ways no realistic test relies on,
warpdom follows the standard. Each has a test. To publish in the docs.

- `DOMException` is an `Error` in the test realm (`e instanceof Error` is
  true), as the standard requires. In Vitest's default pools, jsdom's
  `DOMException` comes from jsdom's own script context, so it is not an
  `Error` there. One known test depends on jsdom's behavior: svelte
  `tests/hydration/test.ts::whitespace-at-block-start` (svelte appends to
  the message of `Error`s only). Decided 2026-10-12: keep the standard;
  matching jsdom would change error handling in every suite.
- `isTrusted` is an accessor on `Event.prototype`, not an own accessor
  of every event as the DOM standard's [LegacyUnforgeable] requires (and
  jsdom has). Defining it per event made `new Event` 2.3x slower (42 -> 96
  ns); only interface-shape checks (WPT idlharness,
  `Event-isTrusted.any.html`) can tell. Decided 2026-10-12 when merging
  feat/wpt-dom: dom/events scores 78.6% instead of 79.75% (jsdom 79.8%).
- `tabIndex` parses the attribute with the rules for parsing integers:
  `tabindex="abc"` gives the element's default (-1 on a div); jsdom gives 0.
- A disabled `fieldset` is not focusable even with a `tabindex`; jsdom
  focuses it.
- A document without a browsing context has `visibilityState` 'hidden'
  (jsdom: 'prerender', no longer a state in the standard), and
  `document.onvisibilitychange` runs (jsdom does not call it).
- A document from DOMParser is cookie-averse (no browsing context):
  `document.cookie` is empty and ignores writes; jsdom gives it a cookie
  store of its own.
- A submit button with `formnovalidate` submits without validating the
  form; jsdom only honors the form's `novalidate`.
- Selectors: a descendant step after `>`, `+` or `~` (`body > div .x`,
  `.a > .m .z`, `body > [id] .x`) matches when more than one ancestor of
  the element matches the compound before it. nwsapi 2.2.22 and 2.2.23
  (jsdom 16 to 22, 23.0 to 23.1 and 24 to 26 when a lockfile has them;
  23.2 and 27 on use @asamuzakjp/dom-selector) can miss the element,
  depending on how those ancestors nest (two nested divs miss, three
  match). Decided 2026-12-08 (#14): keep the standard; it is one nwsapi
  bug in two patch releases, modeling it would need the installed nwsapi
  version and a slower matcher, and the one case seen is Element Plus's
  Select file (`body > div:last-child .el-select-dropdown__item`), pinned
  to happy-dom, run on jsdom only by the corpus harness.
- The `input` event fired by clicking a checkbox or radio button is
  composed; jsdom's is not.
- `Selection.containsNode(node, true)` follows the Selection API's partial
  containment (jsdom returns false for a selection inside the node);
  `Selection.direction` exists (jsdom lacks it).
- Additive, to watch in the corpus: Range `getClientRects()` and
  `getBoundingClientRect()` (CSSOM View) exist and return empty results;
  jsdom lacks them, so code that feature-detects them takes another path.
- An iframe's `getSVGDocument()` returns its content document when that is
  an SVG document, else null (always null: frames never hold SVG
  documents); jsdom 20 to 30 have the method but every call throws a
  TypeError from inside jsdom (2026-10-20, #67).
- An event handler set again after being set to null is registered anew,
  after listeners added since (the standard's own example); jsdom keeps
  its old position.
- `new FormData(form)` skips disabled options, gives `_charset_` the
  encoding and fires `formdata`; jsdom includes them, gives '' and fires
  nothing.
- ShadowRoot has delegatesFocus, slotAssignment, clonable and
  serializable (jsdom lacks the first two).
- A custom element whose constructor threw is "failed" and does not match
  `:defined`; jsdom matches it.
- Namespaced attributes: `#id` and `.class` selectors match only the
  attributes in no namespace (jsdom's selector engine also matches an
  `id` or `class` attribute set with setAttributeNS); `[*|name]` and
  `[|name]` follow Selectors 4 (jsdom 30 matches `[href]` and `[*|href]`
  against any attribute whose qualified name ends in `:href`, and jsdom
  25/26 reject `[|name]`); `dataset` lists only `data-*` attributes in no
  namespace (jsdom includes namespaced ones); `:lang()` reads `xml:lang`
  in the XML namespace (jsdom ignores it).
- XPath follows XPath 1.0 and the DOM standard where jsdom's engine is
  broken: `name()`, `namespace-uri()`, `lang()` and `local-name()` in
  predicates work (jsdom throws), prefixed name tests match by namespace
  (jsdom matches nothing), `substring()` rounds per the spec (jsdom:
  `substring("12345", 0, 3)` is "5"), numbers never use exponents and
  "1e3" is NaN, an unresolvable prefix is a NamespaceError (jsdom returns
  an empty result), syntax errors are SyntaxError DOMExceptions (jsdom: a
  plain Error), result types and contexts are converted as WebIDL says
  (jsdom rejects `'1'` as a type), `createNSResolver(node)` returns the node
  (jsdom 30 throws), results have their class strings
  (`[object XPathResult]`). Kept from jsdom (tests can see it): an
  unprefixed element name test matches elements in any namespace and any
  case (so `//svg` and `//entry` in an Atom document find elements, as in
  jsdom; the HTML standard matches only HTML elements, lowercased, and
  elements in no namespace); iterators are invalidated by tree and
  attribute changes in the jsdom 30 profile only (jsdom 25/26 never
  invalidate them).
- Additive: `innerText` and `outerText` exist on HTMLElement (jsdom 25 to
  30 have neither, so there assignments are expandos and reads give
  `undefined`; see the 2026-10-12 section below).
- Element interfaces and reflected attributes come from the current
  standard's IDL, with reflections jsdom lacks (srcset, relList, sandbox,
  ...) present; but `<menuitem>` (#51), `<search>` and `<selectedcontent>`
  (#69, 2026-10-20) are HTMLUnknownElement and there is no
  HTMLSelectedContentElement, as in jsdom 20 to 30. Not `inert`:
  libraries feature-detect it (react-aria then uses the inert attribute
  instead of aria-hidden) and warpdom does not implement inertness, so it
  is left out, as in jsdom (src/reflect.js FEATURE_DETECTED). Members that
  change a library's code path only get added with their behavior.
- Media elements' buffered/played/seekable are TimeRanges (start/end throw
  IndexSizeError out of range) and `error` is null; jsdom gives plain
  objects returning 0, and undefined.
- `document.write` appends to the document's input stream (several writes
  between open() and close() add up); jsdom replaces the document with
  each chunk.
- `postMessage(message, '/')` is delivered ('/' is the window's own
  origin); jsdom drops it.
- The details `toggle` event is a ToggleEvent (oldState, newState); jsdom
  fires a plain Event. The ToggleEvent global, as those of the other
  interfaces jsdom does not expose yet, only with option beyondJsdom
  (#208; docs/jsdom-versions.md).
- A removed iframe's `contentWindow` and `contentDocument` are null (its
  window is discarded); jsdom keeps returning the old ones.
- After a fragment navigation `history.state` (and popstate's `state`) is
  null; jsdom leaves it undefined.
- Clicking an `<a>` without `href` does nothing; jsdom navigates to the
  document's URL without its fragment.
- getComputedStyle does not apply a disabled style sheet (jsdom does).
  (It no longer expands `flex-flow`: as in jsdom, flex-flow, gap,
  overflow, border-radius, inset, outline and the other shorthands jsdom
  does not expand leave their longhands unset; issue #36.)
- `option.form` is its select's form owner (jsdom: the nearest ancestor
  form), and the list of options follows the standard's current
  definition (options nested in other elements inside the select count).
- XML: the HTML serializer (innerHTML, outerHTML) writes a processing
  instruction as `<?target data>` and an element in the HTML, SVG or
  MathML namespace by its local name (`h:div` as `<div>`), as the HTML
  standard says; jsdom leaves processing instructions out and keeps the
  prefix. `wholeText` includes adjacent CDATA sections (they are Text
  nodes); jsdom stops at them. DOMParser reads single-quoted entity values
  in a doctype's internal subset and expands character references in them
  (XML 1.0 4.5); jsdom gives a parsererror document, or keeps the
  reference as text. The text of a parsererror element
  (`line:column: message`) has other messages and positions than jsdom's.
- NodeIterator follows the pre-removing steps, also for nodes its own
  filter removes (WPT NodeIterator-removal: 25/25; jsdom 6/25).
- CSSOM rule lists follow CSS Cascade/Namespaces: @import and @namespace
  rules after other rules, and inside grouping rules, are dropped (jsdom 29
  and 30 keep the late ones; 27.1 to 28 drop an @import after a @namespace
  only while that @namespace is the sheet's first rule and no @layer
  statement has followed it, #393); keyframes outside 0%-100% are dropped (jsdom keeps
  120%); invalid @page selectors drop the rule (jsdom keeps `@page foo
  :left`); insertRule('{}') is a SyntaxError (jsdom 30 inserts it).
- `new CSSStyleSheet({ media, disabled, baseURL })` applies its options
  (jsdom ignores them); an invalid baseURL throws NotAllowedError.
- @page rules are grouping rules with CSSMarginRule children and a
  CSSPageDescriptors style that keeps size, page-orientation, marks and
  bleed (jsdom 30 has neither interface and drops size).
- Style declarations' indexed properties (style[0]) are writable data
  properties, as in jsdom 26; jsdom 30 makes them read-only (read-only
  ones made every style write ~15% slower).
- MediaList normalization (lowercase, "not all" for invalid queries) is
  jsdom 30's in every profile; jsdom 26 kept media text as written, so the
  jsdom 26 profile also applies `@media SCREEN` rules (jsdom 26 matched
  "screen" case-sensitively).
- An element in the HTML, SVG or MathML namespace with a prefix
  (`createElementNS(HTML, 'h:div')`) serializes with its local name, as the
  HTML serialization algorithm says; jsdom writes the qualified name.
- MutationObserver follows the DOM standard where jsdom does not:
  transient registered observers (a removed subtree stays observed through
  the old ancestors' subtree registrations until observers are next
  notified), observers notified in the order they were created, and an
  `attributeFilter` that lets no namespaced attribute through.
- The directionality (`:dir()`, the computed `direction`, form
  submission's dirname) follows the current HTML standard in every jsdom
  profile: elements in a shadow tree take their host's directionality
  (jsdom 30: ltr), a dir=auto slot skips assigned elements with a dir
  attribute and bdi elements (jsdom 30 reads their text), and dirname
  gives the control's directionality (jsdom reads only its own dir
  attribute, so an inherited or dir=auto rtl gives ltr). jsdom 26's
  `:dir()` (a bdi without strong characters takes its parent's direction,
  input values ignored, results stale after changes) is not emulated;
  before this warpdom matched neither `:dir(ltr)` nor `:dir(rtl)`.
- `translate` inherits through non-HTML elements (jsdom 30 gives
  undefined for an HTML element inside SVG), and `:lang()` reads `lang`
  in no namespace only on HTML and SVG elements, `xml:lang` (XML
  namespace) first.
- `document.getElementsByName` returns only HTML elements, as the HTML
  standard says; jsdom (26 to 30) also returns SVG and other elements with
  a name attribute.
- Document named properties (jsdom 30 profile) are own accessor
  properties of the document, listed by Object.getOwnPropertyNames in the
  order they appeared; jsdom makes them read-only data properties that
  cannot be deleted or redefined, listed in tree order. Assignment fails
  the same way (TypeError in strict mode). See 2026-10-11, dom-tree
  accessors.
- `document.lastModified` is the current time when read (the source
  file's time is not known); jsdom gives the document's creation time.
- `document.cookie` ignores a cookie string with a NUL (RFC 6265bis);
  jsdom truncates it there (CR and LF still truncate in both).
- USVString reflections (`ping`, `srcset`, `imageSrcset`) replace lone
  surrogates with U+FFFD; jsdom keeps them in `ping`.
- `CSSStyleSheet.ownerNode` in the jsdom 27 and 28 profiles is the owning
  element, as in jsdom 29 and 30. Black box, measured on each release
  (2026-10-12): jsdom 27.0.0 has no ownerNode property, 27.1 and 27.2 give
  null, 27.3 to 28.1 an internal object without `id` (not a Node), 29.0
  and later the element. No realistic code should depend on the 27/28
  behaviors. One known test does: tanstack-query
  `packages/query-devtools/src/__tests__/contexts/PiPContext.test.tsx` "should
  copy parent "#_goober" "textContent" into the PiP mirror when the observer
  fires" (on jsdom 27.4 the mirrored style gets no id, so the test's own
  #_goober is the one updated). jsdom 20 to 26 profiles have no ownerNode
  at all, as those versions.
- No style-sheet parse error is reported to the console. jsdom 16 (with
  cssom 0.4.4) cannot parse CSS nesting: it drops such a sheet and reports
  "Error: Could not parse CSS stylesheet" through `console.error` (as
  handsontable's test helper describes it). warpdom reproduces this in no
  profile. Known tests that depend on it: 3 tests in handsontable
  `handsontable/test/__tests__/jsdomThemeCssFilter.unit.js`, which check
  handsontable's Jest-only filter for that message and expect jsdom to
  report it. They differ in every round at 8630317
  (docs/research/data/ci-2026-10-13-208ad49-RESULTS.md section 7).
- Submit buttons' formAction, formMethod, formEnctype and the document's
  obsolete body colors (fgColor, linkColor, vlinkColor, alinkColor,
  bgColor) exist; jsdom lacks them.
- `FileReader` reads the platform's Blob too (Node's `fetch` responses in
  Vitest's default pools, where fetch is Node's); jsdom's throws "parameter
  1 is not of type 'Blob'". Kept from before warpdom had its own Blob.
- `TextDecoder` labels: only ASCII whitespace is trimmed (Encoding
  standard); jsdom 30 also accepts labels wrapped in NUL, vertical tab or
  non-ASCII whitespace (WPT encoding/api-invalid-label: 3,000+ subtests).
- `TextDecoder` for Big5, EUC-JP, EUC-KR, GBK, gb18030, ISO-2022-JP and
  Shift_JIS is the platform's (ICU in Node): Big5's four two-code-point
  pointers, ISO-2022-JP's ESC error handling, Shift_JIS byte 0x1A and
  Big5 end-of-queue handling differ from the standard and from jsdom
  (13 WPT encoding subtests). Writing these decoders means shipping their
  indexes (hundreds of KB); no measured test decodes these encodings.
- `TextEncoder.encode()` returns an array of the test's realm in every
  profile; jsdom 27.4 returns one of jsdom's own realm (fixed in 28.1), so
  `instanceof Uint8Array` fails there under Jest.
- `URL` and `URLSearchParams` parse and serialize with the platform's
  parser (Ada in Node 22), as the `URL` of Vitest's jsdom environment
  does: IDNA edge cases (WPT IdnaTestV2, toascii, url-origin `xn--`
  hosts) and opaque paths with trailing spaces differ from jsdom's
  whatwg-url. jsdom 23 to 27's `URL.parse()` returns an object that is not
  `instanceof URL` (fixed in 28); warpdom's always is.
- `WebSocket` is the platform's (Node's), not an own interface: sockets,
  their events (MessageEvent, CloseEvent) and errors are Node's, not the
  window's. jsdom's is its own, with real connections too. Decided
  2026-10-19 (option A, below): one test file of one project used it.
- An iframe's `WebAssembly` (and console) is made in warpdom's one realm:
  its `WebAssembly` is the top-level window's realm's, where jsdom gives
  each frame its own realm.
- CSS Nesting in the jsdom 27.1 to 28 profiles: statements of group
  rules in a style rule, nested @starting-style, and a few selectors and
  declaration items differ (docs/differences.md). The 20 to 27.0 and 29
  to 31 profiles match jsdom (2026-12-09 to 2026-12-12).
- `CSSNestedDeclarations` (like the other CSS rule interfaces) is an
  illegal constructor in every profile; jsdom 27.2 and 28's (rrweb-cssom)
  can be constructed and has `[object Object]` as its class string.
- Accessors and methods called on the wrong object throw warpdom's
  "Illegal invocation" TypeError (jsdom: "'get x' called on an object that
  is not a valid instance of DeviceMotionEventAcceleration."), as
  everywhere in warpdom.
- `XMLHttpRequest` makes its requests with the host's `fetch` (2026-10-20,
  branch feat/xhr): `getAllResponseHeaders()` lists headers sorted by name
  with repeated headers combined (jsdom: as received; from 28 repeated
  headers on separate lines); upload progress is not measured (the upload
  events report the whole body when the response's headers arrive, as
  jsdom's do); synchronous requests throw a NotSupportedError at send()
  (jsdom: a child process); cookies are not sent or stored (jsdom shares
  its jar with document.cookie both ways); file: URLs fail (jsdom 28+ reads
  the file); requests carry fetch's Sec-Fetch-Mode, and an about:blank
  iframe's no Referer (jsdom: about:blank); a redirect that fails its CORS
  check is a network error (jsdom before 28 fires error, then follows the
  redirect to load); a DataView body is sent (jsdom 28+ sends none); jsdom before
  28 never completes a POST redirected by 301, 302 or 303 (warpdom follows
  it as GET), goes on with a request aborted in loadstart and throws
  Node's error from send() for ftp: and about: URLs (warpdom: a network
  error); network errors that jsdom before 27 reports are worded by fetch
  (CORS failures in jsdom's words); the method `patch` in lowercase makes
  Node's fetch print a warning once; the Referer has no credentials and no
  fragment (jsdom sends the document's URL with both, and before 28 a
  redirected request's previous URL as requested); a header named
  `__proto__` reaches fetch (jsdom loses it; Node's fetch drops it from
  the wire, so the server sees what it sees from jsdom 28+); a request
  stopped (abort(), open()) in an upload progress or load handler fires
  nothing more (jsdom fires the upload's remaining load and loadend, and
  from 28 a readystatechange with readyState 2 at the stopped or reopened
  request; #92).

## Decisions

- **2026-12-31: WPT numbers from the run against jsdom 31.3.0.** Run
  52779080514 (warpdom main cc20df6 with jsdom: '31.3.0', which it runs
  as 31.0.1, the newest it models; jsdom 31.3.0; WPT 70b4854; all jobs
  green; summary in
  docs/research/data/wpt/ci-2026-12-30-cc20df6/): side by side over
  192,083 subtests, warpdom 143,720 (74.8%), jsdom 129,140 (67.2%).
  README and road-to-1.0 criterion 4 now cite it. Against the
  2026-12-03 run (WPT 9d0e31f, a different revision) warpdom's total
  rose from 142,933 to 143,720 passes, while in the three areas below
  its counts barely moved (606 and 1,597 unchanged, 40,318 to
  40,319). jsdom gained there and is ahead, each area with an issue:
  css/cssom-view (640 vs 606: matchMedia,
  MediaQueryList(Event) and a non-zero screen size, all new after
  31.0.1, so part of the 31.3 profile work, #452), dom/traversal (1,604
  vs 1,597: NodeIterator removal, #484) and dom/ranges (40,320 vs
  40,319: normalize() and a range in a removed empty Text node, #485).
  #484 and #485 also differ from jsdom 30.1.2 and 31.0.1, so they are
  parity bugs inside the 1.0 range (criterion 2) and come before #430.
  Next: import the run into DomParity (closes domparity #6).

- **2026-12-30: WPT runs warpdom with the compared jsdom's profile.**
  For domparity #6 (its data/wpt.json is from 2026-10-19). Since #482
  warpdom's default profile is 31.0.1, while the WPT workflow's jsdom
  engine is the one in package-lock.json (30.1.2), so a run would have
  compared two versions. wpt/lib/engines.mjs now gives warpdom the
  installed jsdom's version (as DomParity's probe since domparity #36),
  results files record it (jsdomProfile, checked by merge.mjs), the
  summary's first line names the versions, and wpt.yml has a jsdom input
  that installs another version for the run (npm install --no-save).
  Next: dispatch with jsdom 31.3.0, the version DomParity probes, and
  import the summary there (scripts/import-wpt.mjs).

- **2026-12-29: createWindow() without a jsdom option behaves like jsdom
  31.0.1.** Sonu's decision (2026-12-28): the default follows
  NEWEST_MODELED_JSDOM, as docs/api.md and the types already said; it
  was LATEST_JSDOM = 30, left behind when 31.0.1 became the newest
  modeled version (#269). Found through DomParity, whose probe called
  createWindow({ url }) and compared jsdom 30's profile with jsdom 31
  (domparity #36). LATEST_JSDOM is gone; profileCompat defaults to
  NEWEST_MODELED_JSDOM. Vitest with no jsdom installed and no version
  set gets it too (jsdomProfile passes undefined); Jest's fallback stays
  26. migrate's note about the Vitest fallback named 30.1.2 and now reads
  the constant. A behavior change for 0.4.0's notes (stability.md:
  a changed default). Load (bench/load.js, Node 22.17.1, 5 interleaved
  runs, medians, main vs branch): cold load 37.5 vs 37.3 ms, next
  windows 0.260 vs 0.253 ms, first window 2.71 vs 2.99 ms. The first
  window is the 31 profile's own cost: on main, createWindow({ jsdom })
  in fresh processes (7 each, medians) takes 2.57 ms for 30 and 2.68 ms
  for 31.0.1, which projects on jsdom 31 already pay. Eleven unit tests
  called createWindow() and asserted jsdom 30's results; each was
  checked against jsdom 31.0.1 (black box), where warpdom's 31 profile
  agrees, and pinned to jsdom 30 or given a 31 row. One was a bug in the
  31 profile: innerText (warpdom's, jsdom has none) read white-space
  through computedValue, which is '' in 31, where white-space is a
  shorthand, so white-space: pre collapsed; layout now reads it through
  computedWhiteSpace, written from white-space-collapse and
  text-wrap-mode as getComputedStyle gives it.

- **2026-12-27: a select's options disabled before its first read.**
  Measured on jsdom 20.0.3, 25.0.1, 28.1.0, 29.1.1, 30.1.3 and 31.0.1
  (black box): the selectedness setting algorithm runs when the options
  are inserted, so `<option>a<option>b` with the first then disabled
  keeps a selected (selectedIndex 0), an optgroup disabled likewise, and
  enabling a disabled first option leaves b selected. warpdom runs the
  algorithm lazily at the first read, so it saw the disabled state and
  picked the other option (found in the 31.1 to 31.3 probes, #451).
  Design: a disabled attribute step on option and optgroup settles the
  select first, as the options were before the change (a predicate in
  place of isOptionDisabled); the change itself reruns nothing. jsdom
  31.1.0 reruns the algorithm on such changes (an all-disabled select
  whose option is enabled after a read picks it): part of the 31.3
  profile (#452), not modeled. Attribute writes stay O(1): one step for
  the disabled name that returns at once for other elements. #468 review:
  every attribute write bumped treeRev, so the list of options was
  rebuilt on each disabled write (disabling N options: O(N^2)). The list
  is now cached on a new document counter, childRev, bumped only where
  nodes are inserted or removed (changed() in internal.js, and the fast
  mode reset), so a settled select returns at once, and select reads
  after other attribute writes no longer rebuild it. Bench (bench/hot.js
  --only warpdom, Node 22.17.1, 5 interleaved runs, medians, ns/op):
  with the old code run first in each pair, insertBefore 119.6 to 124.2
  and removeChild 163.8 to 168.5; with the order reversed, 123.2 to
  123.7 and 170.4 to 172.5, appendChild 86.2 to 86.7, setAttribute 45.1
  to 44.8: the first gap followed the order, within noise.

- **2026-12-26: jsdom 31.1.0 to 31.3.0 measured, listed, not modeled
  yet; upstream-watch fixed.** 31.1.0 (2026-12-10), 31.2.0 and 31.3.0
  (12-13) probed black box on a fresh install against 31.0.1 and
  warpdom's 31.0.1 profile, item by item from their release notes (about
  70 probes). 31.1.0 is a large minor: matchMedia, DOMMatrix and friends,
  DOMQuad/DOMRectList, ToggleEvent, pointer capture, a 1024x768 screen,
  iframe viewports from the content box, form and select fixes, CSS
  value fixes; 31.3.0 reworks XPath. About 25 are not modeled, about 12
  already behave as 31.3.0 in warpdom (jsdom fixes that warpdom had
  from the specs). Decision: no 31.3 profile now. The items are listed in
  docs/jsdom-versions.md ("jsdom 31.1.0 to 31.3.0"), NEWEST_MODELED_JSDOM
  stays 31.0.1, and 1.0 claims 20.0.3 to 31.0.1 as planned; a 31.3
  profile comes in pieces after 1.0 (matchMedia first: warpdom has one
  under modernApis). The weekly upstream-watch job had failed every run
  since 2026-11-16, before opening its issues: the style surface check
  installed jsdom@latest, and gen-style-surface.mjs throws on jsdom 31
  (-webkit-user-select serializes as user-select), so no issue said
  31.1.0 was out. It now checks jsdom@30 (the base the script compares
  with; 30.1.3 is the same surface), and a failed check is reported and
  fails the run after the issues are opened; the target is installed fresh each run, and the base (jsdom 30.1.2) has its CSS dependencies pinned to the repository's jsdom30 install, so drift in their ranges shows as a difference (#451 review; src/style-surface.js regenerates unchanged). Found on the way, also not changed: a full gen-style-surface.mjs run ends with its own check failing ("cssstyle2: writes", the runtime's reading of the data against what it measured; the same on main). In jsdom 28
  to 31 disabling the selected first option of
  a single select keeps selectedIndex 0, warpdom moves it to 1 (next
  fix); a cookie difference against the repo's jsdom31 install is
  tough-cookie's (a fresh 31.0.1 install resolves 6.1.1). Next: that
  select fix, then the fresh WPT run for domparity #6, then jsdom 27's
  @font-face src (#430).

- **2026-12-25: @page in jsdom 27.1 to 30 (#430).** Measured on 27.4.0,
  28.1.0, 29.1.1, 30.1.2 and 30.1.3 (black box): an @page block holds the
  declarations a style rule's would (color, top, background and custom
  properties kept; size, bleed, page-orientation and unknown names
  dropped), its margin rules (@top-left { ... }, any case) are dropped
  with the declarations before and after them kept, cssRules is empty,
  and insertRule() of such a rule is the same; jsdom 31 has page
  descriptors and margin rules (already modeled). Design: pageRule skips
  margin rules and reads the declarations as a style rule's
  (sheetContext) when the profile is neither 31 nor before 27.1 (whose
  path, page mode with lastWins, is unchanged): in 27.1 to 28 a style
  rule's prototype, in 29 and 30 CSSStyleDeclaration itself, without the
  named properties (style.color undefined, as jsdom's): made as a style
  rule's block, which keeps the version's rules (var() !important dropped
  in 29, kept in 30; #450 review), then given that prototype. cssom.test.js's
  old @page test, which pinned warpdom's own descriptors in the default
  profile, now checks jsdom 30's shape there and the descriptors and
  margin rules on the 31 profile. Listed: 27.1 to 28's "Could not parse
  CSS stylesheet" for a ; after a margin rule, 27.1 to 28 dropping marks
  in any block (warpdom keeps it: their property table), 27.1 to 28's
  style.parentRule (undefined in 27, null in 28, for any rule in a sheet),
  and 29/30's @font-face block (a CSSStyleDeclaration there,
  CSSStyleProperties in warpdom). Seen, not changed: warpdom 31's @page
  style.cssFloat is '' (jsdom 31: undefined). The old entry's
  "margin-top empty under margin" no longer holds (1px in both). Not a
  hot path (only @page rules take it). docs/road-to-1.0.md criterion 6
  now names 0.3.0 (one minor left, on or after 2027-01-19). Next: jsdom
  31.1.0 to 31.3.0 against the 31.0.1 profile, then a fresh WPT run for
  domparity #6, then jsdom 27's @font-face src (#430).

- **2026-12-24: a rule's cssText setter in jsdom 29 and 30 (#430).**
  Measured on 29.1.1, 30.1.2 and 30.1.3 (black box): assigning any rule's
  cssText (all 16 kinds, nested ones included) converts the value as a
  DOMString (a symbol throws `Failed to set the 'cssText' property on
  'CSSRule': ...`, a throwing toString() throws its error), then throws
  `TypeError: Cannot set property cssText of #<CSSStyleRuleImpl> which has
  only a getter` (the rule's class name plus Impl), in sloppy code too;
  the rule is unchanged. 20 to 28 and 31 do not throw; 31 converts the
  value. Design: CSSRule's shared setter converts (29 to 31), and CSSRule's
  compat hook gives the 29 and 30 prototypes a setter that converts, then
  throws (named `set cssText`; the class name from the rule's prototype's
  constructor). Listed: the setter on an object that is no rule
  (`Illegal invocation`, jsdom's own message), the window-realm TypeError
  for a symbol with runScripts, and V8's `[object X]` for warpdom objects
  in its own "which has only a getter" message (jsdom 27/28's here,
  everywhere else too: per-window constructors are unnamed functions;
  naming them in source would cost load time, not measured yet). Window
  creation, 30.1.3 profile, 1,000 windows, median of 5 interleaved runs
  (Node 22.17.1): main 0.3121 ms, branch 0.2935 ms (noise). Next on #430:
  @page margin rules, then jsdom 27's @font-face src.

- **2026-12-23: comments in selectors in jsdom 29 and 30 (#430).**
  Measured on 29.1.1, 30.1.2 and 30.1.3 (black box): a style rule's
  selectorText keeps its comments as written, with the white space
  around them (p /* c */ a, p/**/a, b /* c */); one before the selector
  is skipped with the space before the rule; the rule matches as without
  them. warpdom's 29/30 profiles now write the selector as written
  (record.raw, trimmed) and match by the text without comments
  (matchText); the selectorText setter clears it. Nested rules already
  matched. Listed: jsdom 30.1.2 matches no element when a comment ends
  the selector or touches the next name (30.1.3 does), and a keyframe
  selector with a comment is NaN% in jsdom. Parse cost (65 KB sheet, the
  30.1.3 profile, median of 5 interleaved runs, Node 22.17.1): main
  1.265 ms, branch 1.266 ms. Next on #430: the cssText setter in 29/30,
  then @page, then jsdom 27's @font-face src.
- **2026-12-22: a quote never closed in a jsdom 27.1 to 28 sheet
  (#430, #441 review).** Measured on 27.4.0 and 28.1.0 (black box, the
  same in both). A quote starts a string only if a quote of its kind
  closes it later in the sheet (across lines too); one that none closes
  is left out and the sheet is read without it (`content: "x; top: 0` is
  `content: x; top: 0`, `@media "x {` is `@media x {`, `a"b` is `ab`),
  in values, property names, nested and keyframe selectors and at-rule
  preludes. In a list of rules (the sheet's, a group rule's, @scope's, and
  a group rule's in a style rule) a style rule whose selector has it after
  its first character is dropped (`.b" {}`, `.b, "c {}`, `[x="y] {}`); at
  its start it is left out (`" .b {}` is `.b {}`). replaceSync() reads the
  same way; the sheet's insertRule() throws its SyntaxError, a rule's reads
  the text without it (declarations in a style rule too, `top: "1px`, but
  a selector with one is refused). jsdom also logs "Could not parse CSS
  stylesheet", which warpdom does not (listed). Done in cssom.js:
  openQuotes28 rewrites the text (the quote left out; a rule to drop is
  cut from the text, prelude and block, rather than marked with a
  character, which could complete it: `[x"` with `]` is `[x]`; #445
  review), in one scan; only one
  quote of each kind can be left open (any later one would close it).
  sheetRules reads a 27/28 sheet again through it only when the first
  reading saw a string run to the end of the text or an unquoted url()
  with a quote in it (skipToken's stringRanOut flag), so other sheets are
  read once. Cost (65 KB sheet of 800 rules with 1,600 strings, 100
  parses, median of 5 interleaved runs against main, Node 22.17.1): 1.329
  ms main, 1.350 ms branch, within noise; a first version that scanned
  every sheet for an open quote cost 4 to 11% and was replaced. A sheet
  with an open quote is read twice (20,000 rules: 50 to 75 ms). Not
  modeled (docs/differences.md): a string left open that ends in a
  backslash at the end of the sheet, and two rules in one insertRule()
  into a rule, a selector with one and a } before its block (jsdom loses
  a rule after it too), and @"media (a style rule in jsdom). The review
  also found a rule with a quote right after its at-rule's name dropped
  (@med"ia, @media" print, @font"-face; now modeled), and an unquoted
  url() with a { in it opening a block in jsdom (url(a{b) nests the next
  rule; listed, not part of this). A second review round: in a group
  rule in a style rule, and in @scope, a selector with one after a
  declaration keeps its rule (the quote left out), and in a style rule's
  block an at-rule with one after a name jsdom knows (@media" print) is
  dropped; both modeled (DECLS28). Listed: @med"ia in a style rule (a
  style rule & @media print in jsdom), and three cases where jsdom loses
  another rule too. A third round: after a declaration there the next
  item starts a rule of its own (color: red; @supports" ... is dropped),
  and keyframes keep their rule (@-webkit-keyframes" k), anywhere,
  the sheet's list included (fourth round), for the names jsdom reads as
  keyframes (a vendor prefix, keyframes in lower case; @notkeyframes" is
  dropped), and in a style rule's group a name jsdom does not know is
  kept as a style rule, as in its block (fifth round). Found on the way: jsdom 27.4.0 drops every @font-face
  `src` in a sheet (as 28 does); warpdom's 27 profile keeps it (listed,
  to fix later). Next on #430: comments in selectors in 29/30, the
  cssText setter in 29/30, and @page.
- **2026-12-22: parse5 8.1.1 (security; Sonu agreed to a second PR that
  day).** CVE-2026-133245 (GHSA-wp8c-jm64-5g84, high): parse5 7.0.0 to
  8.1.0 throw a RangeError from the parser on two low surrogates in a row
  (U+DC00 U+DC00), which can crash the process; the dependencies check
  (cve-lite-cli) failed on every PR. package.json now asks for ^8.1.1
  (it allowed 8.1.1 already, so new installs of 0.3.0 get it; lockfiles
  with 8.0.1 do not). jsdom with parse5 8.1.1 keeps both surrogates as
  text, and warpdom now does too (parity test in dom-parsing.test.js;
  it fails with 8.0.1). The root jsdom and jsdom 27 to 31 now resolve
  parse5 8.1.1, as a fresh install of them does; jsdom 20 to 26 keep
  their own parse5 7.3.0 (the new test runs on the default jsdom 30). Load (bench/load.js,
  median of 5 interleaved runs, the same src with each parse5, Node
  22.17.1): cold load 38.8 ms with 8.0.1, 40.4 ms with 8.1.1 (ranges
  38.6 to 42.0 and 39.8 to 41.1, so within noise or a little slower);
  first window 3.32 and 3.30 ms, next windows 0.27 and 0.28 ms. Kept
  either way: a security fix to the only runtime dependency.
- **2026-12-20: Release 0.3.0 (go-ahead from Sonu).** The second minor
  release toward road-to-1.0 criterion 6 (three minors over at least six
  weeks: 0.2.0 on 2026-12-08, 0.3.0, then 0.4.0 on or after 2027-01-19).
  Cut from main at d8f2fa6: CSS Nesting for every modeled jsdom version,
  insertRule()/deleteRule() for 27.1 to 30, and the #430 parity fixes up
  to #440; #441 (@counter-style in 27/28) and the at-rule names branch go
  into 0.4.0. Corpus check on d8f2fa6: dom-api-tracer timing runs
  50651213854 (tuning corpus), 50651217362 (held-out), 50651221068 (Mantine,
  Ant Design) and 50651224294 (Excalidraw, wire-webapp), 2 rounds each:
  only the known differences (ariakit 7, Handsontable 3, svelte 1,
  tanstack-query 1, ark-ui 1, melt-ui's timing tests, solid-primitives'
  pagination file; melt-ui's Popover test flaky on jsdom); 1.02x (svelte)
  to 8.12x (Handsontable), Ant Design 4.92x.
  Load (median of 5 interleaved, Node 22.17.1): cold load 40.1 ms against
  0.2.0's 41.2 ms the same day.
- **2026-12-20 (PR opens 12-21): at-rule names in jsdom 27.1 to 28
  (#430).** Measured on 27.4.0 and 28.1.0 (black box, the same in both).
  jsdom matches at-rule names as written. It knows media, supports,
  container, layer, starting-style, scope, keyframes (and any vendor
  prefix in any case before keyframes in lower case: @-WebKit-keyframes,
  @-x-keyframes; jsdom writes the prefix as written), page, font-face,
  import, namespace, counter-style, -moz-document and property. Any other
  name (@MEDIA, @Media, @foo, @font-feature-values, @charset with a block)
  makes a style rule when its block has a block in it ({ outside strings
  and comments): the at-rule text is the selector, comments left out and
  white space kept (@foo /*c*/ x is "@foo  x"), & before it when the
  nearest style or @scope rule above is a style rule (through group rules:
  .a { @media x { @foo y {} } } is & @foo y; not through @scope;
  styleAbove28, #443 review), and the block is read as a style rule's.
  Keyframes with any vendor prefix are kept in a style rule too, as at the
  top (#443 review). insertRule() reads the name as written too: an upper-case
  @IMPORT, @NAMESPACE or @COUNTER-STYLE with a block in its block is a
  style rule in any rule, and @IMPORT url(a); throws the SyntaxError, not
  the HierarchyRequestError (#443 review). Otherwise it is dropped
  (@FONT-FACE { font-family: a }, @foo { color: red }, @LAYER x;), and
  insertRule() throws its SyntaxError. Done in cssom.js createRule
  (unknown28, KNOWN28, hasBlock28) and nestedBlock28; style rules skip
  the check (record.at is undefined), so their parse path is unchanged.
  The #439 timing test now gives each case its own 150 ms budget (one
  200 ms budget for all five failed once at 295 ms in a full parallel
  run). Not modeled: @-moz-document (CSSDocumentRule) and @starting-style
  in 27/28, @import x { .a {} } (an @import rule in jsdom), and a { in a
  string in an unknown at-rule's block (listed in docs/differences.md).
  Next on #430: a quote never closed in a 27/28 sheet, which jsdom drops
  and reads on as if it were not there, for every rule (.a { content: "x;
  color: red } .b { top: 0 } is .a { color: red; } and .b { top: 0px; };
  warpdom runs the string to the end of the sheet; found in the #441
  review), then comments in selectors in 29/30, the cssText setter in
  29/30, and @page.
- **2026-12-20: @counter-style in jsdom 27.1 to 28
  (#430).** Measured on 27.4.0 and 28.1.0 (black box, the same in both).
  jsdom reads no descriptors (the prototype has type, cssText and parse
  only; name is the rule's own data property) and keeps the body as
  written: comments left out, each line feed read as a space, runs of two
  or more white space characters outside strings as one space (U+00A0
  too; a single tab stays, "a  b" stays), trimmed; {  } for none. The name
  is any prelude with no white space (none, "c", 'c', 1a, -, c(d) are
  kept; a b and \61 b are no rule). parse(cssText) matches its argument
  as it is, unchecked (a number or object throws cssText.match's
  TypeError), for @counter-style, white space, a name with none and a
  block up to the last }, anywhere in it and case and all (prefix
  @counter-style d {} is read, d/**/e is the name as written, an unclosed
  block changes nothing), and sets the name and body of any object it is
  called on (a plain one gets name and __props); its body keeps comments.
  A string in a body is one closed by an unescaped quote of its kind: a
  quote starts one anywhere (after a backslash too), a backslash inside it
  escapes the next character, and an unmatched quote (as in a kept
  comment) starts none; read by a linear scan, since no later quote of a
  kind can close once one has not (#441 review). parse()'s name stops at
  a { (d{a:{b}} is d with a:{b}), and only its first header can match, so
  it is one scan (#441 review). The body is the rule's own data property
  __props (as the plain receiver's), which the text reads as it is:
  @counter-style d { ${__props} } ('' is {  }, 5 is { 5 }, deleted is
  { undefined }; #441 review); jsdom's other __ internals stay unmodeled. Done in cssom.js counterStyle28,
  counterBody28 and counterStyleParse (not a hot path). Not modeled: a
  name with a ; in it (@counter-style c;d), which warpdom's parser ends
  at the ;. Next on #430: case-sensitive at-rule names in 27/28, comments
  in selectors in 29/30, the cssText setter in 29/30, and @page.
- **2026-12-19: keyframes in jsdom 27.1 to 28 (#430, #208).** Measured on
  27.4.0 and 28.1.0 (black box, the same in both). A keyframe's keyText
  is its selector as written, its comments already left out once by the
  parser (//**/*x*/ is /*x*/), and CSS white space outside strings left
  out (10% ,  20% is 10%,20%, 10%  20% is 10%20%, "a b" stays; withoutSpaces28;
  #440 review), not checked (x, 10px, -5%
  and 150% are kept, also from appendRule()), and the keyframe's own data
  property (writable, enumerable; the prototype has none), which takes
  any value as it is (5 stays a number). A keyframes rule's cssText is
  @<prefix>keyframes <name> {, each keyframe on a line of its own
  indented two spaces, then }; @keyframes k {} is "@keyframes k {\n}". The
  name is the prelude with white space left out outside strings
  (@keyframes a b is ab), written as it is, except initial, inherit,
  unset, revert, revert-layer and none in lower case, written as strings
  (INHERIT and default are not; #440 review).
  findRule() and deleteRule() compare keys trimmed and in lower case, a
  whole from as 0% and to as 100% (from,to is not 0%,100%; 10.0% is not
  10%), a falsy key as the empty one (findRule(null); a keyText set to 0
  or false), also plain objects assigned to cssRules; findRule() finds the
  last, deleteRule() removes the first. With cssRules replaced, the
  rule's text writes each item's own cssText, an empty line for one with
  none ({ keyText: '10%' }, 'x'), leaving out an empty one and holes, the
  lines indented as one block whenever the list has a length (Array(1) is
  one empty line), none for {}, and throws for null (#440 review). Done in cssom.js keyframe,
  keyOf28/findKeyframe28 and ruleText (not a hot path). Not modeled:
  appendRule('bogus') throwing, a keyframe's style.parentRule being null,
  a keyframe with no selector (jsdom keeps it; warpdom's parser drops
  rules with an empty prelude), findRule('') not finding a keyText set to
  null, undefined or NaN (deleteRule('') removes a null one),
  and in 29 and 30 deleteRule() removing the first duplicate (listed in
  docs/differences.md). Next on #430: @counter-style text in 27/28, then
  case-sensitive at-rule names, comments in selectors in 29/30, the
  cssText setter in 29/30, and @page.
- **2026-12-18: @supports condition text in jsdom 27.1 to 28 (#430).**
  Measured on 27.4.0 and 28.1.0 (black box, the same in both). jsdom
  rewrites the condition as written, in this order. A group with no
  parentheses in it that is not a function's arguments gets one space
  after its first colon, strings not read: (x:y), (  x  :   y  ) and
  ("a:b") are (x: y), (  x  : y  ) and ("a: b"); (x:url(a:b)), (x:a(b))
  and selector(a:hover) stay. Then each and, then each or, as a whole
  word (JavaScript's \b: a-and-b and .and) count, a_and_b does not) in
  any case, anywhere (selector(a  AND  b) too), is written in lower case
  with one space on each side in place of the white space there, even
  none: (x:y)AND (z:w) is (x: y) and (z: w), a  AND  OR  b is a and or b,
  a  and  and  b is a and  and b (each keyword takes the white space
  after it), and (x:y) and(z:w) is (x: y) and (z:w) (the colon pass came
  first). Then a leading not takes one space (NOT\t(x:y) is not (x: y); a
  not inside a group stays). Done in cssom.js supportsCondition28 when the
  rule is made (sheet, insertRule(), nested and grouped rules alike; not a
  hot path), each keyword in one linear pass (spaceKeyword28): a regular
  expression for it took 475 ms on 32,000 spaces (#439 review), the pass
  1.5 ms. Not modeled: conditions jsdom writes "not all" ((x:y)and(z:w),
  (x:y)or(z:w), not not (x:y), (x:y) and not (z:w), (x:y) andx (z:w)). Next on
  #430: keyframes text in 27/28, then @counter-style, case-sensitive
  at-rule names, comments in selectors in 29/30, the cssText setter in
  29/30, and @page.
- **2026-12-17: an empty keyframe in jsdom 29 and 30 (#430).** Measured
  on 29.1.1 and 30.1.3 (black box, the same in both): an empty keyframe
  is written {  }, with two spaces, as an empty @font-face already was
  (#372): @keyframes a { 0% {  } 100% { color: red; } }. It holds for an
  empty block, a comment alone, a block whose declarations are all
  dropped, one emptied later and one added by appendRule(). jsdom 31
  writes { }. Done in cssom.js ruleText (not a hot path). Keyframes text
  before 29 stays a listed difference (#208). Next on #430:
  @supports (x: y) in 27/28, then the rest.
- **2026-12-16: an item with no colon in jsdom 27.1 to 28's sheets
  (#430).** Measured on 27.4.0 and 28.1.0 (black box, the same in both).
  #430's first item (insertRule() and deleteRule() messages in 27/28)
  was already done by the 4c work. In a sheet's declaration block jsdom
  reads a name up to the next colon, across ;s: .a { color: red; x;
  margin: 0; top: 0 } has no margin, and .a { --x; margin: 0 } has a
  custom property named "--x; margin" (value 0). So an item with no
  colon (x, x y, 1px, url(a), (x), !x, #x) runs on into the next item
  that is not empty, and so does one with no name before its colon (: 1)
  or a name starting with a backslash (\78: 1). A string alone ("x"), an
  empty item and a comment do not. It holds for style rules, keyframes,
  @font-face and insertRule(); style attributes and cssText setters keep
  the next declaration. Done in css.js parseInto with a 'sheet28'
  context (cssom.js sheetContext), carrying the part on as the jsdom 20
  to 26 path (runsOn) already does; a first try that pre-scanned the
  block in cssom.js cost +8 to +25% on a 3,000-rule sheet in the 28
  profile, the carry costs nothing measurable (medians of 7 interleaved
  runs, Node 22.17.1: 8.71 vs 8.77 ms, then 9.28 vs 9.44 ms, noise).
  Not modeled: 'x': 1 (jsdom runs it on, "x": does not), and at-rule
  statements in a block, which are their own case (@layer x;,
  @import ...; are skipped, @foo; and @MEDIA x; run on, @media x; and
  @page x; drop the style rule, @charset x; runs on). Strings alone and
  empty items make jsdom log "Could not parse CSS stylesheet", which
  warpdom does not (docs/differences.md's table). Blocks with nested
  rules were already read this way (nestedBlock28). Next on #430: empty
  keyframes {  } in 29/30, @supports (x: y) in 27/28, then the rest.
- **2026-12-15: comments in jsdom 20 to 28's style sheets (#427).**
  Measured on 20.0.3, 22.1.0, 24.1.3, 25.0.1 and 26.1.0 (black box, the
  same in all). A comment left open anywhere outside a string, url()
  included, fails the sheet in 20 to 26 (no sheet, as for CSS Nesting:
  legacyBreak), and insertRule() throws cssom's Error: Missing */ (line
  1, char N), N the column after the /* (legacyError). legacyOpen (was
  legacyOpenString) gives the first string or comment left open; its
  lastIndexOf('/*') and quote check skips the scan for nearly every
  sheet. A } that fails comes first only when it is before what is left
  open (legacyFirst; so does a string or comment left open in a url()
  before a later open comment, #435 review; outside strings a backslash
  escapes nothing to cssom, so legacyOpen does not skip after one, nor
  do legacyBreak and legacyBlockEnd: .a { b: c\} } ends the block at c\}
  and has a stray }, as in jsdom 20.0.3 and 26.1.0). A comment between a ; and an
  at-rule is skipped (separatorsEnd), so p ; /* c */ @media print {} has
  the @media rule, in 20 to 28 (27.4.0 and 28.1.0 too). preludeEnd reads
  each run of ;s, spaces and comments once and jumps past it (#435
  review): p plus 20,000 ;/**/ took 3.4 s, and 20,000 '; ' 2.2 s already
  on main; now under 2 ms (jsdom 26 profile, Node 24). jsdom 29 and 30 keep comments in a
  selector as written (p /* c */ a); left as a gap on #430
  (docs/differences.md). With this, CSS Nesting's parts are done.
  Next: #430.
- **2026-12-12: CSS Nesting, fourth part (e): declarations from
  insertRule() in jsdom 27.1 to 28.** Measured on 27.4.0 and 28.1.0 (black
  box). In a style rule's or @scope rule's block (a group rule's in a
  style rule too), text that is no rule and has no { is declarations: read
  up to the first } outside comments, strings and url(), items split at
  each ; whatever the brackets (margin: (0; color: green has color; an
  item with an unclosed ( or [ left out), at least one valid (x alone,
  bogus: 1 fail; color: green; x and color: green; .q do not). The result
  is a CSSNestedDeclarations whose style's parentRule is undefined with
  cssstyle 5 (27.4.0) and null with cssstyle 6 (28.1.0; #434 review) (a
  flag on the rule, styleParentHidden, that only the getter reads: the
  field itself decides how values parse). Not modeled: a custom property with
  an unclosed ( (--x: (a; b); color: green keeps only --x: (a in jsdom).
- **2026-12-12: CSS Nesting, fourth part (d): insertRule() and
  deleteRule() in jsdom 27.1 to 28.** Measured on 27.4.0 and 28.1.0
  (black box, the same in both; insertRule28). Messages name the method
  and the sheet's or rule's own interface ("Failed to execute
  'insertRule' on 'CSSMediaRule': ...", the argument count too, where 29
  and 30 say CSSGroupingRule); the index is checked first, against the
  list's length in both methods. In a sheet: an @import only after
  @import rules (not after @layer statements, as 29 and 30 allow); an
  @namespace before an @import is a HierarchyRequestError, beside other
  rules than @import, @namespace and @layer statements an
  InvalidStateError ("Failed to insert the rule."), and may be deleted
  beside @layer statements. In a rule's list: the text of a rule not read
  trimmed, one leading comment left out; no @layer statement; @import and
  @namespace refused in a group rule ("'@import' rules cannot be inserted
  inside a group rule."), not read in a style rule's or @scope rule's
  block; in a style rule's block (a group rule's in it too) a style
  rule's selector relative to it (& before each one without), @font-face
  refused ("Only conditional nested group rules, ..."), @counter-style not
  read; a group rule outside those ignores text with no block after the
  rule (.q {} color: green inserts .q), and reads the rule as at the top
  level; a group rule in an @scope rule's block is such a group rule
  (#433 review). The @font-face check is on the text as written after a
  leading comment (@font-facex refused, @font/**/-face not read).
  At-rule names are case-sensitive in 27.1 to 28 (@MEDIA is a style
  rule, @FONT-FACE dropped), sheets too: #430. Left in docs/differences.md:
  declarations inserted into a style rule's or @scope rule's block (next
  part), and @scope in a style rule, where jsdom's insertRule() throws a
  TypeError. Next: those declarations, then #427.
- **2026-12-12: CSS Nesting, fourth part (c): jsdom 27.1 to 28's style
  sheets.** Measured on 27.1.0, 27.2.0, 27.4.0, 28.0.0 and 28.1.0 (black
  box, the same in all; 27.0.1 drops such a sheet as 26 does). A style
  rule's block, a group rule's in one and an @scope rule's hold nested
  rules (nestedBlock28 in cssom.js): style rules, and @media, @supports,
  @container, @layer, @scope, @keyframes (with its prefixes) and @page
  (an @scope rule outside style rules also keeps @font-face and @layer
  statements); other at-rules and statements are dropped. Selectors: in a
  style rule's block, & before each one without (comments gone, empty
  entries left out); in a group rule's block only after declarations or
  when the list does not start with ., #, [ or *; in an @scope block
  none. Declarations: those before the first rule are the rule's own (an
  @keyframes rule ends none); the others are a CSSNestedDeclarations for
  each run between rules, kept also when none is valid unless a style
  rule ends the run, with no parentRule when an at-rule ends it. In a
  style rule's block (not in @scope) a rule whose relative selector starts
  with &, white space and ., : or \ (.b, & .b, :hover; not &.b, .b &,
  div), an @page rule and a dropped rule drop the declarations after them
  up to the next group rule's block; a ; there drops the next rule. An
  item that is no declaration drops the next item unless it follows a
  rule, an empty item right after a rule does. A style rule nested in a
  style rule is dropped when one of its group rules holds a style rule.
  Serialized as 29 and 30 serialize them; an empty CSSNestedDeclarations
  alone in a group rule is an empty line. The 330 cases of the 29/30
  work: 126 the same on main, 304 now; the rest are in
  docs/differences.md (statements of group rules read on to the next {,
  nested @starting-style, a few selectors and items), or not about
  nesting: @keyframes text, @supports (x:y), @charset in a style rule
  (#430). Cost: flat sheets unchanged within noise (2,000 rules from a
  style element in the 27.4.0 profile, median of 7 interleaved: 3.35 ms
  main, 3.42 ms branch); a sheet with nested rules now builds them (500
  nested: 0.78 ms main, which dropped them, 2.34 ms branch, as in 29 and
  30); cold load unchanged (median of 5 interleaved: 35.82 ms main, 35.44
  ms branch, Node 22.17.1). Left for CSS Nesting: insertRule() into
  nested rules in 27.1 to 28 (with #430's messages), then #427.
- **2026-12-11: CSS Nesting, fourth part (b): insertRule() and
  deleteRule() in jsdom 29 and 30.** Measured on 29.1.1 and 30.1.3 (black
  box, the same in both). In a rule whose block a style rule's block reads
  (nesting30: a style rule, or a group rule in one), text that is no rule
  is read as declarations: each item up to a ; must be a name and a colon
  (x, :x, .q fail the whole text) and at least one must be valid; the
  result is a CSSNestedDeclarations. There an @font-face rule is a
  HierarchyRequestError. An inserted rule's own block is read as at the
  top level (.a's insertRule('@media print { .z {} }') keeps .z, not
  & .z), then the rule is attached. The messages are jsdom's ("Failed to
  parse the rule.", "Index is out of range.", "@import rules are not
  allowed inside grouping rules.", and so on). The index is checked first
  in a rule, but only after parsing in a sheet. A sheet's order rules
  differ from warpdom's earlier ones: an @import may follow @layer
  statements, an @namespace may go anywhere while only @import,
  @namespace and @layer statements exist, and an @layer statement may go
  anywhere. In cssom.js: insertRule30, insertedDeclarations30, and the
  messages in deleteRule. Not a hot path; insertRule/deleteRule of 2,000
  sheet rules and 500 nested ones took the same time (median of 5
  interleaved: 107.1 ms main, 106.6 ms branch, Node 22.17.1). Gaps found
  on the way that are not about nesting: #430 (27/28 insertRule messages,
  empty keyframes in 27 to 30, @page margin rules, the cssText setter in
  29/30). Left: part (c), jsdom 27 and 28.
- **2026-12-10: CSS Nesting, fourth part (a): jsdom 29 and 30's style
  sheets.** Measured on 29.1.1 and 30.1.3 (black box, 317 cases, the same
  in both): a nested selector list is checked loosely (selector30.js:
  combinators anywhere, unknown pseudo-classes with any arguments taken;
  .b!!, 1.b, "s", [x!=y], :nth-child(foo) refused) and made relative, &
  before each selector without one when taken, before the whole text when
  not. The block is a list of declarations at its start and after each ;:
  a name and a colon run to the ;, a non-custom one with a {} block being
  a rule of that block's declarations (div:hover {} .c {} keeps only
  div:hover); after a style rule's block, up to the ;, it reads as
  nesting. The declaration in that tail is one CSSNestedDeclarations, the
  others up to the next rule another, kept also when empty (and left out
  when serialized). @media, @supports, @container, @layer, @scope,
  @keyframes, @page and @counter-style are kept in a style rule, other
  at-rules dropped (an @layer statement stays one; an @media, @supports,
  @scope or @container (width > 1px) statement is a rule with an empty
  block; @container x; is dropped); an @scope block
  is a nesting context only inside a style rule. The cascade still applies
  no nested rule, as in jsdom 29 and 30; a rule's own declarations are now
  those before its first rule (.a { @media screen; color: red } has no
  color, as in jsdom). In cssom.js nestedBlock30; parse31.js
  parseBlockContents31 takes customBlocks. Left for part (b): insertRule()
  into nested rules and its messages; part (c): 27 and 28. Cost: flat
  sheets unchanged within noise (2,000 rules from a style element in the
  30.1.3 profile, median of 9 interleaved: 3.64 ms main, 3.72 ms branch;
  the profile shows no new self time); a sheet with nested rules now
  builds them (500 nested rules: 0.73 ms main, which dropped them, 2.7 ms
  branch; 3.7 ms in the 31 profile); cold load unchanged (median of 5:
  41.5 ms main, 41.2 ms branch, Node 22.17.1).
- **2026-12-09: CSS Nesting, third part: jsdom 31's cascade.** Measured
  on jsdom 31.0.1 (black box, 49 cases): a nested rule's & matches as
  :is() of its parent's selectors, with :is()'s specificity (.a { .b {} }
  beats a later .b {}); a CSSNestedDeclarations applies with the parent's
  selector list itself, each selector with its own specificity (not as
  :is(): .a, #x { .q {} color: green } loses to .a.a on an element that is
  only .a); group rules in a style rule apply where they hold; an @scope
  rule's own declarations apply to its root, a nested @scope's start is
  relative to its parent, and & inside @scope is :scope again. In
  cascade.js walk31 (nest), scopeTokens(replacement), scopeOf(nest).
  Unchanged: index rebuild and reads with 2,000 flat rules in the 31
  profile 11.12 vs 11.15 ms (median of 7 runs of 41), cold load 39.32 vs
  39.59 ms (median of 5 interleaved, Node 22.17.1). Left: jsdom 27 to
  30's sheet structure (their computed values already match).
- **2026-12-09: CSS Nesting, second part: jsdom 20 to 26 leave such a
  sheet out.** Their CSS parser (cssom) reads a { in a declaration block
  as text and ends the block at its first } outside strings, url() and a
  value's parentheses; the } that then has nothing to close fails the
  whole sheet (black box 20.0.3 to 26.1.0). Modeled in cssom.js
  (legacyBreak, legacyBlockEnd): no sheet for the style element,
  insertRule() throws cssom's Error. The same model covers a stray },
  a { with no prelude, a string left open, and at-rules cssom reads as
  declaration blocks (@layer before 26, @container and @starting-style
  before 24, @scope, @document, @page with margin rules). Order of the
  remaining parts changed: (3) jsdom 31's cascade next, as it changes
  computed values; (4) 27 to 30's sheet structure last, as their computed
  values already match. Cost, accepted for jsdom's results: one more pass
  over a legacy sheet's text, 3 to 10% of parsing a 2,000-rule sheet from
  a style element in the jsdom 26 profile across runs (median of 11
  interleaved: 3.93 vs 4.05 ms in the last run, Node 22.17.1); cold load
  unchanged (median of 5: 43.16 ms main, 42.22 ms branch); other profiles
  do not run it. Review (#425): comments before a rule are skipped
  as cssom does (/* x */ @media screen { .a {} } keeps its sheet), the ;
  before an at-rule is searched in its prelude only (linear in a run of
  rules), and insertRule() throws cssom's Unmatched " for a string left
  open; legacy parsing not slower (4.74 vs 4.28 ms, median of 7
  interleaved).
- **2026-12-09: CSS Nesting, first part: jsdom 31's style sheets (go-ahead
  from Sonu 2026-12-09, the main feature of 0.3.0).** Measured on jsdom 20
  to 31 (black box): 20 to 26 drop a sheet with nesting ("Could not parse
  CSS stylesheet"); 27 and 28 keep nested rules and drop the declarations
  after them; 29 and 30 also make CSSNestedDeclarations, but keep nested
  selectors as written (& before them, nothing checked) and take @page and
  @keyframes there; 31 checks and serializes them as its top-level ones
  and takes only the conditional group rules. Only 31 applies nested rules
  in getComputedStyle. Split into four PRs: (1) jsdom 31's sheets (this
  one: nestedBlock31 in cssom.js, parseBlockContents31 returning qualified
  rules, insertRule() of declarations, @scope blocks' declarations); (2)
  29 and 30; (3) 27, 28 and 20 to 26; (4) jsdom 31's cascade. Cold load
  unchanged (median of 5 interleaved, Node 22.17.1: 39.65 ms main, 38.64
  ms branch; first window 3.03 vs 3.06 ms); parsing 2,000 flat rules in
  the 31 profile 6.36 vs 6.35 ms (median of 10): a rule's block is read
  as a list of rules and declarations only when it has a {.
- **2026-12-08: Release 0.2.0, not 1.1 (decided by Sonu).** 1.0 has not
  shipped (npm had 0.1.14), so the month since 0.1.14 (jsdom 31, the
  `modernApis` opt-in, the 1.0 parity triage) ships as 0.2.0, a minor
  release because of the new features; 1.0 follows from it after the
  corpus check on the 1.0 candidate (road-to-1.0 criterion 3). Checked for
  0.2.0 on 27 suites (dom-api-tracer timing runs 47965265072, 47965269382,
  47965273638, 47965277667, 2 rounds, warpdom bed6f39): only documented
  differences and solid-primitives' 901/922 report variance. Cold load
  25.0 ms (0.1.14) to 35.5 ms (median of 5 interleaved, Node 22.17.1).
  #35 closed (the api-gaps run keeps it current while closed).
- **2026-12-08: road to 1.0 after 0.2.0.** docs/road-to-1.0.md updated:
  criteria 1, 2, 4 and 7 met; 1.0 models jsdom 20.0.3 to 31.0.1, since
  jsdom 31 shipped in 0.2.0. Left for 1.0: criterion 6 (three minor
  releases over six weeks without a breaking change: 0.2.0 is the first
  minor; 0.1.x were patches), which also freezes the public API
  (criterion 5); the corpus check on the 1.0 candidate (criterion 3); and
  Sonu's go-ahead. Criterion 6 counts minor releases only (decided
  2026-12-08, Sonu left it to us): the criterion follows the minor
  releases, where the public API grows, even though some 0.1.x patches
  also added options (0.1.14's `beyondJsdom`); with the steady-release
  rule two more minors fit the six weeks anyway. README's WPT
  numbers moved to the run of 2026-12-03 (47064144125): 74.7% vs 66.8%
  of 191,321 subtests, ahead or level in every area. #5 closed (all its
  APIs shipped in 0.2.0).
- **2026-12-08: Element Plus (#14) on 0.2.0** (dom-api-tracer timing run
  48061656179, 2 rounds, jsdom 16.4.0): 1.44x, 32 tests differ, each
  explained. 30 Select tests fail on jsdom and pass on warpdom: the file
  is pinned to happy-dom, the harness runs it on jsdom, and nwsapi 2.2.23
  misses `body > div:last-child .el-select-dropdown__item` (listed in
  differences.md). menu `background-color` reads cssstyle's `_values`
  (listed: underscore members), InputNumber reads `innerText` and expects
  undefined (listed: an addition jsdom lacks). The October items (hex
  colors, custom property access, rgba, disabled focus) no longer differ.
- **2026-10-19: XMLHttpRequest and WebSocket (decided by Sonu)** (issues
  #22, #26, #30).
  - **WebSocket:** option A, `window.WebSocket` is the host's WebSocket
    (Node's), aliased, not an own interface (branch
    fix/websocket-window, 2026-10-19 below). Its events and errors are
    Node's, not the window's (docs/differences.md). An own
    spec implementation wrapping the host's (option B, 1-2 days) only if
    `warpdom compare` or a user report shows a test that needs it: the
    tracer saw WebSocket in 1 test file of 1 project, which already
    passes.
  - **XMLHttpRequest:** reverses the 2026-10-12 "XMLHttpRequest stays
    out" decision, because of the 2026-10-17 rule that everything jsdom
    has is on by default (M1); XHR and XMLHttpRequestEventTarget exist
    in every jsdom version.
    - Implemented from the spec on top of the host's `fetch`, on by
      default, with an `xhr: false` escape hatch for suites that rely on
      the Node-http fallback (axios then takes the XHR path again, as on
      jsdom; release note).
    - Synchronous XHR (`open(m, url, false)`) throws a clear error: jsdom
      uses a child process for it, which the core can't, and the tracer
      measured no use.
    - Upload progress is approximated (fetch has no upload progress), and
      jsdom's cookie jar is not modeled.
    - Checks: the WPT `xhr/` area (added to the default areas), a
      mock-compat test (msw, nock, axios) and the corpus check.
    - It comes in a separate branch after the three parity PRs merge.
  - **Rejected:** an interface-only XHR stub whose `send()` fails: axios
    would detect XHR and every request would fail.

- **2026-10-11: XML documents.** Real suites barely parse XML: in the
  stage 1 traces only ag-grid's excel-export test (happy-dom) parses XML,
  `DOMParser.parseFromString(..., 'text/xml')` then `querySelector` on
  the XML; DOMParser's other callers (handsontable, mantine, element-plus,
  analog) parse HTML; createCDATASection is never called and
  createProcessingInstruction only by happy-dom's own XML parser (4 calls
  in that file). The tracer records calls, not arguments, so the MIME type
  comes from reading the tests. Built anyway because WPT needs it (dom/
  traversal, domparsing, dom/nodes create CDATA sections, processing
  instructions and XML documents) and because a test that does parse XML
  must not get a parsererror document. Done: CDATASection and
  ProcessingInstruction (creation checks, character data, cloning,
  traversal bits, HTML and XML serialization), element prefixes,
  DOMParser for the four XML types (namespaces, CDATA, comments,
  processing instructions, doctype, internal-subset entities, a
  parsererror document for input that is not well-formed), the XML
  fragment parsing algorithm (innerHTML, outerHTML, insertAdjacentHTML,
  createContextualFragment in XML documents) and XML serialization with
  the well-formedness checks for their getters, getElementsByTagName by
  qualified name, the NodeIterator pre-removing steps. Well-formedness
  comes from **@rgrove/parse-xml** 5.0.0 (ISC, no dependencies,
  maintained, passes the XML conformance suite's relevant tests, 12 KB
  minified), chosen over saxes (one dependency, last release 2022) and
  sax-js (lenient about well-formedness); it builds a tree, on which
  warpdom resolves namespaces itself. Loaded with require the first time
  XML is parsed (3.8 ms then, 0.1 ms per small document after), like
  parse5; `setXmlParserLoader()` for other runtimes. It needs Node >=
  22.12 (require of an ES module without a warning); Node 20 is past its
  end of life. Module load (fresh processes, 15 alternating runs, medians,
  Node 22.17.1): 18.0 -> 18.4 ms (+2%, the new module); hot members
  unchanged (3 interleaved runs each, all within noise, none slower).
  WPT: dom/traversal 48 -> 1,602 of 1,607 subtests (jsdom 1,583; three
  files errored on createCDATASection), domparsing 215 -> 321 of 498
  (score 63.2% -> 84.8%; jsdom 84.9%), dom/nodes 3,791 -> 6,454 subtests
  passed (score 73.9% -> 78.6%). Not done: HTML named entities for XHTML
  documents with a known public identifier (browsers read them; jsdom
  does not), markup inside entity values (kept as text), external
  entities and DTDs, getElementsByTagNameNS, Document.rootElement,
  XMLDocument.load and XMLHttpRequest's responseXML, case-sensitive type
  selectors for HTML elements in XML documents.

- **2026-10-09: Prove the switch is worth it before pushing adoption.**
  So far: about 2.5x faster than jsdom with the VM pool and about 3x with
  fast mode, identical results, on 3 suites; barely faster than happy-dom
  by default (its users would switch for correctness, not speed); no Jest.
  The claim that would convince: one config line, 2-3x faster, zero
  failures, on 10+ well-known projects across Jest and Vitest, plus a
  public conformance number. Plan: (1) 8-10 more corpus suites, isolated
  and VM pool, median speedup and failures; (2) a Jest adapter and 3-4 Jest
  suites; (3) one large real-world application suite. Kill criterion: a
  median under ~1.8x, or most suites needing large compatibility work,
  means rethinking the product.

- **2026-10-11: Behave like the jsdom generation the tests were written
  for.** "Like jsdom" is not one target: getComputedStyle left most
  undeclared values empty before jsdom 29 and gives initial values since,
  and tests encode whichever they ran on (react-aria relies on the empty
  values, MUI on opacity 1). jest-environment-jsdom (Jest 30) bundles jsdom
  26. So warpdom takes a jsdom major version (createWindow({ jsdom })),
  detected by the adapters (Jest: the jsdom jest-environment-jsdom brings;
  Vitest: the project's jsdom), default current. Only behaviors that
  changed in ways tests observe go into the profile; computed-style
  defaults are the first. Also: members jsdom lacks that libraries
  feature-detect are added only with their behavior (inert left out).
  In the profile so far: before 29, empty computed-style defaults; before
  27, no PointerEvent or pointer handlers, and click() fires a MouseEvent;
  before 30.1.2 (a patch release, 2026-10-04), focus() ignores display:
  none and [hidden] (ark-ui's signature pad focuses a [hidden] input);
  before 30, no document named properties (checked black-box: 26.1,
  27.2, 29.1.1 have none, 30.1.2 has them). So
  the option takes a full version too ('30.1.1'); the adapters pass the
  installed one, and a bare major means its latest release.
  Also before 28: computed styles accept writes (react-aria fakes
  position: relative on them). Not in the profile yet (declared values are
  parsed without knowing their window): jsdom 26 does not shorten box
  shorthands (margin: 0 0 stays 0px 0px), and jsdom before 28 keeps a lone
  0 as written for properties its CSS layer did not know (inset: 0).
  CSS value validation (jsdom drops width: 0 10px): done 2026-10-11, see
  below.
- **2026-10-11: CSS value validation from the specifications' grammars.**
  Style writes, cssText, style attributes and style sheets drop invalid
  values and unknown properties, as CSSOM says and jsdom does (react-spectrum
  sets width: undefined%). Grammars are generated from @webref/css
  (src/css-grammar.js); src/css-values.js tokenizes values and matches them
  against the value definition syntax. It fails open: a grammar it cannot
  read, or a type defined only in prose, accepts every value. Against
  jsdom 30, 35,420 property/value pairs: no valid value rejected; about
  1,100 invalid ones accepted (fail-open). jsdom profile: from 27 every
  property is checked; jsdom 26 checked about 60 (the list is in css.js,
  observed black-box). Grammar overrides where browsers implement other
  drafts (SVG 2 paint for fill/stroke, legacy keywords) are in the
  generator. Not done: calc() simplification as jsdom serializes it.
  Performance (hot path, recorded per the rules): results are cached per
  mode, property and value (repeated writes unchanged, ~130 ns), and per
  value shape (numbers replaced by their class), so values that change
  every write cost one scan and a lookup: 449 -> 562 ns per write in the
  unique-values benchmark, +25%, which validation needs.
- **2026-10-11: Interfaces are created on first use.** A window defined
  every interface's prototype (about 300, thousands of members) when
  created; a test touches a few dozen. The window's constructor properties
  and the internal protos table start as accessors that create the
  interface (parent first) and then become data properties; each is
  created once per window, and a deleted or replaced constructor property
  stays so. Image, Audio and Option are lazy too, and the CSS validation
  mode is set when CSSStyleProperties is created. createWindow 2.75 ms ->
  0.42 ms; Vitest environment setup + teardown per test file 3.0 ms ->
  0.63 ms. Prototypes stay per window (shared ones would be cheaper still,
  but a prototype mock left in place would leak into the next test file).
  Module load: 25.4 -> 26.7 ms with the CSS grammars (once per worker).
- **2026-10-11: Descriptors are built on first use too.** A CPU profile of
  MUI (a fresh worker per test file) showed ~21% of warpdom's time in
  module initialization and ~11% in creating prototypes. Now an interface's
  descriptors are built the first time any window creates it (mixins and
  reflected attributes merged then, CSSStyleProperties' 1,639 accessors
  built directly), and prototypes take their members before their
  prototype: V8 builds a hidden class per member on an object that has a
  prototype, and those were not shared between windows (Object.create(null),
  members one by one, then setPrototypeOf; same keys, order, descriptors
  and chain). Node 22.17.1, medians of alternating fresh processes against
  main, noisy shared machine: module load 22.4 -> 15.0 ms; createWindow
  0.38 -> 0.18 ms; Vitest setup + touch + teardown 2.20 -> 0.54 ms; one
  simulated test file in a fresh process 39.0 -> 31.3 ms; hot members
  unchanged (+-4%, noise). Tried and dropped (< 3%): CSS property names as
  one string, a shared lazy protos table, a dictionary window object,
  Object.getOwnPropertyDescriptors for members. Next: V8 compiling the
  modules is ~8 ms of the load (Node's compile cache cut the import
  17.5 -> 12.5 ms in a quick test), then the first style write (grammar
  parsing in css-values.js, ~1.3 ms cold).
- **2026-10-11: Suite timings before and after validation and lazy
  interfaces** (median of 3, 2 workers, jsdom and warpdom alternating;
  .corpus-env/timing*-2026-10-11*.csv). The machine ran faster in the
  second session (jsdom 5-13% faster too), so compare the ratios:
  MUI default 1.86x -> 1.88x (warpdom 49.4 -> 46.2 s), vmThreads 1.30x ->
  1.26x; react-spectrum (Jest) 1.38x -> 1.40x (108.9 -> 98.9 s), now with
  no difference from jsdom; handsontable (Jest) 2.59x -> 3.04x (210.7 ->
  156.7 s; jsdom 545.7 -> 475.8 s), 16 -> 3 differences. Validation cost
  nothing measurable on whole suites. The handsontable gain is more than
  the cheaper startup explains (about 1.3 s over ~550 files); likely the
  jsdom 26 code paths it now takes (no CSS namespace: its own size parser;
  invalid declarations dropped). Not profiled yet.
  Corpus note: solid's transition.spec fails on jsdom too when its files
  run in a certain order (isolate: false shares solid's module state), so
  its one difference is a solid flake, not warpdom.
- **2026-10-11: Collections and named access per WebIDL and HTML.**
  Live collections (src/collections.js) stay one Proxy each: a live object
  can only show own properties for indices that appeared since its last
  read through a trap, and defining them eagerly would cost every tree
  mutation a pass over every live collection. The traps now follow
  WebIDL's legacy platform objects: indices and names (HTMLCollection,
  NamedNodeMap; unenumerable) are own properties in order, read-only and
  undeletable (TypeError in strict mode), names are hidden by own and
  inherited properties, ids like "0" or "-1" are names, internal state is
  not visible through an object inheriting from a collection; plus
  HTMLOptionsCollection's indexed setter and item() with ToUint32. An
  array index is found by a character scan instead of a regex, so reads
  got faster (focused bench, Node 22.17.1, median of 5 alternating runs
  against main, ns per element): children[i] loop 122 -> 100,
  childNodes[i] loop 129 -> 103, children.item(i) 56 -> 39, attributes[i]
  loop 145 -> 113, children.length 70 -> 60, attributes.length 74 -> 62,
  attributes.type 66 -> 61, getElementsByClassName index loop 376 -> 355,
  for-of unchanged; bench:hot childNodes[i] -15%, querySelectorAll -20%.
  Named access on the Window (src/named-access.js): a WindowProperties
  proxy between Window.prototype and EventTarget.prototype, answering from
  a map of the document's named objects rebuilt after tree changes. Reads
  of the window's own members and Window.prototype are unchanged; reads
  that pass it on the window object itself get slower: inherited
  EventTarget members 7 -> 24 ns, Object.prototype members 7 -> 26 ns,
  missing names 6 -> 36 ns. Accepted: test code does not read the window
  object (the environments install bound copies of its members on the
  global, and document.defaultView is the global), and warpdom's own code
  does not read EventTarget members through it. Load (bench/load.js,
  median of 7 alternating): cold 18.6 -> 18.8 ms, first window 1.37 ->
  1.40 ms, next windows 0.182 -> 0.183 ms. The environment globals get no
  named access: under Vitest that is what jsdom's environment does
  (window is Node's global, checked: window.foo for an id is undefined);
  under Jest, jsdom's window is the global and has it, but a named
  properties object in the VM context's sandbox chain breaks the
  context's built-in lookups (Math read undefined in a probe) and every
  global lookup there would pass a trap, so it is left out until a suite
  needs it. The WPT runner installs it on its global (the window there).
  WPT (dom, html/dom, domparsing, css/cssom): dom/collections score 54.2%
  -> 97.4% (left: getElementsByTagNameNS), total 52.4% -> 55.0%, harness
  OK 870 -> 877 files.
- **2026-10-10: Kill criterion measured; learning fast mode.** Over 11
  suites the default pool gives a median 1.17x (best configuration 1.20x):
  under the ~1.8x criterion. The gain follows the suite's DOM share:
  component suites 1.5-1.7x by default, 3-6x in fast mode; compiler-,
  wait- or logic-heavy suites ~1.0-1.2x. Fast mode with a plain safety net
  could be slower than jsdom; a learning fast mode (time isolated and the
  split once, keep the cheaper) is never slower: lowest 1.03x, median
  1.20x, geometric mean 1.75x (docs/head-to-head.md). Positioning, if we
  continue: jsdom's results, never slower, 3-6x for DOM-heavy component
  suites; not "faster for everyone". Built (2026-10-10, docs/fast-mode.md):
  withFastMode (one Vitest project becomes a fast and an isolated one) and
  `warpdom vitest run` (learns once, reruns files that fail without
  isolation, isolated, so results are never wrong); tried on Vuetify and
  mui-material with jsdom's results. Jest environment built (warpdom/jest):
  react-hook-form identical, handsontable 2.54x (core 13x), react-spectrum
  1.48x with 304 differences to fix. Next: react-spectrum, CSS value
  validation, a WPT conformance number, a real application's suite;
  Vitest < 3.2 and the Vitest 3 bug report (public, Sonu's call) later.
- **2026-10-09: Fast mode: no isolation plus warpdom's per-file reset.**
  `warpdom/vitest/reset` resets the window in place before each test file.
  With `--no-isolate`, Radix runs in 6.1 s and Vuetify in 3.0 s with exactly
  the isolated results (jsdom isolated: 20.0 s and 15.0 s, so 3.3x and 5x).
  It does not fix module-state leaks (emoji-picker), so it is opt-in per
  suite. Details in docs/no-isolate-experiment.md.

- **2026-10-09: The next speed lever is per-file reset without isolation,
  not a faster DOM.** `docs/no-isolate-experiment.md`: on Radix the DOM is
  now a few percent of CPU (jsdom: 50%); the rest is per-file processes,
  module loading and React. With `--no-isolate` and a fresh jsdom window per
  file, Vuetify ran 4.25x faster with identical results; emoji-picker
  (custom elements defined once by shared modules) got worse. Direction: a
  warpdom reset that gives each file a clean document and window state but
  keeps the window's interface objects and registries.

- **2026-10-07: Outermost counting for every environment.** jsdom calls its
  own public API for selector matching and style resolution (one
  `getComputedStyle` call reads ~1,000 `Node`/`Element` getters). Under the
  old count-all default, 92% of recorded operations on floating-ui + solid
  were jsdom internals (8.29M vs 675k). Counting re-opens inside event
  dispatch and custom element lifecycle callbacks so user code is still
  measured. Traces made before this change overcount and should be discarded.
- **2026-10-07: Inject the tracer via a temporary wrapper config** next to
  each package's own Vitest/Jest config, never editing project files. Run the
  project's own runner binary (npx picked up a stray global Vitest 4), and
  always compare against an untraced baseline (two checkouts had broken
  installs that looked like tracer failures).
- **2026-10-07: Data grids as priority targets.** Sonu reports Handsontable
  is very slow under jsdom and AG Grid likely too, while Playwright (real
  browser) is fast on both. Grids are DOM-heavy (many cells, measurement,
  scroll virtualization), so they (a) show which hot paths matter beyond
  typical component tests and (b) make strong stage 3 benchmarks with three
  reference points: jsdom, happy-dom and a real browser via Playwright.
  Caveat: jsdom has no layout, so grids may take different code paths than
  in a browser; the trace will show which.
- **2026-10-07: Report breadth first; treat raw ops as concentrated.** Raw
  operation totals are dominated by a few test files (see Status), so the
  stage 1 report ranks members by how many projects and files use them, and
  shows per-member concentration (share of ops from the top file). Testing
  Library's `waitFor` + `getBy*` error dumps are real, hot test work: fast
  attribute iteration and text reads matter, and the pattern is a stage 3
  benchmark candidate.
- **2026-10-07: Corpus runs are throttled and exclusive.** Two full
  Handsontable runs overlapped (one had been moved to the background) and
  overheated the machine. The harness now defaults to 2 test workers, holds a
  lock so only one run is active, and removes wrapper configs left by killed
  runs. Large suites (Handsontable core, AG Grid) are run by Sonu when
  convenient, not started from a chat session.
- **2026-10-09: Performance rules.** Hot operations O(1) (linked-node tree,
  caches invalidated by version counters, id index, compiled selectors, no
  allocation in hot getters), measured with micro-benchmarks against jsdom
  and happy-dom. Rules in `docs/design.md`. The first implementation used
  child arrays (O(n) sibling access, insertion and removal); replaced before
  further features are built on it.
- **2026-10-09: Build warpdom.** Product decided after the measurements
  and the fast-start spike: a new test DOM, jsdom-compatible, near-free
  startup. Name chosen: warpdom (free on npm and GitHub). Private repository
  for now; public once milestone 1 works and has a benchmark. The DOM is
  written fresh (jsdom and happy-dom are compatibility references, not code
  sources); parse5 may be reused for HTML parsing.
- **2026-10-09: Fast-start spike succeeded.** `docs/fast-start-spike.md`:
  the per-file cost is loading the DOM library (jsdom 176 ms, happy-dom ~85
  ms per fresh worker), not creating windows. A jsdom-shaped prototype (219
  interfaces, 3,710 members, per-window prototypes for isolation) loads in
  11 ms; on 100 trivial test files in Vitest it removed 93% of jsdom's cost
  and 85% of happy-dom's (3.9 s vs 15.2 s and 8.5 s). Compatibility is not
  yet tested and remains the main risk.
- **2026-10-09: Per-file setup is half of test time; the DOM owns the
  bigger part of it.** `docs/setup-cost.md`: across 33 Vitest packages,
  environment setup is a median 29% of time and module imports 15%; tests
  24%. Skipping setup with `--no-isolate` gives 2-7x where safe, but only 5
  of 16 large packages kept all tests passing. Environment setup (fresh DOM
  window per file) can be made cheap without sharing state, so it is DOM
  product territory; import cost is runner territory (Vitest is active
  there). Product direction under consideration: a test DOM built for
  near-free startup and jsdom compatibility (sharpened Product A), rather
  than a test runtime (Product B).
- **2026-10-08: The case is jsdom compatibility at happy-dom speed, not
  "faster than happy-dom".** Experiment on 9 suites (`docs/env-experiment.md`):
  jsdom is a median 37% of CPU time in jsdom suites, happy-dom 9%; switching
  to happy-dom gives a median 1.4x wall-time speedup but every jsdom suite
  lost tests (behavior gaps, plus tests coupled to jsdom's object shapes such
  as spying on prototype getters). A DOM faster than happy-dom could save at
  most ~10% of test time. Routes to weigh: improve happy-dom's compatibility,
  speed up jsdom, or build a jsdom-shaped, happy-dom-fast DOM.
- **2026-10-08: Report review decisions.** An independent fact-check
  verified ~190 figures and flagged overstated wording, all fixed: causal
  claims about tooling are framed as measured in a controlled test, "returns
  zero" is qualified (mocks are invisible to the tracer), host share is given
  per project (median 5.4%, raw 29% is mostly two Jest suites), pass parity
  is stated as identical pass/fail/skip counts with the 369 pre-existing
  failures disclosed, and merged CSSStyleProperties/CSSStyleDeclaration
  figures are given. `performance.now` was confirmed by stack sampling to
  come from React's scheduler; it is only visible under Jest because Vitest
  supplies its own `performance`. Constructors are not counted for this
  report (it would mean replacing global constructors and risks breaking
  `instanceof` checks). Aggregated data is in `docs/data/`; per-file traces
  go in a release at publication; figures wait for the publication venue.
- **2026-10-08: Every window on a shared global is instrumented.** Vitest 2
  with `isolate: false` (solid) installs a new jsdom window per test file on
  the same global; the tracer only instrumented the first, so solid recorded
  nothing. Fixed; solid re-traced.
- **2026-10-08: Private-symbol members are not DOM API.** happy-dom keys
  ~50 internal methods with private symbols (`[getTokenList]`, ...). The
  report leaves them out of every figure; only well-known symbols count.
- **2026-10-08: Host APIs reported separately.** `Performance#now` (62.5M
  calls, React Spectrum and Mantine) and `navigator` are host services, not
  the document tree: 29% of operations.
- **2026-10-08: Listener wrappers are transparent.** zone.js stores what
  `addEventListener` receives and Angular's DebugElement identifies its own
  listeners by their source text (`__ngUnwrap__`); the wrappers broke 18
  ngx-formly tests. Wrappers now report the original listener's
  `toString()`, name and length.
- **2026-10-08: Count only listener code during event dispatch.** Counting
  used to re-open for the whole `dispatchEvent`/`click`/... call, so the DOM
  implementation's own dispatch work was counted (AG Grid on happy-dom:
  millions of `Event#eventPhase`, `Event#type`, `[getTokenList]`). Fixed:
  listeners and `on*` handlers are wrapped at registration and counting
  re-opens only while they run. Traces made before this fix (all projects so
  far) are re-run in the final pass.
- **2026-10-08: Corpus runs use Node 22.23.3** (`nvm exec 22.23.3`), which
  newer repos require (material-ui needs >=22.23.3, AG Grid ^22.21.1); Sonu's
  default Node stays 22.17.1. All projects are re-run on it in the final pass
  so the dataset uses one Node version.
- **2026-10-08: pnpm 12 needs a newer Corepack.** Corepack 0.33 (bundled
  with Node 22.17) looks for pnpm 12's removed `bin/pnpm.cjs`. Sonu upgraded
  to Corepack 0.36 (engine warning on Node 22.17, works); the stale cached
  pnpm 12 downloads also had to be deleted from
  `~/.cache/node/corepack/v1/pnpm/`.
- **2026-10-08: Grids do far more DOM work per test.** AG Grid: 155k
  operations per test file vs 46k (CopilotKit) and 1k-28k for other
  component libraries; `HTMLElement#style` 9,655 and `requestAnimationFrame`
  113 per file. Both grids share members no component library uses:
  `before`, `prepend`, `childElementCount`, `offsetTop`/`offsetLeft`,
  `border*Width`, `queueMicrotask`.
- **2026-10-08: Handsontable is layout- and style-heavy.** Per test file it
  calls `getComputedStyle` 940 times and reads `clientHeight`/`clientWidth`/
  `offsetWidth`/`scrollWidth`/... 150-260 times each, far more than any other
  project. jsdom has no layout, so every one of those reads returns 0; grid
  code under jsdom measures nothing. `HTMLElement#style` alone is 13.6% of its
  operations. Candidates for the new DOM: a cheap `getComputedStyle` and an
  optional simple layout model.
- **2026-10-08: Tracer never instruments ECMAScript built-ins of any realm.**
  jsdom's window has its own realm; the prototype walk stopped only at this
  realm's `Object.prototype`, so jsdom's `Object.prototype` (11 methods) was
  wrapped in every jsdom run. Under Jest, test code runs in that realm, so
  `hasOwnProperty`/`valueOf`/... calls were counted as DOM use and slowed the
  suites. Fixed (walk stops at any prototype-less root); all jsdom projects
  were re-run on 2026-10-08 (floating-ui, solid, analog, CopilotKit,
  Handsontable), all matching their baselines. Handsontable's core suite
  overhead dropped from 3.2x to 2.2x. happy-dom shares Node's realm and was
  unaffected.
- **2026-10-07: Tracer never wraps test framework globals.** Found on
  Handsontable: Jest installs `describe`/`it`/... on the jsdom window, the
  tracer wrapped them as window functions and the wrappers hid `it.each`,
  breaking 38 of 520 files. Known framework globals are excluded by name, and
  any window function with extra own properties is skipped (DOM functions
  never have them).
- **2026-10-07: Corpus builds.** Monorepos often test against built
  workspace packages; corpus entries can declare a `build` command (run with
  `NX_NO_CLOUD=true` so results do not depend on other projects' remote
  caches).
- **2026-10-07: Tracer is a no-op in non-DOM files.** Found on CopilotKit:
  files with `// @vitest-environment node` used to fail under the tracer.
- **2026-10-07: `DOM_TRACE_PROJECT`** names the project so monorepo packages
  count as one project in breadth metrics.

- **2026-10-09: warpdom is written from the specs, not from jsdom.**
  Algorithms come from the DOM/HTML/CSSOM/Selection specs, designed for
  warpdom's tree; jsdom's and happy-dom's source is not read or copied, even
  though their licenses would allow it. Their code carries their
  architecture's costs, and an independent implementation is part of the
  pitch. jsdom remains the black-box reference for behavior (parity tests),
  and data tables are generated from the specs' WebIDL (@webref/idl).
  Cleanup: focus update steps rewritten from the HTML standard, select and
  form activation reviewed against the spec, reflection and element tables
  regenerated from @webref/idl.
- **2026-10-11: CSSOM conformance (WPT css/cssom).** Full directory, 250
  files, warpdom 45.4% -> 59.4% score, 58.8% -> 66.5% subtests (2,523 ->
  2,854 of 4,294; jsdom 30.1.2: 63.8%, 66.6%), no file worse. Fixed from the
  specs, with parity tests where jsdom agrees: rule parsing and mutation
  (insertRule/appendRule take exactly one rule, @import/@namespace
  constraints, detached rules, argument counts, @import layer/supports and
  an empty imported styleSheet as in jsdom 30, keyframes keyText and
  indexed getter, @page with margin rules and CSSPageDescriptors,
  @container, @scope, @counter-style), selectorText validation (loose, as
  jsdom 30), MediaList normalization, style elements re-parsed on child
  changes, HTMLStyleElement.disabled, indexed and iterable
  CSSStyleDeclaration. Behaviors where warpdom differed from jsdom and now
  matches it per profile: rules in top-level `@media all/screen` apply in
  getComputedStyle (jsdom 26: screen only); style writes queue
  MutationObserver records and attributeChangedCallback (and
  el.attributes saw a style attribute added by a style write late);
  `style.x = undefined` is ignored (warpdom removed the declaration);
  custom properties keep their text and case; integers keep their digits;
  `, ` in min()/max()/clamp()/gradients (27+), between font families and
  background layers; url() quoted in background(-image) (27+: also
  content, list-style-image, mask-image, filter); background-position
  split into -x/-y and serialized as x y per layer, the background
  shorthand setting all its longhands, background-repeat shortest form
  (27+); `color: red !important; color: blue` keeps red (27+); writing ''
  to a computed style throws (28+); CSS-wide keywords lowercased; jsdom 26
  profile: insertRule ignores text after the rule.
  Performance (bench/style-bench.mjs, bench/style-miss-bench.mjs, cold
  import; medians of 7 alternating runs against main 4d964eb, Node
  22.17.1, shared machine): style write 93.9 -> 90.4 ns, repeated writes
  126.9 -> 126.6 ns, unique values 515.5 -> 524.0 ns (+1.6%), cold load
  15.68 -> 15.86 ms. The unique-value cost is the declared-value checks
  added on cache misses (function arguments, url(), CSS-wide keywords) and
  the attribute bookkeeping each write now does for MutationObservers,
  custom element reactions and el.attributes, which correctness needs.
  Left as is, deliberately: the declaration block's shorthand model
  (jsdom 30 expands padding into longhands, merges border/overflow/
  outline/list-style; warpdom keeps the jsdom-generation behavior already
  chosen), computed-style length and indexed names (jsdom 30 lists
  cascaded properties, jsdom 26 more), adoptedStyleSheets and
  ShadowRoot.styleSheets (jsdom lacks them and Lit feature-detects
  adoptedStyleSheets), <link rel=stylesheet> loading and load/error events
  (jsdom does not fetch by default either: link.sheet is null, the
  HTMLLinkElement-disabled tests wait for a load that never comes, and
  cross-origin SecurityError needs a fetched sheet). Not done: computed
  lengths absolutized (em, rem, vh, in, calc() simplified), which jsdom
  30 does and 26-29 do not (checked black-box with 27.2, 27.4, 29.1): the
  next CSS parity item, best checked on a jsdom 30 corpus suite; system
  colors beyond the grammar's list (mark), oklch() serialization. Many
  remaining css/cssom failures need window named access (`target`,
  `iframe` as globals), which is another branch's area.

## Next steps

1. Milestone 1 (`docs/design.md`): Radix Primitives' suite passes on warpdom
   with the same results as on jsdom. Progress (2026-10-09): Vitest adapter,
   inline styles, all HTML element interfaces, linked-node tree with O(1)
   navigation and id index, live collections, events, MutationObserver,
   window features, on-demand getComputedStyle, TreeWalker/NodeIterator,
   HTML serialization and lazily loaded parsing (parse5), Attr/NamedNodeMap,
   classList, dataset, a compiled and cached CSS selector engine, layout
   stubs and DOMRect, reflected attributes (280, generated from data), form
   controls (values, checkedness, selectedness, labels, validation,
   submit/reset, click() with activation behavior; tested for parity
   against jsdom scenario by scenario), focus (focusing steps, events,
   activeElement, tabIndex), documents without a window and
   DOMImplementation with adoption, screen, canvas stubs, and the CSS object
   model (style sheets, rules, insertRule), ranges and selection, event
   handlers, FormData, shadow DOM core with dispatch per the DOM standard.
   **Done (2026-10-09): all 982 Radix tests have the same status on
   warpdom as on jsdom** (976 pass, 6 skipped/todo, 0 differences).
   Timings (Radix, Vitest, 2 workers, median of 3 interleaved runs):
   jsdom 20.0 s, happy-dom 13.0 s (18 tests fail), warpdom 11.5 s
   (1.75x faster than jsdom, 12% faster than happy-dom).
2. Second suites (2026-10-09), same status as jsdom for every test:
   - Vuetify (Vue, 947 tests): needed the CSS namespace, ARIA reflection
     (Vue sets ariaLabel as a property), the style attribute rule, document
     collections, multi-token autocomplete. jsdom 15.0 s, warpdom 10.0 s.
   - emoji-picker-element (custom elements + shadow DOM, Vitest 3, 160
     tests): needed custom elements, template content cloning and
     transformMode for Vitest 3. jsdom 21.7 s, warpdom 19.3 s (waits).
   - MUI (mui-material, mui-system, mui-utils, mui-lab; React + emotion,
     6,751 tests, 2026-10-09): same status as jsdom for every test. Needed
     class strings (Symbol.toStringTag; Vitest's diff deep-clones objects
     that stringify as [object Object]), a "jsdom" user agent token
     (libraries skip layout checks by it), NamedNodeMap named properties,
     the cascade in getComputedStyle (emotion's style elements), computed
     colors, TouchEvent, and 0px for declared zero lengths.
     Timings (median of 3, docs/head-to-head.md): jsdom 89.4 s, warpdom
     51.5 s; vmThreads: jsdom 29.1 s, warpdom 23.1 s, all with jsdom's results.
     jsdom works with vmThreads here, so warpdom's lead over the pool alone
     is 1.26x.
     Load cost of the MUI work (bench/load.js, Node 22.17.1, median of 5
     interleaved runs against f210f2a): cold load 19.3 -> 20.0 ms, heap
     after load and one window 2.60 -> 2.83 MB; later windows unchanged.
     Accepted: the cascade, colors and CSS property data are what emotion
     suites need, and load stays well inside the 30-40 ms budget. Tried
     emitting the CSS data as a JSON string parsed on first use: -2% cold
     load (within noise), -3% heap; below the 3% bar, reverted.
3. Survey of the other 11 Vitest corpus suites (2026-10-09), each run
   once on warpdom (isolated) against jsdom: svelte (7,818 passing) and
   analog (187) identical; floating-ui, ariakit, element-plus, CopilotKit,
   ark-ui, solid with differences, fixed since in: user agent token form
   (jsdom/), link URL members and navigation, namespaced attributes,
   DOMParser (HTML) and XMLSerializer, iframes, details toggle,
   window.event, same-frame cancelAnimationFrame, Web Storage,
   MessageEvent and postMessage, progress/meter, slots, shorthand and
   declared color serialization. Reruns pending. Not comparable yet:
   ag-grid (behavioural suite timed out; two export tests take 420 s and
   180 s on jsdom), kobalte (workspace package not built: most files fail
   on both DOMs), nuxt-ui (jsdom baseline broken), element-plus pins
   jsdom 16 (some of its tests rely on behavior jsdom 30 dropped).
   Harness: warpdom now runs from a copy inside the package (Vitest hangs
   loading an environment from outside the root with isolate: false).
   Load cost of this round (bench/load.js, Node 22.17.1, median of 5
   against 75bc864): cold load 19.5 -> 20.6 ms, heap 2.84 -> 2.99 MB,
   window creation unchanged; hot members unchanged (bench:hot, all
   within +-2.4%). Accepted: the new interfaces are what the suites use;
   still well inside the budget. Lazy interface creation is the next
   candidate if load grows. Style writes regressed 88.6 -> 196.8 ns with
   declared color serialization; fixed with a cache (92.0 ns).
   Per-file reset (fast mode): Radix 6.1 s and Vuetify 3.0 s with isolated
   results; emoji-picker leaks module state and stays isolated.
   Later: enumerated attributes limited to only known values beyond the
   common ones (referrerPolicy, loading, decoding, fetchPriority, ...
   return their raw value), links (anchor URL members, activation), on* handler properties,
   value normalization in the CSSOM beyond zero lengths.
   Then timings against jsdom and happy-dom, and the load-time budget.
2. Reserve the npm name `warpdom` (placeholder package; Sonu's call, since
   publishing is public).
3. Publish the stage 1 report (venue, figures, raw traces) around the time
   warpdom goes public.

## 2026-10-11: DOM methods, insertion checks, events (branch wpt-dom-methods)

WPT (warpdom, score per file / subtests passed): dom/nodes 56.9% -> 64.0%
(3,803 -> 4,606), dom/events 70.8% -> 75.8% (515 -> 586), dom/traversal
73.5% -> 76.5%, domparsing 63.2% -> 64.9%; no file lost a subtest. Most of
the rest of dom/nodes and dom/traversal (Node-contains, Node-properties,
NodeIterator, TreeWalker: ~3,900 subtests) stops at createCDATASection and
createProcessingInstruction in the shared setup (XML branch).
Done: pre-insertion and replace validity in the standard's order (parents
that cannot have children, the document's one element and doctype, host-
including ancestors through shadow and template hosts), one mutation record
per replaceChild / replaceChildren / textContent / innerHTML / outerHTML /
fragment insertion, ChildNode viable siblings, isEqualNode, element
prefixes (tagName "X:B"), getElementsByTagName(NS) by qualified name,
document and Attr cloning, name validation (DOM's valid element/attribute
local names), createAttributeNS, namespace lookups, template contents in an
inert document, NodeIterator pre-removing steps, :valid/:invalid,
DOMTokenList iterators from Array.prototype, window.event for every target
(the top-level window: listeners run in its realm), default passive touch
and wheel listeners, createEvent's table, listener option conversions,
@@unscopables, DOMParser quirks mode / scripting disabled / URL, transient
MutationObserver registrations.
Environment: on* handler properties on the global now read the window
(Vitest-style installs kept a separate override, so `window.onblur = null`
hid a handler set by `<body onblur>`).
Hot paths (Node 22.17.1, medians of 7 alternating runs against main;
shared machine): insertion and removal (bench/insert-bench.mjs) 55.6 ->
58.0 ns per operation (+4%); createElement + appendChild + text + Event
(create-bench) 179.5 -> 176.6 ns; bench:hot (5 runs) insertBefore first
+5%, removeChild all +5%, appendChild build +2%, setAttribute and
dispatchEvent unchanged; cold load 15.8 -> 15.7 ms. Reason for the
insertion cost: the standard's validity checks (parent and node types,
host-including ancestors, the document rules) and one mutation record per
operation; the element-or-text-into-element case is checked inline in
O(depth) (the existing ancestor walk) and the document rules run only for
a document parent. Name validation is paid once per distinct name
(createElement and attribute names are remembered after the first check).
Not done: setAttribute/removeAttribute on several attributes with the same
qualified name in different namespaces (attributes are keyed by qualified
name: Element-setAttribute, Element-removeAttribute, attributes.html,
getElementById-namespaced-id, Element-setAttributeNodeNS),
Node.moveBefore (jsdom lacks it; libraries feature-detect it), document
character sets, live-collection and named-property cases (collections
branch), DragEvent and TextEvent (jsdom lacks them too).
- **2026-10-11: First full WPT run** (wpt/, WPT 87b5d13099, warpdom cd971f2;
  dom, domparsing, html/dom, css/cssom; 963 files, 133k subtests;
  docs/research/data/wpt/full-2026-10-11-summary.md). Subtests passed:
  warpdom 111,785 (83.9%), jsdom 30.1.2 107,191 (80.5%). Per-file score
  (wpt.fyi style): warpdom 66.5%, jsdom 71.5%. Ahead or level: css/cssom
  64.8 vs 63.8, dom/collections 100 vs 100, dom/lists, dom/traversal 92.5 vs
  89.6, domparsing 86.9 vs 84.9. Behind: html/dom 38.8 vs 69.4 (more
  subtests pass, far fewer files fully: next target), dom/ top-level files,
  dom/abort, dom/events 77.8 vs 79.8, dom/nodes 68.0 vs 69.1, dom/ranges
  87.6 vs 88.6. Wall clock: warpdom 393 s, jsdom 752 s. Earlier the same
  day (sample of 139 files, before the four WPT branches): 63.6% vs 82.8%.

## 2026-10-11: Global attributes, directionality (branch wpt-global-attributes)

WPT html/dom/elements/global-attributes (WPT 87b5d13099): per-file score
34.9% -> 74.8% (jsdom 30.1.2: 72.2%), subtests 109 -> 231 of 250 (jsdom
217); no file lost a subtest.
Done: the directionality from the HTML standard (src/directionality.js):
dir states, dir=auto and bdi (first strong character of the contained
text, skipping bdi/script/style/textarea and elements with a dir state),
auto-directionality form controls (input and textarea values), slots
(assigned nodes; a slot in a shadow tree gives its host's direction),
shadow roots to hosts; `:dir()`; the computed `direction` from the
rendering section's rules ([dir], bdi, input[type=tel]; jsdom 26 profile
keeps '' as jsdom 26 does); dirname in form submission. Strong
bidirectional types come from the UCD (scripts/generate-bidi-data.mjs ->
src/bidi-data.js, 2.5 KB of runs decoded on first non-ASCII lookup).
`HTMLElement.translate` (translation mode), `Document.dir`, `:lang()`
from the language of a node (xml:lang, lang on HTML/SVG, shadow host),
dataset setter errors (SyntaxError, InvalidCharacterError).
Design: directionality is computed when asked and never stored, so
insertion, removal, text and attribute changes do no work for it in any
document (no dir=auto gate needed); a query walks the ancestors and, for
dir=auto/bdi, the descendants up to the first strong character.
Benchmarks (Node 22.17.1, alternating against main, medians of 5): cold
load 17.3 -> 17.0 ms, first window 1.49 -> 1.72 ms (the sum is unchanged:
18.8 ms; the shift follows the name of the new `translate` member, not
work per window), later windows 0.175 -> 0.178 ms; bench:hot (5 runs each
order) within noise; dataset set 159.0 -> 158.5 ns, dataset get 135.5 ->
133.8 ns, an undeclared computed property 76.8 -> 76.4 ns,
matches(':lang(en)') 30.5 -> 29.1 ns. No hot-path slowdown.
Not done: `innerText` (jsdom lacks it; two dir-assorted and one dynamic
test set it), manual slot assignment (`slot.assign()`, jsdom lacks it),
CSS inheritance through slots in the flat tree (getComputedStyle of a
slotted element inherits from its node-tree parent, as in jsdom), several
attributes with one qualified name in different namespaces
(custom-attrs.html; attributes are keyed by qualified name), MathML
elements' dataset (no MathMLElement, as in jsdom), and harness limits:
the-lang-attribute-* measure :lang through layout (offsetWidth),
cdata-dir_auto loads an XHTML iframe.
- **2026-10-11: Document tree accessors** (branch wpt-dom-tree-accessors;
  WPT html/dom/documents/dom-tree-accessors, 46 files). Score 40.5% ->
  98.1%, subtests 94 -> 247 of 263 (jsdom 30.1.2: 95.6%, 243). Done:
  `document.getElementsByName` (it was missing), the `document.body`
  setter, `document.title` per HTML (only ASCII whitespace stripped, SVG
  documents use the root's SVG title, documents whose root is neither
  HTML nor svg have no settable title), and document named properties
  (forms, images, embeds, objects, iframes; Document is
  [LegacyOverrideBuiltIns], so `<form name="body">` hides document.body
  as in jsdom 30 and browsers). Design (src/document-named.js): no Proxy
  around the document; the names are own accessor properties of the
  document, defined when a name appears and deleted when it goes, so reads
  of document members never pass a trap. A deleted property leaves a V8
  object in dictionary mode (document member reads 8 -> 18 ns), so the
  document is made fast again after each deletion (used once as a
  constructor's prototype). Bookkeeping happens in the walk the tree
  already makes for the id index, and only in documents that have owned
  an embed/form/iframe/img with a name or an object with a name or id
  (`namedCandidates`; rare in real suites: plain forms, imgs and inputs do
  not count); name and id changes come through the attribute change
  steps. jsdom before 30 has no named properties, so the profile leaves
  them out. Left: Document.currentScript (the runner does not model it;
  jsdom 2/18, warpdom 3/18) and one nameditem-names subtest (property
  names in tree order: an own property named "42" is listed first, as for
  any object).
  Performance (Node 22.17.1, medians of 5-7 alternating runs against
  main, focused bench in the session scratchpad): setAttribute of id or
  name on any element 42.1 -> 46.3 ns (+10%, the attribute change step
  that checks for the five element types; other attributes unchanged);
  inserting and removing a 4-node subtree in a document with named
  elements 68.7 -> 105.3 ns (+53%, the named walk; a document with ids
  already pays about that: 127.2 -> 127.8 ns, unchanged); bench:hot all
  within +-4% (setAttribute 45.7 -> 46.3 ns), create-bench and
  insert-bench unchanged; document member reads unchanged (10.9 -> 11.2
  ns, noise). Load: cold 17.6 -> 17.2 ms, first window 1.55 -> 1.72 ms
  (together unchanged), next windows 0.187 -> 0.185 ms.

## 2026-10-12: WPT html/dom reflection, resource metadata, dom/abort, dom/ (branch wpt-misc)

WPT 87b5d13099, warpdom score per file (subtests passed), before -> after,
same runner: html/dom/ top-level files 65.5% -> 72.4% (58,180 -> 59,275 of
67,354; jsdom 67.1%); html/dom/documents/resource-metadata-management 56.4%
-> 83.9% (12 -> 17 of 20; jsdom 77.3%); dom/abort 83.3% -> 100%; dom/
top-level files 69.9% -> 80.3% (1,643 -> 1,719; jsdom 83.4%). No file lost
a subtest. aria-attribute-reflection.html was 0/41 because nullable
reflections stored undefined as "undefined" (now 41/41).
Done: WebIDL undefined -> null for nullable reflections (ARIA, role,
crossOrigin); "-0" parses to 0; ASCII case-insensitive keywords; "1.e2";
[LegacyNullToEmptyString]; USVString reflections; submit buttons' form*
overrides; document dir, applets, clear/captureEvents/releaseEvents,
referrer, lastModified, body colors; title/script/a text, datalist
options, map areas, meter/progress labels, track readyState, object
contentDocument, constants on prototypes, navigator productSub/vendorSub,
PointerEvent persistentDeviceId; @@unscopables writable per window;
NodeFilter as a legacy callback interface object; operation lengths;
removing an iframe stops its window's timers and AbortSignal.timeout; a
cookie with a NUL is ignored. Runner: load events no longer use a deleted
window.Event (dom/interface-objects.html); warpdom's document takes the
parsed page's mode (document-compatmode-03).
Performance (Node 22.17.1, medians of 5 alternating runs against main):
cold load 17.7 -> 17.5 ms, first window 1.50 -> 1.56 ms (the new
interface entries and per-window @@unscopables objects; inside budget),
next windows 0.180 -> 0.184 ms; bench:hot within noise. input.type:
14.3 -> 12.7 ns (a lowercase known type skips lowercasing).
Tried and reverted: naming accessor functions "get <name>" (idlharness
checks it, ~550 subtests): +0.3 ms per first window (renaming ~400
functions), not worth it for a check no test suite makes.
Left: element reflection (ariaActiveDescendantElement, ariaLabelledByElements;
jsdom lacks them, libraries may feature-detect them), inert, referrerPolicy,
loading, decoding, fetchPriority, link.as, enterKeyHint, translate,
draggable (feature detection risk; behavior not implemented), XPath
(XPathResult, document.evaluate), accessKeyLabel, input width/height,
img width/height setter range, idlharness argument-count checks (every
operation would need a length check) and accessor names, the global's
addEventListener identity (Vitest-style install), readyState transitions
and Last-Modified headers (runner), iframes loading cross-origin pages.
- **2026-10-12: Node 22.12 or later.** `engines.node` is `>=22.12` (was
  `>=20.19`): the XML parser dependency needs it, and Node 20 is past its
  end of life. `.nvmrc` selects Node 22 (`nvm use` picks the newest 22.x
  installed; 22.17.1 and 22.23.3 here).
- **2026-10-12: html/dom after the html/dom work** (main 8a78ca5, WPT
  87b5d13099, --jobs 1; docs/research/data/wpt/htmldom-2026-10-12-summary.md):
  per-file score warpdom 72.1% vs jsdom 69.4% (was 38.8%); subtests
  59,796 vs 52,869 of 69,303. Ahead or level in every subdirectory except
  innerText/outerText (both 3.2%: neither has innerText).
- **2026-10-12: Reproducibility and a compare command before going
  public.** Two audiences need two tools. (1) People checking our claims
  should reproduce the published numbers from the warpdom repository alone,
  so before warpdom goes public the corpus timing moves here (harness,
  corpus list with pinned commits, timing scripts and the GitHub Actions
  workflow, e.g. under bench/corpus/). Until then it stays in
  dom-api-tracer (.github/workflows/timing.yml, corpus/pins.json,
  scripts/research/), which goes back to its original purpose afterwards:
  tracing which DOM APIs test suites use. (2) People trying warpdom on
  their own project need one command, `npx warpdom compare`: runs the
  project's tests on jsdom and on warpdom alternating, reports the speedup
  and every test whose status differs (the corpus survey for one project),
  next to the existing `warpdom vitest run`, with a CI example. It is also
  how we collect evidence from real application suites.
  Design: docs/compare.md (decided: 1 indicative round by default, warm-up
  only with more rounds, per-file environment comments reported but not
  switched in v1, no happy-dom column, exit code 1 on any pass-to-fail
  change, the corpus timing reuses `compare()`).

- **2026-10-12: Timing moves to GitHub Actions; why speedups vary.**
  - Laptop timings can be disturbed by other jobs, so the reference
    timing now runs in dom-api-tracer's `timing` workflow: one job per
    project, pinned commits, alternating DOMs, with options for
    experiment configurations and per-file phase timings.
  - The local single-session re-timing (2 rounds, stopped early) gives a
    drop-in median of 1.25x over 14 suites, faster on all 14.
  - ariakit is wait-bound: warpdom does 7.5x less DOM work, but the test
    processes mostly wait for animation frames paced at a real 60 Hz.
    Experiment `exp/fast-frames` (frames without the real-time wait,
    opt-in) is being measured.
  - solid is 0.94x on a runner. That was first blamed on a 0.8 s cost of
    loading warpdom as a custom environment in Vitest 2. That was wrong:
    14 of solid's files pin jsdom with a `@vitest-environment` comment,
    so the "warpdom" run loaded both DOMs. The same affected svelte
    (84.5% of its tests). The harness now switches such files
    (dom-api-tracer ceffbd6); see the correction in docs/research/README.md
    section 3. With the switch, svelte shows 55 real differences, now being
    fixed.
  - Details in docs/research/README.md (3.2, 3.4, F6, F7).

## 2026-10-12: `warpdom compare`, milestones 1-3 (branch feat/compare)

Implemented (docs/compare.md): `src/compare/` (Node only; exported as
`warpdom/compare`) and `warpdom compare` in bin/warpdom.js. The harness
pieces from dom-api-tracer's trace-corpus.mjs moved here without the tracer:
wrapper configs named `*.warpdom-compare.<role>.*` (only such names, the
`node_modules/.warpdom-compare` copy and directories compare created while
empty are ever deleted), `<out>/pending.json` written before every temporary
file, cleanup in finally, on SIGINT/SIGTERM/SIGHUP and by the next run, a
lock per output directory, `git status --porcelain` before and after. A
config probe (the wrapper describes the projects and stops the runner)
finds the DOM projects before any test runs; exit 2 when there are none.
`--correctness` (one run each), `--rounds n` (alternating; untimed warm-up
pair when n >= 2), flaky detection on both sides, regression/fixed/other
classes and groups by status change and first error line, report.md
(summary without file or test names, then details), results.json, logs,
environment record. Per-file environment comments are counted and their
tests left out of the comparison (status changes there are listed).
Smoke tests (2 workers): solid packages/solid (Vitest 2) same results;
14 of its files (268 of 482 tests) pin jsdom with a comment, and warpdom
is 1.21x slower there (the warpdom run loads both DOMs); one
transition test in a pinned file failed in warpdom runs only (isolate:
false shares the worker). react-hook-form (Jest 30, jest-fixed-jsdom):
1,524 tests same, 1.14x faster over 2 rounds.
Open: monorepos (milestone 4), --explore (5); Jest tests of Node
projects are counted in the totals (Jest's JSON has no project per file);
the solid numbers argue for switching docblock-pinned files after all.
Update (same day): compare now switches Vitest test files that pin jsdom
or happy-dom with a comment (as the corpus harness does since
dom-api-tracer ceffbd6): the wrapper patches fs.promises.readFile in
Vitest's main process so the comment names `warpdom-compare` (resolved as
a temporary `vitest-environment-warpdom-compare` package) or the baseline;
Jest pins stay reported and not compared. solid again: all 482 tests
compared, same results; 1.03x faster over 2 rounds (spread 1.01x-1.05x),
was 1.21x slower with both DOMs loaded. The "Transition memo stale read"
test passed in all 4 warpdom runs (it failed in 3 of 4 when pinned files
stayed on jsdom next to warpdom files in the shared worker), which points
to the mixed environments in one worker.

- **2026-10-12: jsdom 25 and its cssstyle (svelte).** svelte (Vitest 4,
  jsdom 25.0.1, all files on warpdom) showed that jsdom 26 and earlier
  behave like the cssstyle 4.x they load, not only like their own version:
  svelte's lockfile has cssstyle 4.1.0, a fresh jsdom 25 install gets
  4.6.0. Observed (black box, jsdom 25.0.1 with each cssstyle 4.x, jsdom 26
  and 30):
  - Undeclared computed color (and the border colors derived from it): ''
    before cssstyle 4.4, 'CanvasText' in 4.4 and 4.5, 'canvastext' from
    4.6 (jsdom 26), rgb(0, 0, 0) from jsdom 27.
  - url() in background and background-image serializes without quotes
    before cssstyle 4.3.1 (url('a.png') -> url(a.png), also in the style
    attribute and the computed value), quoted from 4.3.1 on.
  - cssstyle 4 parses 54 properties (margin, padding, the border ones,
    width, height, top..left, colors, fonts, flex, background); every other
    value is kept as written: min-height: 0 stays 0 (warpdom wrote 0px),
    gap: +.5 stays +.5. Same in jsdom 25 and 26.
  - Computed border shorthands (border, border-top..left, border-width,
    -style, -color) are the declared values, colors as written: border:
    100px solid pink computes to 100px solid pink (jsdom 30: rgb(255, 192,
    203)); border declares the sides too, a later border-top-color does not
    change them, border-top-width alone leaves border-top empty. jsdom 27
    and 28 differ again (border '' for named colors); not modeled.
  - Vitest's jsdom environment defines global getters for matchMedia,
    createPopup, scrollLeft and scrollTop even though jsdom lacks them, so
    a test that assigns Window.prototype.matchMedia (svelte's helpers) makes
    window.matchMedia work; warpdom's Vitest environment now does the same.
  warpdom: createWindow takes `cssstyle` (the adapters read it next to the
  jsdom they detect; `environmentOptions.warpdom.cssstyle` /
  `testEnvironmentOptions.cssstyle` override), validation mode 'jsdom25'
  (= 'jsdom26' with unquoted url()s) for cssstyle before 4.3.1, and
  compat.rootColor. Without a cssstyle version the jsdom 25/26 profile
  stays as before (latest 4.x). svelte: 55 -> 30 differences; the rest are
  <select>, media, draggable, hydration and script execution.
  Not modeled: cssstyle before 4.4 also leaves float and the font
  properties unparsed and parses the others more loosely (52 properties
  differ from 4.6 on a sweep, e.g. border: 1px solid #ff0000 keeps #ff0000,
  currentcolor stays the computed border color); jsdom 26 lowercases units
  in parsed lengths (1PX -> 1px).
- **2026-10-12: svelte's remaining differences: select, observers,
  scripts, media.** With all of svelte's files on warpdom, 30 tests still
  differed after the jsdom 25 profile; now 1.
  - select: the selectedness setting algorithm reran after any change in
    the document (treeRev), so a select left with no selected option
    (selectedIndex = -1, or a value matching none) got its first option
    back at the next unrelated change. It now reruns only when the list of
    options gained or lost options (compared lazily with the list it last
    settled), when an option asks for a reset, or when the size or
    multiple attribute is set (jsdom does that even for the same value).
    jsdom also reruns it for any element inserted or removed anywhere in
    the select; not modeled (no subtree revision counters). Like jsdom, a
    disabled attribute change does not reset (WPT's newer
    select-attribute-change-reset expects it: 2 subtests).
    HTMLSelectElement is iterable over its options; select[0] (indexed
    properties on an element) is not supported.
  - MutationObserver: observe() counts registrations in the node's
    document, and adoption did not move the count, so a node observed
    while in a template's contents document (svelte clones templates) got
    no records after moving into the page. adopt() now moves it.
  - Scripts: a classic inline script made by script (createElement,
    cloneNode, importNode; not the parser) runs when it becomes connected,
    as in Vitest's jsdom (runScripts: 'dangerously'); document.currentScript;
    errors go to the window's error event. Parser-made scripts never run but
    their clones do; src scripts load nothing; module scripts do not run.
    jsdom 30 runs a fragment's scripts after all its children are in, runs
    a connected script when text is inserted into it, and runs scripts in
    shadow trees; earlier profiles do neither. Vitest (both pools) and Jest
    run them in the test realm (window[S].runScript); a standalone window
    uses `with (window)` and a direct eval, so top-level var declarations
    stay local. Insertion pays only in documents that had such a script
    (scriptCount, like frameCount).
  - HTMLMediaElement: muted and volume changes fire volumechange
    (synchronously before jsdom 30, a task from 30). HTMLElement.draggable.
  - Pre-insertion validity errors carry jsdom's messages (svelte's
    hydration tests compare DOMExceptions), and a childless shadow host or
    template can no longer be inserted into its own shadow tree or contents.
  Left: hydration/whitespace-at-block-start. In Vitest's default pool,
  jsdom's DOMException comes from jsdom's script context, so it is not
  `instanceof Error` of the test realm and svelte does not append its
  component stack to the message; warpdom's DOMException is Node's (an
  Error). Matching it would mean a DOMException outside the test realm's
  Error hierarchy only in the non-VM pools; not done (broad effect).
  WPT (--jobs 1; the-select-element, the-option-element, dom/nodes):
  7,339 -> 7,350 subtests (insertion-removing-steps 8 -> 19; the runner
  now runs inserted scripts with vm.runInThisContext). Performance (Node
  22.17.1, 5 alternating runs): cold load 18.2 -> 18.5 ms (scripts.js),
  first window 1.85 -> 1.84 ms, bench:hot appendChild 86.5 -> 87.4,
  insertBefore 122.8 -> 123.3, removeChild 171.4 -> 169.6, setAttribute
  45.4 -> 45.6 ns (noise).

## 2026-10-12: `warpdom compare`, milestone 4: monorepos (branch feat/compare-monorepo)

Compare now runs on monorepos (docs/compare.md, "Monorepos"); it exited 2
on Vitest workspaces before. Vitest 2 to 5: `test.projects` and
`test.workspace` (inline objects, functions, promises, `extends: true`,
Vitest 5's inherit-by-default, `extends: '<file>'`) and workspace files
(Vitest 2 and 3, also without a root config). Jest: inline projects and
project paths/globs (`<rootDir>/packages/*`); a self-referencing project
now runs through the wrapper instead of being dropped (the harness dropped
the root project when other projects were listed). Project strings are
resolved as the runners do (own glob, no dependency); each config found
gets its own wrapper. Running from a package inside a monorepo uses the
hoisted runner binary. A small temporary reporter records which project
ran each file (neither runner's JSON has it): test keys carry the project,
node and browser-mode projects are not compared (this fixes the open
"Jest Node projects counted in the totals"), a DOM project left unswitched
is reported, and report.md details have counts per project.
Tests: unit tests for globbing, resolution, the wrappers, per-project
results; end-to-end fixtures for Vitest projects (jsdom, node, a happy-dom
project in its own config, a directory without one, a file in two
projects), running from a package directory, a Vitest workspace file
(opt-in, WARPDOM_COMPARE_VITEST_LEGACY; passed with Vitest 2.1.9 and
3.0.9) and Jest projects (opt-in, WARPDOM_COMPARE_JEST; passed with Jest
30). The projects fixture also passed on Vitest 4.1.7.
Smoke tests (--correctness, 2 workers, git status unchanged after each):
react-hook-form (Jest 30, Web + Server projects) 1,515 tests same, Server
(9 tests, node) not compared; radix-primitives (Vitest 4.1.7, unit + rsc)
982 same, rsc (64, node) not compared; floating-ui packages/react-dom
(Vitest 3.0.9, run from the package, binary hoisted) 15 same; vuetify
packages/vuetify `src/util` (Vitest 4.1.11, unit + browser) 127 same, the
browser project (3 tests, chromium) not compared.
Open: projects only defined in other files are known after the first
baseline run (baseline name guessed from installed packages until then);
nested project strings in Vitest 5 project configs are not resolved.

- **2026-10-12: EventModifierInit's other modifier keys.** Found by the
  three-way GitHub run once ariakit's `shims.jsdom.test.ts` (pinned to
  jsdom with a comment) ran on warpdom: `new KeyboardEvent('keydown',
  { modifierCapsLock: true }).getModifierState('CapsLock')` must be true.
  Black-box facts (jsdom 25, 26 and 30 agree): the ten `modifier*` init
  members (AltGraph, CapsLock, Fn, FnLock, Hyper, NumLock, ScrollLock,
  Super, Symbol, SymbolLock) are read by `getModifierState` on MouseEvent,
  PointerEvent, WheelEvent and KeyboardEvent; they are not attributes;
  keys are case-sensitive; TouchEvent has no `getModifierState` (warpdom
  had one; removed). The event keeps its init dictionary and reads the key
  when asked: reading ten absent keys at construction cost 12-20% of
  `new MouseEvent`/`new KeyboardEvent`; now construction is unchanged.

- **2026-10-12 (night): GitHub results and open decisions.** Details in
  docs/research/README.md 3.6.
  - Three-way: warpdom faster than jsdom on all 14 suites; median 1.32x
    (13 suites) or 1.43x (with handsontable's 8.84x from the two-way run).
    happy-dom 1.30x but changes results in 12 of 13 suites; warpdom 0-2
    per suite (ariakit 11: 9 jsdom-fail plus 2 fixed in c9a06c4).
  - Fast mode median 1.64x over 11 Vitest suites (MUI 8.14x, Vuetify
    6.56x, Radix 6.03x); 0-2 differences except ariakit.
  - WPT: score per file 72.5% vs jsdom 71.1%, subtests 85.1% vs 80.5%.
  - **To do:** handsontable three-way rerun (its jsdom core exceeded the
    old 20-minute harness limit; now 45 minutes, and a failed package
    makes the round NA).
  - **Decision pending: fast frames.** exp/fast-frames makes ariakit
    1.61x faster than warpdom default (2.31x vs jsdom), no change
    elsewhere, but changes 3 test results in ariakit and about 3 in ark-ui.
    Only as an opt-in; build properly (environment option, frame
    timestamps advancing 16.7 ms, tests) or drop.
  - **Decision pending: feat/dom-gaps** (innerText/outerText, namespaced
    attributes keyed by namespace, XPath 1.0 lazily loaded; worktree
    ../warpdom-gaps). Not merged: bench:hot shows getAttribute 17.4 ->
    19.5 ns and setAttribute 44.8 -> 50.6 ns (medians of 5). About 3 ns of
    it is the new attrName (keeping attribute case for HTML elements in XML
    documents); with main's attrName getAttribute is level and setAttribute
    +3.5% (the namespace lookup). Also open: jsdom has no innerText at
    all, so adding it can change results for code that checks for it.
    XPath and the slot-inheritance test are independent of both issues.

## 2026-10-12: innerText, namespaced attributes, XPath (branch feat/dom-gaps)

WPT 87b5d13099, --jobs 1, warpdom subtests before -> after (jsdom 30.1.2
for reference): the-innertext-and-outertext-properties 13 -> 1,401 of
1,404, score 3.2% -> 99.9% (jsdom 13, 3.2%); domxpath 2 -> 109 of 113,
score 3.6% -> 94.0% (jsdom 55, 56.3%; xml_xpath_runner needs
XMLHttpRequest in the runner, both engines; run directly, its 1,024 cases
pass on warpdom and jsdom); dom/nodes 7,103 -> 7,148 of 9,735, score
89.1% -> 91.3% (attributes.html 56 -> 67 of 67, namespaced-attribute-
mutations 2 -> 24 of 24, getElementById-namespaced-id, Element-
setAttribute/removeAttribute/setAttributeNodeNS now all pass, as in
jsdom); html/dom/elements/global-attributes 231 -> 235 of 250
(custom-attrs, dir tests that set innerText); domparsing unchanged. No
file lost a subtest.

- **innerText / outerText** (src/layout.js). jsdom 25, 26 and 30 have
  neither (black box: `'innerText' in HTMLElement.prototype` is false; an
  assignment is an expando), so there is no version to key on; warpdom
  implements them as browsers do, for code and tests written against
  browsers (WPT, happy-dom suites, libraries that read innerText). The
  getter runs the HTML standard's rendered text collection steps without
  layout: rendered = connected, in a document with a browsing context, no
  display: none on it or a flat-tree ancestor, not inside replaced
  content, a closed details (except its summary), unslotted host children
  or SVG outside text; display, visibility, white-space and text-transform
  come from the computed style (a UA white-space for pre, listing, xmp,
  plaintext, textarea, nobr); block-level boxes, p (2 line breaks), table
  cells (tabs), rows (newlines), atomic inlines (inline-block, replaced
  elements, select), floats and absolute positioning are approximated by
  display and position; CSS white-space collapsing (across element
  boundaries, at line starts and ends, around atomic inlines, pre-line
  segment breaks) runs in one pass. Not being rendered gives textContent.
  Setters: the rendered text fragment (br for each line break), one
  mutation record; outerText replaces the element and merges adjacent
  text. Left: ::first-line/::first-letter styles (3 WPT subtests).
  Risk to watch in the corpus: code that feature-detects innerText now
  reads the rendered text instead of textContent.
- **Namespaced attributes** (src/attributes.js): attributes are keyed by
  namespace and local name (no namespace: the local name, the hot case;
  namespaced: "\0ns\0local", with prefix and qualified name in attrNS), so
  attributes with one qualified name in different namespaces coexist,
  getAttribute/setAttribute/removeAttribute/toggleAttribute/
  getAttributeNode/NamedNodeMap find the first with the name, *NS lookups
  are O(1) (were a scan), setAttributeNode(NS) replaces in place, and the
  change steps of HTML attributes (id, style, class, slot, event
  handlers, form controls) see attributes in no namespace only.
  Attribute names keep their case on HTML elements in XML documents (the
  document is looked at only for a name with uppercase letters).
  Serialization uses the qualified name, as jsdom does (the standard
  writes xlink: for any XLink prefix). Black-box jsdom facts: parse5
  gives xlink:href/xml:lang namespaces on SVG, xmlns:foo and foo:bar stay
  in no namespace; jsdom 25/26 still find a replaced attribute by its old
  qualified name (not matched); see "Deliberate deviations".
- **XPath** (src/xpath.js, interfaces in src/dom-parsing.js): XPath 1.0
  (lexer with the lexical disambiguation rules, recursive descent parser,
  tree-walking evaluator over the linked tree, document order by one tree
  walk), XPathResult (all ten types; iterators invalidated by tree and
  attribute changes in the jsdom 30 profile, as jsdom 30 does; jsdom 25/26
  never invalidate), XPathExpression, XPathEvaluator,
  Document.evaluate/createExpression/createNSResolver, callable and
  object resolvers (exceptions reported, prefix then unresolved), HTML
  rules for attribute name tests. The engine imports nothing and is
  loaded on first use through setXPathLoader (the Node entry requires it,
  like parse5), with the core's internals passed in. jsdom facts and
  deviations: see "Deliberate deviations"; jsdom 30 vs 25/26 differ only
  in invalidation and in TypeError vs XPathException(52).
  `//p` in a 3-node document: 0.63 us per evaluate (jsdom 20.95 us);
  first use (load + compile) 1.15 ms (jsdom 1.56 ms).
- **CSS inheritance through slots: not changed.** Black box: jsdom 25, 26
  and 30 compute a slotted element's inherited properties (color,
  font-size, visibility, cursor) from its host, not from the slot; warpdom
  already does the same, so flat-tree inheritance would change results
  tests see. Locked in with a parity test (test/slots.test.js).

Performance (Node 22.23.3, 5 alternating runs against main, medians):
cold load 16.2 -> 16.2 ms (innerText and the XPath interfaces live in
existing modules: as separate files they cost +0.3 ms), first window
1.55 -> 1.56 ms, next windows 0.18 -> 0.18 ms; create-bench 182.9 ->
185.5 ns (noise range 178-194), insert-bench 59.1 -> 58.9 ns; bench:hot
within +-3% except setAttribute 45.7 -> 49.0 ns (+7%; focused bench
22.1 -> 25.0 ns) and closest("[data-index]") 166.4 -> 156.3 (-6%).
Reason for setAttribute: it must change the first attribute with the
qualified name in any namespace (DOM; WPT and jsdom agree), which costs
a check for namespaced attributes per call, and attribute name
lowercasing now looks at the document for names with uppercase letters
(XML documents). Variants that moved the check into the write path or
gated it on a module flag measured the same (V8 inlining of the write
path decides most of it). getAttribute 17.2 -> 16.7 ns.
Left: `[ns|name]` needs @namespace (not in the DOM API); element type
selectors with namespaces (`*|tag`, ParentNode-querySelector-namespace-
tagname-attribute 3 subtests); HTML attribute selectors matching
uppercase names set with setAttributeNS case-insensitively (jsdom does;
needs a scan on misses); XPath namespace axis (empty, as in browsers);
declarative shadow DOM (xpath-shadow-dom 1 subtest).

- **2026-10-12: Attribute hot paths after namespaced attributes
  (feat/dom-gaps, before merging).** bench:hot medians of 5-7 alternating
  runs, main vs branch, Node 22.23.3:
  - The agent's version: getAttribute 17.4 -> 19.5 ns, setAttribute
    44.8 -> 50.6 ns.
  - Fixes:
    - attrName is small again: the document is consulted only for a name
      with uppercase letters, in a separate function (about 3 ns of
      getAttribute).
    - setAttribute is main's one-liner again; the first-by-qualified-name
      lookup moved into writeAttributeValue, behind `es.attrNS != null`.
  - Now: getAttribute 17.1 vs 17.0, appendChild/insertBefore/removeChild
    level, closest -7%, setAttribute 45.5 -> 48.8 (+2-3 ns).
  - Bisecting the branch's commits puts about 1.5 ns of that at the
    innerText commit, which does not touch the setAttribute path (layout or
    JIT noise between checkouts). About 1 ns is the namespace handling the
    spec requires.
  - Tried and rejected:
    - A per-element `lc` flag set at creation: getAttribute -0.6 ns, but
      appendChild +12%, insertBefore +8%, removeChild +7% (a larger
      element state shape).
    - `attrNS: null` in the initial shape: no gain.
  - Merged on Sonu's instruction ("optimize the attribute part, then
    merge").

- **2026-10-12: Fast frames as an opt-in** (decided by Sonu: build it, off
  by default). Option `fastFrames` (createWindow; Vitest
  `environmentOptions.warpdom.fastFrames`; Jest
  `testEnvironmentOptions.fastFrames`; inherited by iframes): a frame
  starts as soon as the event loop gets to it instead of after 16.7 ms.
  Frame semantics are kept (batching, order, cancellation, one real
  timestamp per frame). Timestamps stay real, so duration-based animations
  are not shortened. `warpdom compare --fast-frames` shows a suite's speedup
  and every test it changes. docs/fast-frames.md. The experiment branch
  exp/fast-frames (an environment variable read in the core) is replaced
  by this and deleted.


- **2026-10-12: Configuring warpdom in Vitest.** Found while writing the
  README: Vitest takes a package named `vitest-environment-<name>` or a path
  as `test.environment`, so `environment: 'warpdom'` (as docs/fast-mode.md
  showed) and `'warpdom/vitest'` both fail to resolve. Jest's
  `testEnvironment: 'warpdom/jest'` works. Now:
  `import { environment } from 'warpdom/vitest/environment'` gives the path
  (a tiny module, so the config does not load the DOM), and `withFastMode`
  turns `'warpdom'` into it. Release decision: also publish a
  `vitest-environment-warpdom` package (name free on npm) so plain
  `environment: 'warpdom'` works.

## 2026-10-12: WPT gaps against jsdom in dom/, dom/events, dom/ranges, dom/nodes (branch feat/wpt-dom)

WPT 87b5d13099, run locally per directory with --jobs 1, Node 22.23.3,
jsdom 30.1.2 as reference. Scores are per file against the union of
subtest names (as `wpt/summary.mjs` side by side); "before" is main
1258109 (newer than the CI run's d7546a7: XPath and namespaced
attributes were already merged, so top-level dom/ started at 90.8%, not
80.3%). No subtest that passed before fails now in any of the four.

| Area | warpdom before | warpdom after | jsdom | subtests warpdom before -> after (jsdom) |
| --- | --- | --- | --- | --- |
| dom/ (10 files) | 90.8% | **95.9%** | 93.2% | 1,819 -> 2,001 of 2,102 (1,337) |
| dom/events | 77.8% | **79.75%** | 79.78% | 594 -> 604 of 715 (481) |
| dom/ranges | 87.6% | **89.2%** | 88.6% | 38,990 -> 40,318 of 44,494 (40,317) |
| dom/nodes | 72.7% | **74.0%** | 69.1% | 7,175 -> 7,211 of 9,922 (7,137) |

Subtests jsdom passes and warpdom fails: dom/ 10 -> 2, events 32 -> 27,
ranges 3 -> 0, nodes 36 -> 1.

Fixes, by cause:
- **WebIDL details** (idlharness): operations called with too few
  arguments throw a TypeError (getAttribute(), setAttribute('a'),
  addEventListener('x'), createElement(), contains(), initEvent(),
  Range.setStart(node), ...; the last required argument is tested for
  undefined first, so the common path never reads arguments.length);
  constructor lengths (Event and subclasses 1, MutationObserver,
  StaticRange); add/removeEventListener and createElement(NS) lengths;
  @@iterator not enumerable; brand checks (contains(null), isSameNode,
  hasFeature, cancelBubble setter, documentURI, DOMTokenList
  stringifier, add/removeEventListener).
- **isTrusted** is an own, non-configurable accessor of every event with
  one shared getter, as in jsdom (Object.keys(event) is ['isTrusted']).
- **Globals**: the Vitest/Jest global's addEventListener,
  removeEventListener and dispatchEvent act on the window, or on another
  this (window.addEventListener.call(el, ...)).
- **Events**: listeners on targets whose window is a removed iframe's do
  not run (DOM inner invoke; checked only once an iframe has been removed
  in the process); TransitionEvent for the jsdom 27+ profiles (jsdom has
  it from 27.0.0; React then listens for transitionend, not
  webkitTransitionEnd); UIEventInit view rejects primitives;
  javascript: URLs of followed links run as scripts in a later task (as
  jsdom with runScripts 'dangerously'; main printed "Not implemented:
  navigation to another Document" for href="javascript:void(0)").
- **Ranges**: live ranges move with an adopted subtree;
  compareBoundaryPoints converts how as unsigned short; StaticRange
  requires both offsets.
- **Selectors**: *|type, |type, ns| invalid; forgiving :is()/:where();
  CSS input preprocessing (CR LF, NUL); :host / :host(...) from a shadow
  root's top-level elements.
- **Nodes**: createElement('f:oo') keeps the colon name as local name
  (also clones and the HTML parser's <x:y>); tagName uppercases ASCII
  only; createElementNS(HTML, 'SPAN') is HTMLUnknownElement; <frame>
  gets a nested window like <iframe>; live NodeList/HTMLCollection
  iterators; DocumentFragment.getElementById(''), quirks-mode
  getElementsByClassName, insertAdjacentElement type check.

Performance (5 alternating runs against main 1258109, medians; Node
22.23.3):

| | main | branch | |
| --- | --- | --- | --- |
| new Event | 42 ns | 96 ns | +54 ns: the isTrusted own accessor (defineProperty, ~55 ns, no cheaper way found) |
| new CustomEvent | 55 ns | 122 ns | same |
| new MouseEvent | 308 ns | 225 ns | -27%: event state from a per-interface template |
| new KeyboardEvent | 273 ns | 205 ns | -25% |
| dispatchEvent (hot, MouseEvent per call) | 1,538 ns | 1,487 ns | -3% |
| dispatch-bench (new Event per call) | 1,407 ns | 1,470 ns | +4.5% (event creation) |
| create-bench (includes new Event per node) | 184 ns | 237 ns | +29% (event creation) |
| insert-bench | 60.1 | 59.5 | level |
| appendChild / insertBefore / removeChild | 86.5 / 122.3 / 169.6 | 86.4 / 118.7 / 164.2 | level or faster |
| setAttribute (bench:hot) | 47.3 | 49.1 | +3.8%; focused bench level (26.6 vs 26.3 ns) |
| matches / closest (bench:hot) | 23.6 / 153.6 | 20.8 / 113.3 | one-compound selectors match directly |
| cold load | 16.3 ms | 16.6 ms | +0.3 ms (more code) |
| first window (25 fresh processes) | 1.59 ms | 1.63 ms | |

Tried and dropped: renaming helper-built accessors to "get x" when
interfaces are built (+0.3 ms first window) and naming handler accessors
with computed keys (+0.2 ms first window); timestamps coarsened to 5 us
(passes Event-timestamp-safe-resolution but breaks the high-resolution
test, since performance.now() is the host's); Array.prototype.values as
NodeList's iterator (every item would go through the list proxy).

Decision for Sonu: isTrusted as an own accessor costs about 55 ns per
event (plain Event 42 -> 96 ns); UIEvent subclasses are still faster than
main because of the template. Revert 428744b (pre-consolidation hash; see [COMMIT-MAP.md](docs/research/data/COMMIT-MAP.md)) if that is not worth jsdom's
shape (WPT: dom/events then 78.6% vs 79.8%).

Left, and why:
- dom/events (0.03 points behind): XMLHttpRequest as an event target
  (relatedTarget, event-global; jsdom has XHR, warpdom does not: adding it
  changes which adapter axios and similar libraries pick, a product
  decision); window.performance is Node's in the Vitest/Jest globals, so
  dispatching warpdom events on it fails (as in Vitest's jsdom
  environment; the runner runs jsdom as a plain window); event timeStamp
  per frame time origin plus `eval` in frames (cross-realm getter); 5 us
  resolution (see above); passive-by-default names its subtests after
  window.constructor.name, which is Object for a Vitest-style global, so
  20 subtests count as missing for each engine.
- dom/: window.addEventListener === EventTarget.prototype.addEventListener
  (the global has bound functions, like Vitest's jsdom environment);
  NodeList entries/keys/values/forEach being Array.prototype's (cost).
- Iframe-based range tests (Range-cloneContents, -deleteContents,
  -extractContents, -insertNode, -surroundContents: ~4,200 subtests) fail
  in both engines: frames load no documents and run no scripts.
- Nested forms (Event-dispatch-single-activation-behavior, 8 subtests):
  the outer form's onsubmit sees the bubbling submit event; unclear how
  browsers avoid that.
- Observed, not changed: jsdom matches `*|H` against a no-namespace `h`
  element; jsdom accepts an unclosed `:is(b`.

- **2026-10-12: Merging feat/wpt-dom.** Kept everything except the own
  `isTrusted` accessor (moved to Event.prototype, see deviations). One-field
  event interfaces (CustomEvent) use the state literal plus one property
  instead of the template copy. Main vs merged branch (medians): new Event
  41.4 -> 41.2 ns, CustomEvent 40.3 -> 45.5 ns (+5 ns, not found),
  MouseEvent 312 -> 173 ns, KeyboardEvent 278 -> 156 ns; bench:hot
  dispatchEvent -8.5%, closest -26%, matches -12%, appendChild/insertBefore/
  removeChild -3% to -5%; setAttribute level in the focused benchmark
  (27.1 vs 27.7 ns; bench:hot shows +6% as for dom-gaps, noise between
  builds); create-bench and insert-bench level; dispatch-bench +2%.

- **2026-10-12: XMLHttpRequest stays out, for now (decided by Sonu, on the
  recommendation below).** The WPT work found that jsdom's
  `XMLHttpRequest` passes some dom/events subtests warpdom cannot. Data:
  the tracer recorded no XMLHttpRequest member use (open, send, ...) in
  4,151 test files of 20 projects (dom-api-tracer .corpus/report/usage.json),
  and none of the held-out set's 58 differences involves it. Without it,
  HTTP libraries that feature-detect it (axios) use Node's HTTP client,
  which request mocking (nock, msw's Node interceptors) intercepts too, so
  requests in tests still work; only tests of XHR itself would differ.
  A faithful implementation (jsdom's does real requests through Node) is
  large. Revisit when a real suite needs it (compare or a user report).
  Listed in the README's "Not implemented, unlike jsdom". Reversed
  2026-10-19 (Decisions): XHR comes on by default.

- **2026-10-12: Release prep.** (1) CI: `.github/workflows/ci.yml` runs
  `npm test` on every push to main and every pull request, on Node 22.12
  (the minimum) and 24. (2) `npm pack --dry-run`: 73 files, 281 kB packed,
  1.0 MB unpacked: src/, bin/warpdom.js, README, LICENSE, package.json; no
  tests, fixtures, docs or research data. Runtime imports are Node built-ins,
  the dependencies (parse5, @rgrove/parse-xml) and `vitest` (now an
  optional peer dependency). package.json has repository, homepage, bugs
  and keywords; `"private": true` stays until the release. (3)
  `packages/vitest-environment-warpdom`: re-exports `warpdom/vitest` so
  `environment: 'warpdom'` works (checked with Vitest 5 in a project with
  both installed). To publish both at release: npm names `warpdom` and
  `vitest-environment-warpdom` were free on 2026-10-12.

- **2026-10-12: Candidate: cheaper query cache hits and NodeList access**
  (from the three-DOM benchmark, docs/research/README.md 3.5). happy-dom
  beats warpdom on two hot operations: repeated `querySelectorAll` on an
  unchanged tree (56-61 ns vs 107-108 ns) and `childNodes[i]` loops (79
  vs 108 ns). warpdom already caches query results per root and selector
  until the tree or an attribute changes (selectors.js `querySelectorAll`,
  `treeRev`); the gap is the cost of a hit. Likely parts (to profile
  first):
  - `compile(text)` (a Map lookup) runs before the result cache is
    checked;
  - the cache validity checks;
  - creating the static NodeList, a Proxy for indexed access, on every
    call (the same Proxy cost would explain `childNodes[i]`).

  Constraints:
  - each call returns a new NodeList, as in jsdom (identity is
    observable);
  - invalidation must stay free for insertion and attribute writes
    (lesson: a field on every node cost insertion 8-12%);
  - no change in results.

  Testing Library queries the same tree constantly, so this is the most
  common pattern in component tests. Measure with bench/hot.js against
  happy-dom and on MUI or Radix with fast mode.


- **2026-10-12: Cheaper query cache hits and NodeList access (branch
  perf/query-hits).** Profiled first (focused micro-benchmarks with an
  inner loop, so the timer is out of the numbers; Node 22.23.3, laptop).
  What a `root.querySelectorAll('*').length` cache hit cost on main, ~85
  ns in parts:
  - method wrapper (`state`, argument check, window protos): ~14 ns;
  - `selectors.querySelectorAll` hit: 12 ns (`String()` 4, `compile` Map
    lookup ~3, cache checks and the result Map lookup ~5);
  - the NodeList: 15.6 ns (target, closure, state, symbol property, Proxy);
  - `.length`: 44 ns, two Proxy traps (`length`, then `list[S]` inside the
    getter) plus `Reflect.get` to the getter.

  `childNodes[i]` loop, 108 ns per step: `length` (as above) plus an
  indexed read, 62 ns. A V8 floor: any integer-keyed read of a Proxy goes
  to the runtime, 56 ns with a trap that returns a constant and 59 ns with
  no get trap at all, against 10 ns for a named key (`p.foo`); the CPU
  profile puts 70% of the loop in that machinery, 17% in our trap.

  Changes (src/collections.js, src/selectors.js, the querySelectorAll
  caller):
  - a list's state is its Proxy handler (a class with the traps on its
    prototype): no state read from the target in any trap, no symbol
    property on the target; static NodeLists keep their array
    (`staticList`), no closure;
  - list members (`length`, `item`, `forEach`, iterators) take the state of
    the list whose get trap ran last when it is the same list (identity
    check, so a stale value is harmless; it keeps one list reachable)
    instead of a second trap for `list[S]`;
  - `querySelectorAll` looks the result cache up before compiling the
    selector (only non-dynamic selectors are cached, so a hit needs no
    compile);
  - `querySelector`'s first-match results are keyed by the compiled entry
    instead of `\0` + selector: no string built per call, and fixes a
    collision (`querySelectorAll('\0div')` after `querySelector('div')`
    returned the cached first `div`; parity test added).
  No change on mutation paths, no new node fields; each call still
  returns a new NodeList.

  After: hit parts 13 / 6 / 13.5 / 27 ns; indexed read unchanged (the
  floor). bench/hot.js, ns per op, median of 5 alternating runs:

  | | main | branch | happy-dom | jsdom |
  |---|---:|---:|---:|---:|
  | querySelectorAll `[data-index="999"]` | 108.0 | 80.9 | 62.5 | 365,261 |
  | querySelectorAll `*` | 109.0 | 81.8 | 57.2 | 41,188 |
  | childNodes[i] loop | 107.4 | 97.9 | 80.1 | 204.8 |
  | querySelector `#id` | 51.5 | 33.4 | 52.0 | 1,183 |

  Other hot members level (8 extra alternating runs for the ones that
  looked off in the first 5: appendChild 91.2 / 90.7, setAttribute 53.0 /
  53.4, matches 21.6 / 22.1, dispatchEvent 1506 / 1479); create, insert
  and dispatch benches and load (18 ms, window 0.2 ms) level.
  npm test green on 22.23.3 and 22.12; WPT dom/collections and dom/nodes
  identical subtest by subtest; Radix 976/982 on warpdom and jsdom.

  Why happy-dom is still ahead (black-box observation): its
  querySelectorAll returns the same object for the same query (`a === b`),
  and its lists have ordinary own index properties (`delete list[0]`
  succeeds); jsdom returns a new list, and `delete` fails, as in warpdom.
  Closing the rest of the gap needs a non-Proxy NodeList, which changes
  observable behavior (delete, defineProperty, preventExtensions and
  out-of-range index writes on lists) and was not done; Sonu to decide.

## 2026-10-12: Held-out fixes (branch fix/held-out)

The causes of the held-out set's 58 differences (docs/research/README.md
3.7), fixed against jsdom as a black box (jsdom 20.0.3, 22.1.0, 23.2.0,
24.1.3, 25.0.1, 26.1, 27.4 from naive-ui's install, 30.1.2; Vitest and Jest
probes through the held-out projects' own installs). New reference
aliases: jsdom20 and jsdom22 (devDependencies; parity() takes 20 and 22,
loaded lazily: their URL parser makes Node 22.12 print a punycode
deprecation); jsdom23 and jsdom24 were installed with --no-save only for
the research.

- **Internal state invisible to deep equality.** Every non-node object
  (events, FormData, AbortSignal, style declarations, ranges, history,
  DOMRect, ...) kept its state in an own enumerable symbol property, which
  Jest's and Vitest's toEqual and pretty-format walk (react-router: loader
  arguments holding an AbortSignal with listeners; FormData snapshots).
  Now a private field stamped onto the object (internal.js hiddenSlot;
  Object.defineProperty with enumerable: false cost 65 ns per object, more
  than a whole new Event), with an accessor for S on the interface's
  prototype so `obj[S]` keeps working; events and style declarations read
  the field directly (an accessor read cost 2-4 ns, and `state()`'s
  megamorphic load is slower than the private field's: event getters
  15.5 -> 4.7 ns for three reads). Not on nodes (the plain property is the
  fastest for the hottest objects; test frameworks compare and print nodes
  as DOM nodes; clones already hide it) and not on proxied lists, storage
  and dataset (their traps hide it).
- **History traversal.** back()/forward()/go() were no-ops. Black box, jsdom
  20 to 30: the target is index + delta when called, out of range nothing,
  the move in a task on the global's timers (Vitest and Jest fake timers
  hold it back; it fires on advancing 1 ms, not 0), skipped if the target
  is current by then or a pushState/fragment navigation/location.replace
  came in between (replaceState keeps it); sets URL and history.state (the
  same object), fires popstate, then hashchange when the fragment differs.
  go(0) reports a reload as not implemented. pushState/replaceState keep
  the state object as given (jsdom: `history.state === obj`, no
  DataCloneError for functions or nodes; warpdom cloned). Fragment
  navigations and followed links now also use the global's timers, as
  jsdom's do under fake timers.
- **Assigning document.** In jest-environment-jsdom (jsdom 20 and 26) the
  global is the window: document, window and top are getters without
  setters (assignment ignored, also in strict code), location navigates.
  The Jest environment and Vitest's VM pools now do the same; Vitest's
  other pools keep setters, as its jsdom environment has them (assignment
  replaces the global's value there, for jsdom too). window.location = url
  navigates ([PutForwards=href]).
- **jsdom 20 to 23 profiles.** CSS modes 'jsdom20' (cssstyle 2) and
  'jsdom22' (cssstyle 3; jsdom 21 assumed), defaults by version when no
  cssstyle is given; 'jsdom27' for 27 to 29 (30's validation, 26's border
  and clip). Found on the way, for all profiles: border and its sides
  (order, 0 as 0px, none dropped by 20 to 27 and `medium` in 30, sides
  cleared by none), clip (rect with spaces dropped before 30, rect(0px)
  in 30), outline as written in 30, aspect-ratio 1 as 1 / 1 in 30; per
  version the properties cssstyle does not know (217 to 369 of warpdom's)
  and the CSS-wide keywords, auto and var() old cssstyle drops. On 420
  common component-library declarations warpdom now differs from jsdom
  20/22/25/26/30 in 1/1/1/2/2 (calc() folding in 26+, flex: 1 as written
  before 26; were 41/30/28/18/14). jsdom 20 also: no SubmitEvent (submit
  is an Event), image buttons do not submit, FormData ignores the
  submitter, MouseEvent without pageX/x/offsetX; style sheets of 20 to 26
  have no ownerNode, href, title or type.
- **"Not implemented" reports.** getComputedStyle with a pseudo-element is
  reported (20 to 23 "window.computedStyle(elt, pseudoElt)", 24 to 26
  "window.getComputedStyle(...)", 27+ "Window's getComputedStyle() method:
  with pseudo-elements"); all reports use jsdom 20 to 26's words
  (window.alert, HTMLFormElement.prototype.submit) in those profiles, and
  go where each environment sends them: Jest, the test's console as Error
  objects (dom-testing-library spies on console.error); Vitest, the console
  of the environment's setup, which a test's spy does not see.
- **CloseEvent** (wasClean, code as unsigned short, reason as USVString).
- **Event.timeStamp** is Date.now() at creation (jsdom 20 to 30), Date
  looked up in warpdom's realm: Vitest's default pools follow fake timers'
  Date, Jest and VM pools stay real, as jsdom. new Event 41 -> 37 ns
  (Date.now is cheaper than performance.now).
- **Image buttons**: the activating click's clientX/clientY become the
  selected coordinate (name.x/name.y), as jsdom 22 to 30; MouseEvent
  offsetX/offsetY are clientX/clientY (warpdom had 0).
- **CSSStyleSheet.ownerNode**: see "Deliberate deviations" (jsdom 27.0 has
  none, 27.1-27.2 null, 27.3-28.1 an internal object; 29 and later the
  element, as warpdom).
- **Unexplained ones, found:** (1) solid-primitives: animation frames ran on
  Node's setTimeout captured at window creation; jsdom's run on the global's
  timers, so Vitest 2's fake timers (which leave requestAnimationFrame
  alone) still run them. (2) tanstack-query lit-query: event paths ignored
  slots (a slottable's parent in the path is its assigned slot; composedPath
  lacked slot and shadow root), and jsdom 20 to 30 keep a node's last
  assigned slot after it leaves the host (its events still go through the
  old slot and host, not its new parents); the test that moves a context
  consumer to another provider relies on the stale path. Both done (the
  stale slot is recorded when a slottable is assigned). (3) vueuse
  useCssVar: jsdom 22 to 30 compute a disconnected element's style once
  and keep it until the document's connected tree or style sheets change
  (Vue Test Utils mounts detached); warpdom keeps the element's cascade
  cache, with its style attribute's declarations, until then.
- **compare**: node flags from the package.json test script into
  NODE_OPTIONS (and a hint when a run does not start); paths in messages
  relative only inside cwd; Vitest browser-mode projects left out of both
  runs and reported as not run.

Held-out set after the fixes (dom-api-tracer survey-warpdom.sh with the
original jsdom baselines, 2 workers, one run each; differing tests
before -> after): dom-testing-library 1 -> 0, tanstack-query 2 -> 1,
react-router 17 -> 0, naive-ui 0 -> 0, taiga-ui 0 -> 0, melt-ui 0 -> 0
(one run showed a ContextMenu test failing once; it passed in 3 direct
runs and the survey re-run), solid-primitives 4 -> 0, vueuse 10 -> 0,
downshift 24 -> 0: 58 -> 1 of about 13,500. Kept: tanstack-query
query-devtools PiPContext "#_goober" test (the ownerNode deviation).

Performance (Node 22.23.3, 5 alternating rounds against main 441fda1,
medians; ev = a focused events benchmark): new Event 41.4 -> 36.9 ns,
MouseEvent 200 -> 179, dispatch + one listener 326 -> 314, three event
getter reads 15.5 -> 4.7; style writes 95.5 -> 89.9; create-bench 180 ->
172; insert-bench, dispatch-bench, cold load (17.5 ms), next windows
level; bench:hot within +-3% (setAttribute -5%). cascade-bench read pass
0.53 -> 0.55 ms (+3-4%, from getComputedStyle stamping the private field
on each declaration it creates; mutate+read level). Tried and dropped: a
connectivity check on every computed read (+10%), checking slots at
every step of an event path (dispatchEvent depth 20 +6.6%), a document
field read on every tree change (removeChild +3.9%).

Left: calc() folding (jsdom 26+ give calc(3px) for calc(1px + 2px)) and
flex: 1 as written before 26; other internal tasks still on Node's
timers (postMessage, FileReader, details toggle, iframe load,
selectionchange; jsdom's may follow fake timers, unchecked); Jest and VM
globals' navigator, history, localStorage still have setters (jsdom's
ignore assignment); jsdom 21 assumed like 22 where unmeasured.

- **2026-10-12: Merging fix/held-out: the cost of hidden state, accepted
  (Sonu's decision).** State in private fields (instead of an own
  enumerable symbol property) makes `getComputedStyle` slower while code is
  cold. bench/cascade-bench.mjs read pass (20 passes, mostly unoptimized
  code): main 0.51 ms, branch 0.55 ms (+8%); with 200 passes (warm) 0.32 vs
  0.33 ms, level. A warm microbenchmark of create and read is level (create
  even faster). That is about 80 ns per call while cold: for handsontable
  (about 940 calls per test file) about 75 us per file, about 40 ms on a 90 s
  suite (0.04%). Tried and dropped: creating style declarations with the
  field from the start (Reflect.construct with a per-prototype new.target):
  slower, 0.61 ms. Benefit: Jest/Vitest deep equality and snapshots no longer
  see warpdom's internals on events, FormData, AbortSignal and others, and
  event getters are about 3x faster.

- **2026-10-12: compare switches Jest files pinned to jsdom.** Same
  mechanism as the corpus harness (dom-api-tracer ec4545f): a temporary
  `jest-environment-jest-environment-jsdom` package, the first name Jest's
  resolveTestEnvironment tries for `@jest-environment jsdom`, present only
  during warpdom runs (on a jsdom baseline). The Jest end-to-end test checks
  that the pinned fixture file is switched and compared and the package is
  removed.


- **2026-10-12: Corpus timing moves here, on `compare()` (branch
  feat/corpus-timing; milestone 6 of docs/compare.md).** `bench/corpus/`:
  the corpus files and pins (copied from dom-api-tracer d790997, same
  format), `checkout.mjs` (clone at the pin, install, build), `time.mjs`
  (per package `compare()` with the corpus's config, args and env; jsdom,
  warpdom and happy-dom rotating in every round, 2 workers; the same CSV
  columns as before, compare's full results and an environment record),
  `report.mjs` (a port of timing-report.cjs: identical output on all 18
  CSVs in docs/research/data/timing), `write-pins.mjs`, README with the
  commands per published table; `.github/workflows/corpus-timing.yml`.
  `compare()` gained API-only options: `env`, `alsoEnvironments`
  (happy-dom as a third DOM, results in `result.also`), `domPackages`
  (DOM packages a project lacks, linked for the run), `warmup`,
  `requireDom: false`; the CLI is unchanged. `@happy-dom/jest-environment`
  is a new devDependency (happy-dom column of Jest projects).
  - Local check against dom-api-tracer's harness (1 round, three DOMs):
    react-hook-form 1,515 tests, floating-ui 340 in 4 packages, the same
    in both; differences warpdom 0/0 in both, happy-dom the same tests
    (react-hook-form 7 vs 8 from one flaky happy-dom test, floating-ui
    14/14); times within 0.4 s (react-hook-form 6.0/5.1/8.5 s vs
    6.1/5.1/8.5 s; floating-ui 9.8/6.5/8.2 vs 9.7/6.5/7.6).
  - Differences by design (bench/corpus/README.md): the jsdom side keeps
    the project's own environment (react-hook-form's jest-fixed-jsdom;
    the old harness used plain jsdom), configurations rotate, a warm-up
    group with 2+ rounds, compare's coverage-off and node-flag handling,
    a failed run ends that package's comparison.
  - One GitHub run (react-hook-form, 1 round, run 38287056740, through a
    temporary push trigger, since workflow_dispatch needs the workflow on
    the default branch): jsdom 23.1 s, warpdom 16.8 s, happy-dom 20.7 s;
    1.38x / 1.12x / 1.23x; differ 0 / 8 (3.6 had 1.32x / 1.04x, 0 / 7).
  - Next: merge, then run the full corpus once from here and compare with
    3.6 (about 9 runner-hours; warpdom's Actions minutes are limited while
    private, so plan it); port fast mode, the vm pool, per-file timings and
    profiles; then switch dom-api-tracer back to tracing only.

## 2026-10-12: Style surface per jsdom profile (branch fix/legacy-style-accessors)

A GitHub run of react-spectrum (jsdom 26.1.0, cssstyle 4.6.0, Jest) had 4
tests passing on jsdom and failing on warpdom (usePress/useMove "user-select:
none"): they set `document.documentElement.style.webkitUserSelect =
'contain'` and read it back. jsdom 26 with cssstyle 4.6 has no such accessor
(`'webkitUserSelect' in style` is false, the write makes an own data
property); warpdom had jsdom 30's accessor, and since af612a2 (pre-consolidation hash; see [COMMIT-MAP.md](docs/research/data/COMMIT-MAP.md)) ("jsdom 20 to
23 profiles", UNKNOWN_TO) the jsdom26 profile's setProperty dropped
-webkit-user-select, so the read gave ''. UNKNOWN_TO's premise (each older
cssstyle knows a subset of the next one) was wrong: cssstyle 2 to 4.3 have
webkitUserSelect and write it as `webkit-user-select` (no leading dash),
only 4.4 to 4.6 lack it, and jsdom 27 to 30.0 also lack properties.

- **Measured, black box** (scripts/gen-style-surface.mjs, not run at
  runtime: installs each jsdom/cssstyle combination with npm and runs it):
  the accessor names on the style prototype chain, which CSS names in
  warpdom's data setProperty keeps, and the name each accessor writes.
  40 combinations, grouped into 12 profile keys whose combinations measure
  identically (the script fails otherwise): cssstyle2 (jsdom 20), cssstyle3
  (3.0.0 with jsdom 21 to 23, and 4.0.1 with 24), cssstyle4.1 (4.1 to
  4.3.1), cssstyle4.4 (4.4 to 4.6), cssstyle5.0 (5.0 to 5.2.1, e.g.
  naive-ui's pnpm install of jsdom 27.4), cssstyle5 (5.3.x: jsdom 27 to
  28.0), cssstyle6.0, cssstyle6.1 (6.1+, jsdom 28.1), jsdom29.0,
  jsdom29.1, jsdom30.0.0, jsdom30.0.1; jsdom 30.1.x is STYLE_ACCESSORS.
  Next to jsdom 30.1 (accessors missing / CSS names dropped / accessors
  writing another name): cssstyle2 734/369/113, cssstyle3 615/307/113,
  cssstyle4.1 573/286/113, cssstyle4.4 479/217/0, cssstyle5.0 479/217/0,
  cssstyle5 412/183/0, cssstyle6.0 and 6.1 63/32/0, jsdom29.0 49/25/0,
  jsdom29.1 47/24/0, jsdom30.0.0 11/6/0, jsdom30.0.1 7/4/0. A profile lacks
  exactly the accessors of the names it drops, except those that write
  another name (cssstyle 2 to 4.3: webkitX and webkit-x write webkit-x,
  css-float writes float, webkitTextFillColor keeps a value although
  setProperty('-webkit-text-fill-color') drops it). No profile keeps a
  name jsdom 30 drops. Checked against the local installs of downshift,
  hono, carton-case-management, react-spectrum, vuetify, naive-ui and
  radix-primitives (`--check`): all the same.
- **Data**: src/style-surface.js (13.5 KB, replaces UNKNOWN_TO), each
  profile as differences from the next newer one. The key comes from
  setupWindow (styleSurfaceKey: the cssstyle version before jsdom 29, given
  or the one jsdom's version installs, else jsdom's version); compat keeps
  the cssstyle option for jsdom 27 and 28 now. CSSStyleProperties'
  descriptors are built per surface (descriptorsOf takes a variant, cached
  per key), so a legacy window does no per-window deletes; setProperty and
  parsing drop the profile's unknown names (also jsdom 27 to 30.0, which
  dropped none before); names written only by legacy accessors (webkit-x)
  are kept as written.
- **Grammar** (generate-css-data.mjs): -webkit-user-select without
  `contain`, -webkit-box-align/-orient/-pack with their keywords, as jsdom
  28.1 to 30 (27 and 28.0 do not know them).
- **Tests**: css-profiles.test.js checks 44 accessor writes (in, typeof,
  read-back, cssText, own property) and 19 names through setProperty and
  cssText on every profile of test/parity.js (20, 22, 25, 26, 30), and the
  accessors of 10 names for jsdom 27 to 30.0. The same sample also matched
  jsdom on all 40 measured combinations except the known differences below.
- **react-spectrum** (local, Jest 30, jsdom 26.1.0 + cssstyle 4.6.0,
  usePress and useMove, plain and STRICT_MODE=1 VIRT_ON=1): jsdom 102 pass /
  11 fail (local failures, the same tests in every run), main 98/15 (the 4
  user-select tests), branch 102/11 with the same result per test as jsdom.

Known differences (not reproduced):
- Accessors for properties warpdom's CSS data does not have: 30 to 385 per
  profile (azimuth, speech properties, text-line-through-*, -webkit-marquee,
  -webkit-border-after-color, column-rule-edge-inset, ...). They stay
  undefined; an assignment makes an expando.
- cssstyle 2 to 4.3: parsing `css-float: none` (cssText, style attribute)
  writes float; values of the webkit-x names are kept as written (checked on
  the test sample only).
- cssstyle 5.0 to 5.1: cssText and style attribute parsing keep, unvalidated,
  names setProperty drops (aspect-ratio, container-type,
  animation-composition, transition-behavior, size; seen with `none`).
  cssstyle 5.2.0 does not load at all (a module path with a backslash).
- cssstyle 5.3.4 drops user-select: contain (5.3.0 to 5.3.3 and 5.3.5 to
  5.3.7 keep it).
- jsdom 28.1 to 30: -webkit-box-flex and -webkit-box-ordinal-group take no
  plain number (only calc()).
- jsdom 30 (and 28.1+): setProperty('-webkit-background-clip' / -origin /
  -size) writes the unprefixed name; warpdom keeps the prefixed one.

## 2026-10-12: Web application suites (branch fix/app-gaps)

Two applications (dom-api-tracer corpus/apps.json, pinned in
corpus/apps-pins.json) differed from jsdom locally: Excalidraw (Vitest
3.0.6, jsdom 22.1) 1 test, wire-webapp (Jest 30, jsdom 26.1.0 with
cssstyle 4.6.0 through jest-environment-jsdom) 2 tests and 2 test files
that did not run (139 tests). All three causes measured black box; both
apps now give every test jsdom's status (Excalidraw 2508/2556, wire-webapp
4926/4945, 0 tests and 0 files differ).

- **Jest teardown** (wire-webapp's conversations.test.tsx and
  ConversationRepository.test.ts): warpdom/jest's teardown deleted every
  window member from the test's global, so Dexie's promise chain, still
  running after the file, hit `queueMicrotask is not defined` outside any
  test and the Jest worker crashed (4 times, then both files failed).
  jest-environment-jsdom closes the window instead: the global keeps its
  members (interfaces, queueMicrotask, which still runs), timers return 0
  and do nothing, document, location, history, localStorage and
  sessionStorage read undefined, the window's listeners are gone. The
  teardown now does that. Not modeled: animation frames still run after
  jsdom's close (warpdom's frame waits for a timer, which no longer runs).
- **var() in computed styles** (wire-webapp's meetingNotificationCard,
  `toHaveStyle({ color: 'var(--accent-color)' })` on an Emotion class):
  warpdom substituted var() in getComputedStyle; jsdom 20 to 30 never
  does: a value with var() computes to itself and inherits so. Also from
  the same measurement: custom properties are inherited from jsdom 29 on
  only (before, '' unless declared on the element), and from jsdom 29 on
  currentcolor is transparent when the color is a var() value.
- **cssstyle's font shorthand before 4.4** (Excalidraw's text editor
  snapshot, jsdom 22): style.font = '20px Excalifont, Xiaolai, sans-serif,
  Segoe UI Emoji' reads "Emoji 20px 20px". cssstyle 2.3 to 4.3.1 give each
  word to every font longhand that accepts it alone and write font as those
  longhands (family, size, style, variant, weight, line-height); setting
  font removes the longhands set before and moves font to the end; inherit
  removes them all (shorthands.js legacyFont, compat.legacyFont).
  Measured on cssstyle 2.3.0, 3.0.0, 4.1.0, 4.2.0, 4.2.1, 4.3.0, 4.3.1 with
  ~200 words and sequences: 4.2.0 to 4.3.1 differ from earlier ones in
  numbers (exponents), length units and var(). Not modeled: unbalanced
  quotes; removing font or a longhand it set (cssstyle keeps implicit
  longhands readable); getComputedStyle re-parses the serialized font in
  jsdom 22 and 25 (family "bold" from "Arial 12px bold 12px").

Found while measuring, not fixed (none seen in a suite yet):
- A shorthand with var() (margin, padding, background, flex, font,
  border): jsdom 26 and later drop the longhands declared before it from
  the declaration block, and the longhands compute to their initial
  values; warpdom keeps the earlier longhands. jsdom 22 and 25 drop the
  shorthand; warpdom then composes margin from empty longhands ('5px  ').
- cssstyle 4.4 to 4.6 (jsdom 26): setting font writes its longhands into
  cssText too ("font-style: normal; ... font: 20px Arial"); warpdom writes
  font alone.
- Computed values: jsdom 20 to 28 keep font-weight: bold as bold (warpdom
  700); jsdom 20 to 25 keep a declared currentcolor as written; jsdom 29
  and 30 give outline-color rgba(0, 0, 0, 0) (warpdom auto), font-family
  "depends on user agent" and gap '' when undeclared; jsdom 29 gives
  medium for undeclared font-size and border widths and normal for
  font-weight; jsdom 27 and 28 give inline for an undeclared display
  where warpdom gives ''.
- `VAR(--a)` (upper case) is not var() for cssstyle: the declaration is
  dropped; warpdom keeps it.
- In the Jest environment `String(window)` is "[object Object]" (jsdom:
  "[object Window]").

## Release v0.1.0: public repository, Zenodo DOIs, npm (branch release/v0.1.0)

Prepared on release/v0.1.0 (nothing published; it merges
docs/readme-numbers, release/prep and the research data): `CITATION.cff` and
`.zenodo.json` here and in dom-api-tracer (its own release/v0.1.0 branch),
version 0.1.0 in package.json, package-lock.json and
packages/vitest-environment-warpdom, `files: ["src", "bin"]`, a Citing
section and third-party data notes in the README, and the research record
pointing at the public dom-api-tracer repository. `npm pack --dry-run`:
77 files, 318.5 kB packed, 1.2 MB unpacked (src/, bin/warpdom.js, README,
LICENSE, package.json). Audit before the flip: no credentials in any
commit of either repository; local paths `/Users/sonukapoor/...` appear in
research data (acceptable); no copied third-party code. Size: with
docs/research/data (1,742 files, 64 MB, the largest a 4.1 MB
`pertest.tar.xz`) the tree is about 66 MB and the history packs to about
48 MB, so docs/research/data stays in the repository and is archived with
each Zenodo software release;
a separate Zenodo dataset deposit only for raw data too large for git
(e.g. dom-api-tracer's per-file traces, if they are published).

Steps for the author, in this order:

1. **Merge** release/v0.1.0 into main in both repositories (`npm test`
   green) and push. Affiliation (Independent Researcher) and ORCID are
   filled in `CITATION.cff` and `.zenodo.json` in both.
2. **Flip visibility** of sonukapoor/warpdom to public (Settings, General,
   Danger Zone). Before: `git status --ignored` shows the local-only notes
   untracked (they are excluded in .git/info/exclude, never committed). Only branches that are pushed
   become public; the research data are on main, and the paper's drafts
   stay private until submission.
3. **Enable the Zenodo GitHub integration**: sign in to zenodo.org with
   GitHub, Account, GitHub, Sync now, and switch on both
   sonukapoor/dom-api-tracer and sonukapoor/warpdom. This must happen
   before step 4: Zenodo archives only releases created after it is
   switched on (a release made before needs to be deleted and re-created).
4. **Create the GitHub release v0.1.0 of dom-api-tracer first** (tag
   `v0.1.0` on main, title `v0.1.0`). Zenodo archives it within minutes and
   reads `.zenodo.json`.
5. **Get its DOIs** from the Zenodo record: the version DOI (this exact
   release) and the concept DOI (all versions, resolves to the latest).
   Put the dom-api-tracer DOI into warpdom's `.zenodo.json`
   (`related_identifiers`: identifier `10.5281/zenodo.N`, scheme `doi`,
   relation `isSupplementedBy`) and `CITATION.cff` (`references`, `doi`);
   commit and push to warpdom main.
6. **Create the GitHub release v0.1.0 of warpdom** (tag `v0.1.0`) and get
   its version and concept DOIs from Zenodo in the same way.
7. **Record the DOIs**: `doi` and `date-released` in both `CITATION.cff`
   files, and a DOI badge in both READMEs (concept DOI); commit to main
   (no new release needed; the next release picks them up). Optionally add
   the warpdom DOI to dom-api-tracer's `.zenodo.json` as `isSupplementTo`
   for its next release.
8. **Paste the DOIs into the accompanying paper** (kept private until
   submission): the version DOIs, so readers get the exact code and data
   the paper measured. When the article is published, add
   `preferred-citation` to `CITATION.cff` (title, journal, volume, issue,
   pages, DOI).
9. **Retire the deploy key**: with warpdom public, dom-api-tracer's
   `timing.yml` can check warpdom out without `ssh-key`; remove that line,
   delete the `WARPDOM_DEPLOY_KEY` secret in dom-api-tracer and the deploy
   key in warpdom's settings.
10. **npm publish when ready** (independent of the DOIs; can be later):
    remove `"private": true` from package.json and from
    packages/vitest-environment-warpdom/package.json, check the names are
    still free (`npm view warpdom`, `npm view vitest-environment-warpdom`
    should 404), `npm pack --dry-run`, then `npm publish` in the root and
    `npm publish` in packages/vitest-environment-warpdom (warpdom first: the
    second has it as a peer dependency). Use 2FA; optionally publish from
    GitHub Actions with `--provenance`. dom-api-tracer: `npm publish` from
    its root if it should be on npm too.

## 2026-10-17: `warpdom migrate` (branch feat/migrate)

`npx warpdom migrate` automates the six hand-made adoption branches
(docs/migrate.md, `src/migrate/`, exported as `warpdom/migrate`): dry run
by default (plan printed and written to `.warpdom-migrate/plan.md`),
`--apply`, `--json`, `--offline`, `--keep-jsdom-version`. It reads
configs as text with a small scanner (`src/migrate/js.js`: tokens, object
properties with key paths, where each string literal sits), edits exactly
the literal (`'jsdom'` -> `'warpdom'`) and lists everything it cannot edit
exactly as manual. Detection reuses compare's `findConfig`,
`findVitestWorkspace`, `packageVersion`, `packageDir` and `glob`. No new
dependency. Versions come from node_modules, else the lockfile
(`src/migrate/lockfile.js`: pnpm v5-v9, npm v2/v3, yarn classic and
berry), else package.json (pnpm catalogs resolved).

`npm test` now names its files (`test/*.test.js test/parity.js`): Node's
default pattern also runs every .js under test/, which would execute the
fixture projects' configs in test/fixtures/migrate/.

Acceptance against the hand-made branches (migrate --apply at the parent
commit, lockfiles ignored; handsontable and element-plus dry run):
- radix-ui/primitives, floating-ui, material-ui: config and package.json
  changes identical; only comments the hand change reworded differ (listed
  under "To review").
- vuetify: identical except where the catalog entries go (where jsdom was,
  rather than after the testing group).
- downshift: misses the root jest.config.js, which inherits jsdom from
  kcd-scripts/jest (`Object.assign(require('kcd-scripts/jest'), ...)`);
  listed as manual, by design (it does not read other packages' code).
- handsontable: the 4 Jest configs and 4 package.json files match; the root
  keeps jsdom and global-jsdom because scripts/verify-bundles.mjs imports
  them (the hand change rewrote that script).
- element-plus (jsdom 16.4.0, no hand branch): the config and two
  `@vitest-environment happy-dom` comments switch, and jsdom 16.4.0 is pinned
  (warpdom would otherwise follow jsdom 30.1.2).


Decision (2026-10-17): migrate pins the removed jsdom version by default
whenever it gives a different profile than warpdom's default for the
runner (Vitest: below 30.1.2; Jest: other than 26), in the most local
place (`environmentOptions.warpdom.jsdom` next to the environment;
`testEnvironmentOptions.jsdom` for Jest; inside an existing options object
when there is one), with a one-line why in the plan; nothing is written
when the version matches the default. `--no-keep-jsdom-version` opts out.
Reason: every migrated project keeps exactly its current jsdom behavior,
warpdom's core promise. New pnpm catalog entries go at the end of a
`# Testing` group when there is one, else where jsdom was.

## 2026-10-17: crypto, performance, Blob/File, TextEncoder/TextDecoder (branch feat/parity-apis)

GitHub issues #1 to #4: APIs jsdom's window has and warpdom's did not.
Measured black box on jsdom 20.0.0, 20.0.3, 21.0.0, 21.1.0, 21.1.2, 22.0.0,
22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.1.0, 27.0.0, 27.0.1, 27.1.0, 27.2.0,
27.3.0, 27.4.0, 28.0.0, 28.1.0, 29.1.1, 30.0.1 and 30.1.3, and through
Vitest 5 (forks and vmThreads, jsdom 20/26/27/30) and Jest 29/30
(jest-environment-jsdom with jsdom 20.0.3 / 26.1.0):

| API | jsdom | Version boundary | warpdom |
|---|---|---|---|
| `window.crypto`, `Crypto` | getRandomValues (all), randomUUID, no `subtle` | randomUUID from 22.1.0 | own interface; bytes from the platform's `crypto.getRandomValues` |
| `window.performance`, `Performance` | now, timeOrigin, toJSON (EventTarget); no mark/measure/getEntries | none (20 to 30) | own interface; window clock (origin = window creation), animation frame times on it (as jsdom's) |
| `Blob`, `File` | size, type, slice; File name, lastModified; no stream() | text/arrayBuffer/bytes from 28.1.0 | own implementation (bytes in a Uint8Array, slices share it) |
| `TextEncoder`, `TextDecoder` | encode, encodeInto, decode (fatal, ignoreBOM, stream) | from 27.4.0 | own interfaces; UTF-8 via the platform, UTF-16 / single-byte / x-user-defined own, CJK platform |
| `URL.createObjectURL` | absent in every version | | absent (warpdom's window has no `URL`; the environments' is Node's) |

Environments (black box): in Vitest's default pools jsdom's global
`crypto`, `performance`, `TextEncoder` and `TextDecoder` are Node's and
`Crypto`, `Performance`, `Blob`, `File` jsdom's (`VITEST_NODE_KEYS`); in
the VM pools all are the window's (TextEncoder exists before 27.4 too,
Node's here). Under Jest all are the window's; TextEncoder is absent
before 27.4 (the familiar "TextEncoder is not defined"). warpdom now
matches each case; before, its Jest and VM globals had Node's crypto (with
subtle), performance (with mark) and Blob.

Decisions:
- Blob/File are warpdom's own, not node:buffer's Blob: per-window
  prototypes (`instanceof window.Blob`), version-gated members, and
  synchronous bytes for FormData, FileReader and `new Blob([blob])`, which
  the platform Blob cannot give. Cost: ~150 lines.
- Crypto, TextEncoder and UTF-8 decoding delegate to the platform's web
  standard globals (not Node built-ins; the core imports nothing from
  Node), read on first use from the global object as it was when warpdom
  loaded (`platformGlobal` in internal.js): a runner that installs the
  window on the real global (the WPT runner) must not make warpdom call
  itself, and reading Node's `performance` getter costs ~0.5 ms.
- Legacy single-byte decoding is warpdom's own, from the Encoding
  standard's indexes (`scripts/generate-encoding-data.mjs` writes them into
  src/encoding.js): Node 22.17 decodes windows-1252 0x80 to 0x9F wrongly
  (drops them), and koi8-u, windows-874 and windows-1253 follow ICU's
  tables. FileReader.readAsText uses the same decoders.
- Results are made in the window's realm (`realmOf`: the VM context's
  global under Jest and Vitest's VM pools), as jsdom 28.1+ does:
  `encode() instanceof Uint8Array`, `await blob.arrayBuffer() instanceof
  ArrayBuffer` hold in a Jest test.
- FormData makes Files in the blob's window (jsdom 30, black box); a
  platform Blob becomes the string "[object Blob]", as in jsdom; a
  filename with a non-Blob value throws.
- Assigning a window member that has only a getter through the global
  (Jest's and Vitest's fake timers assign `performance`) no longer throws
  in strict code: `installWindow`'s setter uses `Reflect.set`.
- The Vitest reset (no isolation, fast mode) clears Node's performance
  marks and measures between files.
- Module layout for load time: Blob and File live in file-reader.js (File
  API), Crypto and Performance in window-features.js, encoding data inline
  in encoding.js; as separate modules cold load was +1.2 ms.

Measured (Node 22.17.1, interleaved with main, medians): cold load 20.3 ->
20.9 ms (5 runs each of 7 processes), first window 1.70 -> 1.75 ms, next
windows 0.196 -> 0.200 ms; heap after load +0.18 MB, +1.8 KB per window
(six more lazy interfaces). bench:hot: no change beyond noise (all within
+-6%, none of the hot paths touched).

WPT (local checkout 87b5d13099, runner with jsdom 30.1.2, warpdom latest
profile):

| Directory | Subtests | warpdom passed | warpdom score | jsdom passed | jsdom score |
|---|---:|---:|---:|---:|---:|
| encoding/ (top level) | 12,040 | 11,614 | 75.0% | 7,819 | 59.6% |
| FileAPI/ (all; blob/ 74.9% vs 74.5%) | 851 | 633 | - | 574 | - |
| WebCryptoAPI getRandomValues, randomUUID, historical | 45 | 42 | 76.9% | 44 | 99.1% |
| hr-time/ | 48 | 36 | 25.4% | 32 | 24.3% |
| user-timing/ | 177 | 39 | 15.9% | 14 | 10.2% |

jsdom passes and warpdom fails: 13 encoding subtests (CJK decoders, see
deviations), 26 that need XMLHttpRequest, 2 WebCryptoAPI/historical (Node's
SubtleCrypto and CryptoKey globals visible in the runner's global), 1 Blob
constructor test with a platform object whose `length` is overwritten.

Open: `window.URL` (jsdom's window has `URL` and `URLSearchParams`;
warpdom's environments use Node's), `Headers` and `WebSocket` on the window,
the legacy CJK decoders.


## 2026-10-18: computed shorthands, var() and CSS-wide keywords for jsdom 27 to 30.1.3 (branch fix/jsdom30-var-shorthands, #36)

Ant Design (Vitest, jsdom 30.1.3): three ConfigProvider cssVar tests
compare `getComputedStyle(button)['border-radius']` with
`var(--ant-border-radius)` (jest-dom toHaveStyle). jsdom keeps a shorthand
it does not expand as declared; warpdom expanded it and composed `0`.

Measured black box on jsdom 27.0.0, 27.4.0, 28.0.0, 28.1.0, 29.0.0,
29.0.1, 29.0.2, 29.1.0, 29.1.1, 30.0.0, 30.0.1, 30.1.0, 30.1.1, 30.1.2 and
30.1.3 (fresh installs: cssstyle 5.3.7 for 27 and 28.0, 6.2.0 for 28.1),
inline style (attribute, accessor, setProperty, cssText) and
getComputedStyle (style attribute and a rule), 18 shorthands with var(),
plain values and inherit/initial/unset/revert, their longhands, and
longhands with keywords (scratch scripts; 9722 differing reads before,
2187 after, none in 30.0 to 30.1.3 outside font).

| Read (rule) | 27.0-28.0 | 28.1-29.0.1 | 29.0.2-29.1.0 | 29.1.1-30.1.2 | 30.1.3 |
|---|---|---|---|---|---|
| border-radius: var(--r) -> border-radius | var(--r) | var(--r) | '' | var(--r) | var(--r) |
| border-radius: 6px -> border-top-left-radius | '' | '' | 0 | 0 | 0 |
| border-radius: inherit -> border-radius | inherit | inherit | '' | see individual properties | '' |
| border-radius: unset -> border-radius | '' | unset | '' | see individual properties | '' |
| padding: 0px var(--r) -> padding | 0px var(--r) | 0px var(--r) | 0 | 0 | 0 |
| padding-top: inherit / unset | inherit / '' | inherit / unset | 0 / 0 | 0 / 0 | 0 / 0 |
| padding-top: revert | revert | revert | revert | revert | revert |
| display: initial, unset | inline | inline | inline | inline | inline |
| gap: 4px 8px -> row-gap; overflow: hidden -> overflow-x | '' | '' | normal; visible | normal; visible | normal; visible |
| gap: initial -> gap | initial | initial | see individual properties | see individual properties | '' |
| flex: var(--r) -> flex | var(--r) | var(--r) | var(--r) | var(--r) | 0 1 auto |
| background: red -> background (accessor) | red (rgb(255, 0, 0)) | same | same | same | rgb(255, 0, 0) none repeat scroll 0% 0% / auto padding-box border-box |
| inset undeclared | '' | '' | '' | '' | auto |
| border: 1px solid red -> border | '' | '' | 1px solid rgb(255, 0, 0) | same | same |
| border-top: thin solid -> border-top-width | (legacy) | (legacy) | thin | thin (30.0: medium is 16px) | 1px from 30.1.0 |

The model (src/cascade.js, compat flags in window-features.js):
- Only margin, padding, flex, background(-position), font, border and its
  sides, width, style and color set their longhands, in every jsdom
  profile (cascadeExpand). gap, overflow, border-radius, inset, outline,
  flex-flow, place-*, ... leave them unset: flex-flow is no longer a
  deliberate deviation.
- `legacyComputedStyle` is before 29.0.2 (29.0.0 and 29.0.1 still compute
  undeclared properties to ''), with CSS-wide keywords as declared;
  `unsetUndeclared` (unset as if undeclared) from 21 to 28.0; border and
  its sides compute to '' from 27 to 29.0.1.
- From 29.0.2 (observedShorthand): a shorthand jsdom does not expand
  computes to its declared value, inherit/initial/unset to its keyword
  value (SHORTHAND_INITIALS: inset auto, overflow visible, flex 0 1 auto,
  else 'see individual properties'), undeclared to ''; its border ones
  (border-radius, border-block, border-image) to '' until 29.1.1
  (`blankBorderShorthands`). From 30.1.3 (`shorthandInitials`) the keyword
  value is also the undeclared one and 'see individual properties' is '';
  flex and background compose their computed longhands (background in
  jsdom's full form, position keywords as percentages).
- revert and revert-layer compute to themselves (27 and later); display:
  initial and unset to inline; outline-color's initial value is
  rgba(0, 0, 0, 0).
- 29.0.2 to 30.0.x (`rawComputedValues`) keep border widths, outline-width,
  font-size and font-weight keywords, and border widths whatever the
  style; 30.0 computes medium to 16px.
- The computed `background` accessor composes the longhands from 27 to
  30.1.2 too (as cssstyle 4.4 to 4.6 for jsdom 26), from 29.0.2 a keyword
  gives the computed color.
- Inline (27 and later): border-width, -style, -color and the border
  sides read from their longhands, set by border too; background: inherit
  gives background-position inherit; url() in a value with var() stays as
  written.
- The parity tests compare with the jsdom 30 release installed (its exact
  version as the profile), since 30.1.2 and 30.1.3 differ;
  NEWEST_MODELED_JSDOM is 30.1.3.

Not reproduced (measured, left): font (30.1.3 composes it, from font-family
'depends on user agent', and drops some font declarations; 30.0+
resolves font-size em/% and keywords); the inline border parsing of jsdom
27 to 29 (border: none, CSS-wide keywords and var() in border are accepted
there by the setter, by the style attribute from 29.0.1/29.0.2; the
'jsdom27' mode keeps jsdom 26's rules); 27 to 29.0.0 inline
`background: inherit` as five or seven keywords; inset: 0 as 0 before
28.1; border-color in 27 to 29.0.1. Also seen, outside this issue: jsdom
30's style attribute parser drops a longhand declared after its shorthand
(`padding: 1px; padding-top: 3px` gives cssText `padding: 1px;`), and its
computed style objects are snapshots (warpdom's stay live).

Tests: test/computed-shorthands.test.js (per-release literals at the
boundaries, parity with the installed jsdom, Ant Design's case).
Bench: bench:hot unchanged (no CSS path); computed reads ~10% faster
(longhand fast path), cascade-bench within noise.


## 2026-10-18: URL, URLSearchParams, Headers, console, WebAssembly (branch feat/parity-group1)

GitHub issues #25, #27, #28, #23, #32: members jsdom's window has and
warpdom's did not. Measured black box on jsdom 20.0.0, 20.0.3, 21.0.0,
21.1.2, 22.0.0, 22.1.0, 23.0.0, 23.2.0, 24.0.0, 24.1.0 to 24.1.3, 25.0.0,
25.0.1, 26.0.0, 26.1.0, 27.0.0 to 27.4.0, 28.0.0, 28.1.0, 29.0.0, 29.1.1,
30.0.0, 30.0.1, 30.1.0 and 30.1.3 (a window with runScripts), through
Vitest 5 (forks and vmThreads; jsdom 20.0.3, 23.2.0, 24.1.3, 26.1.0,
27.4.0, 30.1.3) and Jest 29/30 (jest-environment-jsdom: jsdom 20.0.3 /
26.1.0):

| API | jsdom's window | Version boundary | warpdom |
|---|---|---|---|
| `URL` | own interface (whatwg-url); no `createObjectURL`/`revokeObjectURL` in any version; errors "Invalid URL: x" / "Invalid base URL: x" | `parse`, `canParse` from 23.0.0 | own interface per window holding a platform URL (parsing is the platform's); `webkitURL` is the window's `URL` |
| `URLSearchParams` | own interface; WebIDL init conversion (sequence, record, string) | `size`, value argument of `has()`/`delete()` from 23.0.0 | own interface wrapping the platform's (a URL's searchParams wrap the platform URL's, kept in sync by the platform); jsdom's conversion errors |
| `Headers` | own interface (no guard, "name is invalid", "value is invalid", "init is invalid") | `getSetCookie()` and separate `Set-Cookie` entries from 24.1.0 | own implementation (the platform's loads Node's fetch on first use, ~8 ms, and has other errors) |
| `console` | own data property, plain object, 19 methods without names that send their arguments to the virtual console (default: Node's console) | enumerable before 27.0.0 | own property made on first read; methods send to `window[S].consoleTarget` (set by the environments), else the platform's console |
| `WebAssembly` | own data property: the window realm's | none | own data property: the window realm's (`realmOf`, the top-level window's for frames) |
| init with a non-callable `@@iterator` | "tmp is not iterable" before 30; WebIDL from 30.0.0 | 30.0.0 | same |

Environments (black box): jest-environment-jsdom exposes the window's
`URL`, `URLSearchParams` and `Headers` (no `createObjectURL`), Jest's
console, and the test realm's `WebAssembly`; warpdom's Jest global had
Node's `URL` (with `createObjectURL`, "Invalid URL" without the input),
`URLSearchParams` and `Headers` and now has the window's. Vitest's jsdom
environment, in every pool: `URL` is Vitest's own subclass of Node's URL
whose `createObjectURL()` also takes jsdom's Blobs and Files (a Node Blob
of their bytes); `URLSearchParams` and `Headers` are Node's; `webkitURL`
is jsdom's own URL; console is Vitest's (a non-enumerable property in the
VM pools) and `WebAssembly` the test realm's. warpdom now matches: its
Vitest `URL` is the same kind of subclass (`vitestURL`; before,
`URL.createObjectURL(new Blob(...))` threw because Node's takes only Node
Blobs), one per window, and the per-file reset puts back its own
properties and the global's `URL`. `installWindow` never installs
`console` and `WebAssembly` (GLOBAL_OWN_KEYS): they stay the global's.

Decisions:
- URL and URLSearchParams delegate parsing to the platform (a web standard
  global, so the core still imports nothing from Node), but are warpdom's
  own interfaces: per-window constructors (a test's
  `URL.createObjectURL = jest.fn()` stays in its file's window, where with
  Node's URL it changed every later file of the worker), jsdom's members
  per version and jsdom's errors. The platform's are taken when warpdom
  loads (a runner may put the window's on the global); warpdom's own URL
  uses (location, links, base URLs) import `PlatformURL` from internal.js
  for the same reason.
- Headers is warpdom's own (~190 lines): jsdom has its own semantics and
  messages per version, and Node's Headers costs ~8 ms on first use.
- Realms: errors are warpdom's realm's TypeErrors and entry arrays plain
  arrays, as jsdom's are its outer realm's (under Jest, `new URL('x')`
  throws a TypeError that is not the test realm's, with jsdom too).
  Iterators of URLSearchParams are the platform's.
- `structuredClone(new URL(...))` gives `{}` as with jsdom (Node's URL
  throws DataCloneError): 2 WPT url/historical subtests that warpdom
  passed with Node's URL now fail, as on jsdom.
- The interfaces live in window-features.js: as a separate module, the
  first window took ~0.15 ms more (a scavenge moved into it).

Measured (Node 22.17.1, interleaved with main, medians): cold load 21.1 ->
21.3 ms (5 runs of 7 processes); first window 2.09 -> 2.22 ms (5 runs;
120 interleaved processes: 2.09 -> 2.24), which is GC timing: with
`gc()` before the window, 1.73 -> 1.76 ms; next windows 0.199 -> 0.197 ms.
bench:hot within noise (3 runs each, all cases within +-7%, none
touched); bench/url-bench.mjs (a.href) 48.8 -> 48.5 ns (mean of 4 runs).

WPT (checkout 0f26972422, runner with jsdom 30.1.2, warpdom latest
profile):

| Directory | Subtests | warpdom passed | warpdom score | main (Node's URL, Headers) | jsdom passed | jsdom score |
|---|---:|---:|---:|---:|---:|---:|
| url/ | 8,784 | 7,136 | 91.8% | 7,138 | 6,394 | 82.5% |
| fetch/api/headers/ | 268 | 116 | 62.8% | 116 | 95 | 61.3% |

jsdom passes and warpdom fails: in url/, IDNA and `xn--` hosts (Ada,
IdnaTestV2 840, toascii 126, url-origin 7), opaque paths with trailing
spaces (url-constructor, url-setters, a-element), 190 failure.html
subtests and 4 Headers ones that use XMLHttpRequest, and idlharness'
`webkitURL` descriptor (an accessor of Window.prototype in warpdom).

Tests: test/web-apis.test.js (parity with jsdom 20, 22, 25, 26, 30 for
URL, URLSearchParams, Headers, console and the window's own properties;
the version boundaries; per-window URL; console targets; WebAssembly
realms; the reset), test/jest-environment.test.js and
test/vitest-adapter.test.js (the environments' globals, Vitest's
createObjectURL, the reset of Vitest's URL).

Open: idlharness wants `webkitURL` as the window's own data property;
Node's Ada IDNA differences would need an own host parser (tr46 data).

## 2026-10-18: the select event, setRangeText() and setSelectionRange() arguments (branch fix/select-event, #40, #45)

No text selection API fired `select`. Measured black box on jsdom 20.0.3,
21.0.0, 21.1.0, 21.1.1, 21.1.2, 22.1.0, 25.0.1, 26.1.0, 27.4.0, 28.1.0,
29.1.1 and 30.1.2 (scratch scripts):

- select(), setSelectionRange(), the selectionStart/End/Direction setters
  and setRangeText() (every mode) fire one `select` (an Event, bubbles,
  isTrusted) per call, in every version: also when the selection does not
  change, when one is already queued (no coalescing: two calls, two
  events) and for elements not in a document, removed before the task
  runs, or in a document without a browsing context. The value setter
  and calls that throw fire none. select() also fires on email, number,
  date, month, week, time, datetime-local, color and file inputs (no
  selection there); not on checkbox, radio, hidden, button, submit, reset,
  image or range. The standard skips unchanged selections and coalesces
  (select-event.html "a second time" and "twice": the 108 subtests jsdom
  fails too); warpdom follows jsdom.
- Before 21.1.2: dispatched synchronously and cancelable
  (`compat.syncSelectEvent`); from 21.1.2 in a task, not cancelable.
  jsdom 22 to 29 queue it like a timer (after setTimeout(0) calls made
  before it); jsdom 30 like its toggle and volumechange tasks, before
  them. warpdom queues it on the window's internal timer, as toggle and
  volumechange (a select task can run later than in jsdom 30 relative to
  timers set before the call).
- Before 21.1.2 setRangeText() takes the new value's length as the end of
  the replaced text (`compat.legacyRangeTextEnd`: 'end' and 'select'
  modes, and preserve for a selection end inside the range). In every
  version it resets selectionDirection to none (warpdom kept it).
- Arguments (WebIDL, every version): setRangeText() with none throws
  "1 argument required", with two "only 2 arguments present" (no overload
  takes two), an invalid SelectionMode a TypeError, all before the
  InvalidStateError of an input type without selection; with three or
  four arguments, undefined start/end are 0 (`setRangeText('x',
  undefined, undefined)` inserts at 0; warpdom took it as the
  one-argument form). setSelectionRange() with fewer than two throws.
  The IndexSizeError message is jsdom's.

Seen, left: cloneNode does not copy an input's or textarea's value (#41);
the remaining jsdom-only subtest in textfieldselection
(selection-start-end-extra.html, type changed to color and back).

WPT html/semantics/forms/textfieldselection (local, jsdom 30.1.2):
warpdom 459 to 671 of 783 subtests (jsdom 672); select-event.html 0 to
162 of 270 (jsdom 162), setRangeText 57 to 88, selection-start-end 27 to
45, setSelectionRange 48 to 49.
Tests: test/forms.test.js (select event parity on jsdom 30, 25, 22, 20;
21.1.1/21.1.2 literals; setRangeText selection on 30 and 20; arguments).
Bench: bench:hot unchanged (no hot path touched).

## 2026-10-19: SVG interfaces as jsdom has them (branch fix/svg-parity, #21, #24, #29, #55, #60, #61, #62, #63, #64)

DOMParity listed SVG interfaces and members jsdom's window has and
warpdom's lacked. Its idl.json (2026-10-19) also lists SVGDefsElement,
SVGDescElement, SVGGElement, SVGMetadataElement, SVGNumber and
SVGSwitchElement without issues; jsdom also has SVGRect (webref has no
such interface). All added (src/svg.js). Measured black box on jsdom
20.0.3, 21.1.2, 22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.0.0, 26.1.0, 27.0.0,
27.4.0, 28.0.0, 28.1.0, 29.1.1, 30.0.0, 30.0.1, 30.1.0, 30.1.1, 30.1.2 and
30.1.3 (scratch scripts; 1,700 probe results compared per profile):

- Every version: SVGElement's className is an SVGAnimatedString
  (getter only; baseVal writes class, animVal reads it), nonce,
  ownerSVGElement and viewportElement (the nearest svg ancestor, through
  SVG elements only: an svg in a div in a foreignObject has none);
  SVGGraphicsElement's requiredExtensions and systemLanguage
  (SVGStringList); SVGSVGElement's createSVGNumber(), getElementById()
  (the svg itself or a descendant, in tree order), suspendRedraw()
  (returns 1), unsuspendRedraw(), unsuspendRedrawAll(), forceRedraw()
  (no effect) and the window event handlers.
- From 26.1.0 (`compat.svgTypes`): g, defs, desc, metadata, switch and
  symbol create SVGGElement, SVGDefsElement, SVGDescElement,
  SVGMetadataElement, SVGSwitchElement and SVGSymbolElement (before:
  SVGElement, and only svg is an SVGGraphicsElement); SVGRect,
  SVGAnimatedRect, SVGPreserveAspectRatio and
  SVGAnimatedPreserveAspectRatio; viewBox, preserveAspectRatio (svg and
  symbol) and createSVGRect().
- From 26.1.0 to 30.0.x (`compat.svgSymbolViewport`) a symbol is the
  viewportElement of its descendants; 30.1.0 dropped that.
- Before 28.1.0 (`compat.svgWindowHandlers`) an svg element's window
  event handlers (onafterprint ... onunload) and onblur, onerror,
  onfocus, onload, onresize and onscroll are the window's, as body's are
  (IDL and content attributes; null without a browsing context). From
  28.1.0 the window handlers only keep what is assigned: undefined until
  set, content attributes ignored, never called; the six others are the
  element's own.
- nonce reflects the content attribute on HTML and SVG elements in every
  version (the standard keeps it in an internal slot; warpdom's
  HTMLElement did, now as jsdom).

jsdom where SVG 2 says otherwise (followed): viewBox accepts four numbers
separated by spaces or a comma with spaces around it, spaces at the ends,
no tabs or newlines, `1.` and `1e` invalid, `1e400` is Infinity; a
negative width or height, an invalid or a missing value read as 0 0 0 0
(never null). Writes to baseVal serialize all four ("x y w h") and store
single-precision values (WebIDL float: "not a finite floating-point
value", "outside the range of a single-precision floating-point value");
animVal throws a DOMException named NO_MODIFICATION_ALLOWED_ERR (code 0).
preserveAspectRatio accepts only `<align>` or `<align> meet|slice`
(case-sensitive, spaces only, no "defer", nothing around), else
xMidYMid meet; its animVal is writable like baseVal; align outside 1-10
throws TypeError "Invalid alignment", meetOrSlice outside 1-2 "Invalid
meet-or-slice value"; writes serialize both parts. systemLanguage splits
on commas (HTML), written back joined by ", "; requiredExtensions on
whitespace, joined by " ". A list keeps its items between its own writes
and parses again after any other change to its attribute (also to the
same value); every write sets the attribute (clear() on an empty list
too); initialize() returns undefined; the indexed setter replaces an item
(IndexSizeError past the end).

Left as everywhere in warpdom: brand-check errors say "Illegal
invocation" (jsdom: "'get x' called on an object that is not a valid
instance of SVGRect."); window properties are accessors until first read.

Tests: test/svg.test.js (parity on jsdom 20, 22, 25, 26, 30; version
boundaries 26.0.0/26.1.0, 28.0.0/28.1.0, 30.0.1/30.1.0 on the profiles).
Bench: cold load, first and next windows and bench:hot within noise
(25 alternating fresh processes: next window 0.191 vs 0.193 ms).

## 2026-10-19: ElementInternals, events, the plugin API, media tracks, CSSOM members (branch fix/misc-parity)

GitHub issues #20, #59, #65, #66, #56, #57, #58, #31, #33, #34, #54, #52,
#53, and PageTransitionEvent (in every jsdom, missing in warpdom).
Measured black box on jsdom 20.0.0, 20.0.3, 21.0.0, 21.1.2, 22.0.0,
22.1.0, 23.0.0, 23.0.1, 23.1.0, 23.2.0, 24.0.0, 24.1.0, 24.1.3, 25.0.0,
25.0.1, 26.0.0, 26.1.0, 27.0.0 to 27.4.0, 28.0.0, 28.1.0, 29.0.0, 29.0.2,
29.1.0, 29.1.1, 30.0.0, 30.0.1 and 30.1.0 to 30.1.3 (a window with
runScripts; a script compared each probe on jsdom and on warpdom with that
jsdom's profile):

| API | jsdom | Version boundary | warpdom |
|---|---|---|---|
| `ElementInternals`, `HTMLElement.attachInternals()` | shadowRoot, role, 41 ARIA attributes (not reflected to the element); no setFormValue, form, validity, states or CustomStateSet in any version | from 23.1.0; `labels` from 26.0.0; role/ARIA accessors throw "Cannot read properties of undefined (reading 'get'/'set'/'delete')" until 27.0.0 | same |
| attachInternals() errors | NotSupportedError: customized built-in (is value, also `createElement('x-a', { is })`), non-custom (no definition, also template contents and viewless documents), disabled by disabledFeatures, already attached, before the constructor ran; a failed upgrade's element can attach | 23.1.0 | same, in that order |
| form-associated custom elements | `formAssociated` read at define() from 26.0.0; labelable (label.control, internals.labels a live NodeList) from 26.0.0; `:disabled`/`:enabled` from 27.0.0; form callbacks never read or called; not in form.elements or FormData | 26.0.0, 27.0.0 | same |
| `disabledFeatures` | read at define() in every version ("Invalid Sequence" when not iterable); 'shadow' makes attachShadow() throw "Shadow root cannot be create on a custom element with disabled shadow" (looked up, so also before an upgrade) | every version | same (warpdom did not read it) |
| `PromiseRejectionEvent` | length 2, promise required (any object), reason any; never fired (no unhandledrejection/rejectionhandled) | 27.0.0 | same |
| `BlobEvent` | length 2, data a required Blob (of any window), timecode finite double | 27.0.0; timecode without one 0 before 30.1.0, NaN from it | same |
| `PageTransitionEvent` | persisted; not made by createEvent | every version | same |
| `DeviceMotionEvent`, `DeviceOrientationEvent` | exist (and createEvent makes them) only from 27.0.0; members converted (finite doubles, objects) with jsdom's errors; acceleration/rotationRate are objects of a class "DeviceMotionEventAccelerationImpl"/"...RotationRateImpl" with own data properties, not instances of the interfaces | 27.0.0 | same (before: in every profile, values unconverted) |
| `DeviceMotionEventAcceleration`, `...RotationRate` | illegal constructors, never instantiated | 27.0.0 | same |
| `navigator.plugins`, `mimeTypes`; `Plugin`, `MimeType`, `PluginArray`, `MimeTypeArray` | empty legacy platform objects, same object each read, item()/namedItem() null, iterator Array.prototype.values; no pdfViewerEnabled | every version | same (staticList) |
| `audioTracks`, `videoTracks` | an empty array per element (like textTracks); no AudioTrackList/VideoTrackList | every version | same |
| `CSSMediaRule.matches` | true when the media list is empty or has "all" or "screen" (no feature evaluated; "only screen", "not print" false) | 29.0.0 | same (the cascade's test) |
| `CSSNestedDeclarations` | interface; made for declarations after nested rules from 29.0.0 | 27.2.0 | interface only (deviations above) |

Also fixed: documents without a browsing context (DOMParser's,
DOMImplementation's) used the window's custom element registry, so
`createElement('x-z')` there ran the constructor (which failed and
reported an error) and parsed elements were upgraded; now none is
created there, as in jsdom.

Seen, left: `CSSSupportsRule.matches` (jsdom 29 and later evaluate the
condition; `selector()` is false) is not in the DOMParity issues and not
done. jsdom 23.2.0's `:disabled` and `:enabled` both match custom
elements (any, inside a disabled fieldset) and inputs: not modeled.
jsdom's Navigator has no `maxTouchPoints` or `webdriver`, warpdom's has.

Decisions:
- DeviceMotionEvent's member objects copy jsdom's (own properties, a
  class of warpdom's realm named as jsdom's): `toEqual({ x: 1, y: null,
  z: null })` passes on jsdom; the standard's objects have no own
  properties.
- jsdom 23.1 to 26's throwing role and ARIA accessors are reproduced: a
  test written for those versions sees the same TypeError.
- No unhandledrejection: jsdom leaves unhandled rejections to Node.

Measured (Node 22.17.1, interleaved with main): cold load 21.6 -> 21.9 ms
(medians of 4 x 7 processes; 40 processes each: 23.0 -> 23.4 ms), first
window 2.21 -> 2.36 ms (40 processes: 2.25 -> 2.34 ms; after `gc()` 1.81 ->
1.87 ms: 11 more lazy interface accessors), next windows 0.201 -> 0.203
ms. bench:hot within noise (3 interleaved runs each, medians within +-5%,
mixed signs).

Tests: test/events.test.js (parity on jsdom 20, 26, 30; 27.0.0 and
30.1.0 literals), test/window-features.test.js (plugins, jsdom 20, 26,
30), test/html.test.js (media tracks, 20 and 30), test/cssom.test.js
(matches on 26 and 30; 27.1/27.2/29.0 literals),
test/custom-elements.test.js (ElementInternals on 20, 22, 25, 26, 30;
23.0.1/23.1.0/26.0.0/27.0.0 literals; disabledFeatures; viewless
documents), test/hidden-state.test.js.

## 2026-10-19: html/semantics forms parity (branch fix/forms-parity, #41 to #51)

Gaps from the WPT html/semantics comparison (warpdom-notes,
wpt-html-semantics-2026-10-18). Each measured black box on jsdom 20.0.3,
22.1.0, 25.0.1, 26.1.0, 27.4.0, 28.1.0, 29.1.1 and 30.1.2 (and the
releases around a boundary), against the HTML standard. On by default
in the profiles of the jsdom versions that have them.

- **Cloning steps (#41).** cloneNode() and importNode() of an input copy
  its value, dirty value flag, checkedness and dirty checkedness flag; of
  a textarea its raw value and dirty value flag (every version). The
  indeterminate state from jsdom 30.1.0 (30.0.1 and earlier: not copied;
  `compat.cloneIndeterminate`). Not copied in any version: the selection,
  an option's selectedness (a select's selectedIndex is the default
  again in the clone).
- **Input type change (#42).** The type attribute's change steps, as the
  standard and every measured version: value mode to default or
  default/on writes a non-empty value to the value attribute (its
  mutation record after the type attribute's: attribute steps can now
  return a function that runs after the change is reported); any other
  mode into value mode takes the value attribute again and clears the
  dirty flag (text, file, text: ""); value mode to value mode keeps the
  value, sanitized for the old and the new type (text "hello", color,
  text gives "#000000"; a range's default "50" stays "50" as a number).
  warpdom kept the non-dirty value lazily as the attribute's; a value
  kept by a type change is now stored without the dirty flag, and a
  value attribute change drops it. A type without selection to one with
  it puts the selection at 0, 0, none. No events.
- **type=week (#49).** valueAsNumber is midnight UTC on the Monday of the
  ISO week, valueAsDate that date; the setters take the week containing
  the time; stepUp/stepDown by one week from the step base 1970-W01
  (-259,200,000); min, max and step validity. Every version. jsdom
  parses a week string's year with four or five digits only
  ("100000-W01" is sanitized to ""; the standard allows more); warpdom
  follows. Not reproduced, jsdom's results at extremes: the
  valueAsNumber setter for years below 100 (year 1 gives "1901-W01")
  and out of the Date range ("0NaN-WNaN", "-29719-W14" are stored
  unsanitized; warpdom stores "").
- **pattern (#43).** The compiled pattern is null when the pattern does
  not compile on its own ("a)(b", "a)|(b": no mismatch), as the standard
  and every version. The flag: v from jsdom 27.0.0 ("[(]" is invalid
  and ignored, "[\p{L}--[a-z]]" is a set difference), u before (26.1.0
  and 27.0.0-beta.0; `compat.patternFlag`). warpdom tried v, then u.
- **stepUp()/stepDown() and valueAsNumber (#44).** As jsdom in every
  measured version: nothing happens when min > max, or when the result
  would move against the method (stepDown() from below min, stepUp()
  from above max, stepUp(-2)); a value off the step goes to the next one
  on it in the method's direction (n unused); a result past min or max
  is clamped to the nearest value on the step inside them (range 3..14
  step 3, 9, stepUp(2): 12; warpdom clamped to 14). jsdom deviation,
  followed: nothing happens when max - min is less than the step (min 0
  max 4 step 5: stepUp() leaves "" alone; the standard returns only when
  no value between min and max is on the step, which with min as the
  step base never happens). Steps and step mismatch use exact decimal
  arithmetic on the numbers' shortest decimal forms, as jsdom: step
  3e-15 does not divide 17 (mismatch), 1/3 does not divide 1, 0.1 + 0.2
  is 0.3, 17 + 3e-15 is 17.000000000000004 (warpdom used a 1e-9
  tolerance and rounded to 15 digits). valueAsNumber: Infinity throws
  TypeError "Failed to set infinite value as Number" before the type
  check, NaN too before 23.1.0 (`compat.nanValueAsNumberThrows`; 23.0.1
  throws, 23.1.0 sets ""); out of the Date range no RangeError
  (datetime-local ""). Before 30.1.0 a time's fraction is whole
  milliseconds (".5" is 5 ms) and a time with seconds serializes with
  three fraction digits ("00:00:01.500", "10:00:05.000"), for time and
  datetime-local (`compat.legacyTimeStrings`; 30.0.1 old, 30.1.0 new).
  Error messages are jsdom's. Not reproduced: jsdom's valueAsNumber
  setter stores its string without sanitization (range 1e21 stays
  "1e+21", out-of-range dates become "0NaN-NaN-NaN"; warpdom sanitizes),
  and jsdom sanitizes a range's value only when it is set, not when min
  or max change later (`<input type=range value=50 max=40>` is "50" in
  jsdom, "40" in warpdom, as the standard).
- **Disconnected trees (#46).** The form attribute's id, a label's for
  and the list attribute are looked up in the element's tree with its
  root included; warpdom left the root out, so a form or label at the
  root of a tree not in a document was never found (form.elements of a
  lone form with a form=id control: 0; jsdom 1). jsdom deviation,
  followed (every version): a control that is not connected uses its
  form attribute too (by id in its tree; `form=""` and an unknown id
  give null), where the standard ignores the attribute and takes the
  ancestor form. The WPT subtests pass either way (the id names the
  ancestor).
- **Radio button groups (#47).** A checked radio button unchecks the
  rest of its group, in every version, when its name attribute changes
  (also not connected), when its type becomes radio, and when its form
  owner changes on insertion: inserted into a form (connected or not;
  also by the parser and by cloneNode, one node at a time, so the last
  checked wins). From jsdom 30.1.0 (`compat.radioConnected`; 30.0.1 not)
  also when it becomes connected (in tree order of the inserted subtree,
  so in a subtree inserted at once the first checked wins; a fragment's
  children one by one, so the last wins) and when its form attribute is
  set or removed. No events. warpdom did it only when checkedness was
  set. Insertions pay for it only in documents that have had a checked
  input (`checkedRadios`, set by setCheckedness, the parser and
  adoption); attribute steps can now be chained (addAttributeStep: the
  name attribute has the document's named properties and radio groups).
- **option.text (#48).** Strips and collapses ASCII whitespace only (an
  NBSP or U+3000 stays; warpdom trimmed with String.prototype.trim), and
  leaves out HTML and SVG script elements only (MathML and no-namespace
  script are text), as the standard and every version. Also option.label
  and value without a value attribute.
- **form[i] and select[i] (#50).** select[i] is select.options[i] with the
  indexed setter (`select[3] = option` pads with empty options, `= null`
  removes, a non-option throws TypeError) in every measured version;
  form[i] is form.elements[i] from jsdom 26.1.0 (26.0.0 and earlier have
  none: `form[0] = 'x'` is an expando there; `compat.formIndexed`).
  Legacy platform object semantics as jsdom: own enumerable properties
  "0".."n-1" first in ownKeys, form indices read-only (assignment,
  defineProperty and delete of a present index fail: TypeError in strict
  code), deleting an absent index succeeds. No named properties on forms
  (jsdom has none: `form.a` is undefined). The form and select objects
  are Proxies over the element (collections.js indexedElement, like the
  live collections), made in createElementNS; other keys go straight to
  the element. Not covered: customized built-in forms/selects (is=) and
  custom element classes extending them stay plain.
- **Smaller gaps (#51), five of six.** Every measured version unless
  noted. (1) A time input with min > max has a reversed range: a value
  between max and min underflows and overflows, others neither. jsdom
  deviation, followed: min with no valid max counts as reversed too
  (min 14:00, value 13:00: both flags; the standard: underflow only).
  (2) The textarea wrapping transformation in the form data set:
  wrap="hard" (exactly; "HARD" is not hard in jsdom, the standard is
  case-insensitive) breaks each line every cols UTF-16 code units (cols
  20 without the attribute). jsdom 24.0.0 to 30.0.1 do something else
  when the cols attribute is set (one break at cols, then at 313 for
  cols 3, a trailing line feed when a later line is long); not
  reproduced, warpdom does not transform then (`compat.hardWrap`).
  (3) menuitem creates HTMLUnknownElement (the generator leaves it out
  of the HTMLElement tags; @webref still lists it), and
  window.HTMLDocument is the Document interface object. (4) form.action
  resolves against the document's base URL. (5) input.files is
  settable: it keeps the FileList itself, ignores null/undefined, throws
  jsdom's TypeError for anything else, does nothing on other types.
  Left: (6) dialog's UA colors (background white/Canvas, color
  black/CanvasText; jsdom 20 serializes "white"/"black", 26
  rgb(255, 255, 255)/rgb(0, 0, 0); an open dialog's display is "" before
  30, "block" in 30): style profile work, a separate change.
  Seen, left: jsdom has no formAction IDL attribute (warpdom has).

WPT html/semantics/forms (local, WPT 87b5d13099, jsdom 30.1.2: 3851 of
4687): warpdom 3733 to 3974 subtests; jsdom passes and warpdom fails 244
to 0, the reverse 126 to 123. Given up to follow jsdom (jsdom fails them
too): input-type-change-value.html (2, color dirty flag on type change),
input-stepdown-02.html (1, stepDown with no value and min > 0: max - min
rule). button-submit-remove-children(-jssubmit).html time out now and
then on both engines (navigation timing; pass when rerun alone).
After #41 to #44: 3945, jsdom-only 28. Tests: test/forms.test.js (parity
on jsdom 30, 26, 25, 22, 20 as each issue needs; literals at 23.0.1/23.1.0,
26.0.0/26.1.0, 26.1.0/27.0.0, 23.2.0, 30.0.1/30.1.0). Bench: bench:hot
unchanged (two runs each, alternating order).

## 2026-10-19: window.WebSocket, the host's (branch fix/websocket-window, #26)

DOMParity counted `window.WebSocket` as missing: under Vitest the global
`WebSocket` was already Node's, and the Jest environment copied Node's
onto the global (HOST_GLOBALS), but the window had none. Decided by Sonu
(Decisions, 2026-10-19): the window's is the host's.

Measured black box on jsdom 20.0.0, 20.0.3, 21.0.0, 21.1.0, 21.1.2,
22.0.0, 22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.1.0, 27.0.0, 27.0.1, 27.1.0,
27.2.0, 27.3.0, 27.4.0, 28.0.0, 28.1.0, 29.1.1, 30.0.1 and 30.1.3, with
and without runScripts: every version has `WebSocket` as an own data
property of the window, writable, not enumerable, configurable (an
assignment replaces it, delete removes it), its own interface (length 1,
the four constants, binaryType, bufferedAmount, extensions, protocol,
readyState, url, send, close, the on* handlers); CloseEvent and
MessageEvent exist too (warpdom had both already). Environments (Vitest
5 with jsdom 30.1.2, forks, threads, vmThreads, vmForks; Jest 29 and 30
with jest-environment-jsdom, jsdom 20.0.3 and 26.1.0): the global's `WebSocket` and the window's
are one object, jsdom's (an accessor of Node's global in forks and
threads, a data property in the VM pools and under Jest), and
`window.WebSocket = Mock` replaces both.

warpdom:
- `window.WebSocket` is the platform's `WebSocket` (`PLATFORM_GLOBAL`,
  Node's from 22), with jsdom's descriptor once read, in frames too; none
  when the platform has none (checked with `in` at load). Node's global
  `WebSocket` is a lazy property: reading it, or its descriptor, loads
  Node's WebSocket client (~10 ms, Node 22.17), so the window reads it on
  first use, as interface objects are made (an accessor until then); the
  per-file reset puts it back.
- Vitest, forks and threads: the global keeps its own `WebSocket`
  (Node's, the object the window reads; `VITEST_PLATFORM_KEYS`). Copying
  the window's onto the global would read the global's descriptor (the
  10 ms load in every file) and make the window's getter read itself.
  A test's assignment there changes Node's global, as for fetch or
  AbortController; `vi.unstubAllGlobals` (warpdom/vitest/reset in fast
  mode) undoes `vi.stubGlobal`.
- Vitest VM pools and Jest: the global reads the window's (installWindow),
  so the context no longer loads Node's WebSocket when it is set up;
  Jest's HOST_GLOBALS copy remains for a window without one.
- Differences (README): sockets and their events and errors are Node's
  (`event instanceof window.MessageEvent` is false); the global's
  descriptor is a data property in forks/threads and an accessor in the
  VM pools and Jest (jsdom: the reverse), as for other window members.

Tests: test/web-apis.test.js (parity with jsdom 20, 22, 25, 26, 30:
existence, descriptor, constants, replace and delete; the platform's,
frames, lazy; the reset), test/jest-environment.test.js (global and window
identity, assignment, the next file), test/vitest-adapter.test.js
(fixtures/vitest-websocket on warpdom and jsdom in forks and vmThreads:
identity, `vi.stubGlobal`, `window.WebSocket = Mock`; setupVM and setup).
`npm test` on Node 22.12.0 and 22.23.3: 929 passed, 4 skipped;
`npm run test:types` passes.

Measured (Node 22.17.1, interleaved with main, medians of 5 runs): cold
load 20.9 -> 21.0 ms, first window 2.22 -> 2.28 ms, next windows 0.189 ->
0.190 ms; bench:hot (warpdom only, 5 runs each) all cases within +-4%
except firstElementChild + nextElementSibling (8.6 -> 9.5 ns, bimodal
between 8 and 10 ns on both builds; 6 more interleaved runs each: 9.45
vs 9.35), no hot path touched.

## 2026-10-19: warpdom's API set includes jsdom's, per version (branch test/jsdom-api-superset, #18)

`test/jsdom-api-superset.test.js` (part of `npm test`, ~2-3 s) walks jsdom's
window and warpdom's window with that version's profile black box
(`test/api-surface.js`): the window's members, every interface on it (statics,
prototype members, parent), the objects it exposes (document, navigator,
location, history, screen, storage, performance, crypto, customElements,
console, CSS, ...) with their interfaces, objects reached through them (style,
selection, ranges, collections, shadow root), and the interface of an element
per HTML tag in html-elements.js and 39 SVG tags. A jsdom path warpdom lacks,
has as another kind (method, accessor, data), only through a parent or a
subclass, or with another parent or element interface fails, unless a KNOWN
entry (pattern, jsdom majors, issue, reason) explains it; a KNOWN entry that
matches nothing fails too. jsdom 20.0.3, 21.1.2, 22.1.0, 23.2.0, 24.1.3, 25.0.1,
26.1.0, 27.4.0, 28.1.0, 29.1.1 and 30.1.3 (NEWEST_MODELED_JSDOM), aliases in
devDependencies, plus the installed jsdom. WARPDOM_API_REPORT=1 prints what
warpdom has that jsdom lacks per version (opt-in candidates, #5).

Rebased on main after fix/svg-parity, fix/misc-parity, fix/forms-parity and
fix/websocket-window merged (#73, #74, #75, #78): their 19 KNOWN entries went
stale and are removed, with no new difference. XMLHttpRequest (#22, #30) stays
until its branch.

Node 22.12: jsdom 30.1.3 (the jsdom30 alias) needs undici ^8.12.1, and npm
replaced the hoisted undici 8.11.2 that the installed jsdom 30.1.2 used with
8.12.3, whose lib/interceptor/decompress.js calls
zlib.createZstdDecompress.bind() at load; Node has createZstdDecompress from
22.15, so every test that loads jsdom failed on 22.12 ("reading 'bind'").
package.json overrides keep the installed jsdom on undici 8.11.2 (as main had
it; npm nests it under node_modules/jsdom), and the test skips a jsdom whose
own engines exclude the running Node (on 22.12: 29.1.1, 30.1.2, 30.1.3; and
the stale-entry check then). CI on Node 24 runs every version. undici 8.11.2
and jsdom 30 also declare Node >= 22.19 / ^22.22.2, so the installed jsdom
running on 22.12 at all is luck, not support. Differences without an issue (KNOWN, "No
issue yet"): XPathException; HTMLIFrameElement.getSVGDocument; onloadend
(jsdom 20-21); window.onautocomplete/onautocompleteerror/onsort (20-26);
Window.prototype inherits EventTarget directly before jsdom 24; kinds of
window.document/self/window/name/webkitURL, and of the viewport members
(data properties before jsdom 27); `<search>` and `<selectedcontent>` are
HTMLUnknownElement in jsdom; own autofocus/inputMode on form controls and own
@@iterator on collections in jsdom; HTMLFormElement @@iterator (26+, not fixed
by #50); CSSKeyframesRule @@iterator and CSSSupportsRule.matches (29+); the
cssom/rrweb-cssom shape of jsdom 28 and earlier (rule constants, own members
per rule, CSSStyleRule extends CSSRule, parse()); style accessors on
CSSStyleDeclaration in jsdom 28 and earlier (warpdom: CSSStyleProperties), and
cssstyle 2-4.1's getPropertyCSSValue, getPropertyShorthand, isPropertyImplicit
and azimuth (both fixed by #72, 2026-10-21; entries removed).

## 2026-10-20: the user agent style sheet (branch fix/mantine-floating-ui, #80)

Mantine 9.7.3 (Jest 30, jsdom 26.1.0): 40 tests in @mantine/schedule's
MoreEvents.test.tsx failed on warpdom 0.1.6 (13/53 in the file alone,
53/53 on jsdom). Root cause, black box: floating-ui's viewport clipping
rect subtracts body's computed inline margins (getViewportRect:
html.clientWidth - body.clientWidth - marginLeft - marginRight). jsdom 26
computes body's margins to 8px (its user agent style sheet), so the
clipping width was -16, flip and hide ran more iterations and more
microtask hops, and the position update resolved after the test's
cleanup unmounted the popover (no setState). warpdom computed '' (no user
agent sheet beyond display): width 0, fewer hops, the flushSync setState
landed after the test outside act(), and Mantine's jsdom.mocks.ts turned
React's act() warning into a failure of the following test. Found by
instrumenting floating-ui's platform calls in a scratch moduleNameMapper
copy (getClippingRect: jsdom {width: -16}, warpdom {width: 0}).

The gap was wider than body: jsdom applies a full user agent sheet in
getComputedStyle in every release, warpdom only display. Measured black
box (every tag with @webref/elements x every longhand plus 17 shorthands;
~100 variants: input types, nested lists, :link, dir, details/summary,
dialog[open], popover, sectioned headings, ruby, disabled buttons; author
rules against it) on jsdom 20.0.3, 21.1.2, 22.1.0, 23.2.0, 24.1.3, 25.0.1,
26.1.0, 27.0.0, 27.1.0, 27.3.0, 27.4.0, 28.0.0, 28.1.0, 29.0.0, 29.0.1,
29.0.2, 29.1.1, 30.1.0, 30.1.3:

| | jsdom 20 to 26 | jsdom 27 to 30.1.3 |
|---|---|---|
| sheet | an older browser's: body margin 8px, h1-h6 sizes and bold, sectioned h1 1.5em/1.17em, hr/iframe/fieldset borders, form controls (button 2px outset, padding 2px 6px 3px; input 2px inset, padding 1px; checkbox margin 3px 0.5ex; type=color 44x23px; ...), ul ul circle, ruby > rt 50%, html no display, dialog:not([open]) none | the HTML standard's rendering section as jsdom applies it: no body margin (margin-block/-inline not applied), unicode-bidi: isolate, padding-inline-start: 40px on lists, counter-reset, :link color/underline/pointer, abbr[title], details > summary list-item, popover, input/select/button/textarea initial text properties and appearance: auto, td/th padding 1px, embed[hidden] inline |
| undeclared display | '' | inline |
| !important in the sheet | (none) | win over the page's from 28.1.0 (input overflow: clip, input[type=hidden] display: none; 27.0 to 28.0 the page's win) |
| values | through the profile's parser: named colors and .83em kept in 20-22 | computed as the profile computes authors' values |

warpdom (src/ua-sheet.js): the two sheets as CSS text written from the
measurements (the newer from the rendering section's rules), cascaded
under the page's style sheets and style attribute (cascade.js cascade());
`compat.uaImportant` from 28.1.0. Each sheet is split once per CSS mode and
style surface; a property's declarations are parsed with the profile's
parser and indexed when it is first read: single type selectors in a map
by tag, other rules by the tag they require (or a short list for [dir],
:link, [popover]) in specificity order. DEFAULT_DISPLAY is gone: display
comes from the sheet (initial inline; legacy undeclared '' before 27,
inline from 27, which fixes span/img display '' in the 27 to 29.0.1
profiles). The hidden attribute keeps winning over display rules, except
on embed from 27 (embed[hidden] is inline there). From 27 the legacy
computed path applies the dir/bdi/input[type=tel] direction too.
Also fixed (seen through the sheet, author values too): before 29.0.2
font-weight, font-size and border width keywords stay as declared (bold,
thin), as jsdom keeps them (warpdom computed 700 and 1px).

Left (measured, outside the sheet; existing value-model gaps, author values
alike): system colors (jsdom 20-22 as written, 23-26 lowercased keywords,
27+ its own values, ButtonFace and ThreeDFace rgb(204, 204, 204), GrayText
rgb(102, 102, 102); warpdom resolves them to other rgb() values) and
ThreeDFace rejected by warpdom's 20-26 parser (fieldset border color);
text-indent: 0 stays 0 before 29.0.1; padding 2px 6px 3px 6px serialized as
written before 27; border: solid and background: white leave longhands ''
in jsdom 20-26; 30.0+ resolves em, % and bolder/smaller (h1 32px, b 700)
and font-family's 'depends on user agent' from 29.0.2 (known, see font);
vertical-align: inherit inherits as a longhand in 29.0.2+; logical border
colors, caret-color and other properties warpdom has but jsdom computes
differently (global, not the sheet); svg a[href] matches :link in jsdom;
27.4.0's parser drops dialog's Canvas, fit-content.

Tests: test/computed-style.test.js: parity of a 40-element scenario
(display, margins, paddings, borders, fonts, lists, white-space,
text-align, cursor, position, overflow, unicode-bidi, direction, ...) on
jsdom 20, 22, 25, 26, 27.4, 28.1, 29.1.1 and 30 (parity.js now loads the
jsdom27-29 aliases), body margins per generation (#80), the !important
boundary (28.0.0 / 28.1.0). npm test 1056/1056 (Node 22.23.3),
test:types clean.

Mantine (jest.config.ts, TZ=UTC, 2 workers, Node 22.23.3): MoreEvents
13/53 -> 53/53 (twice); whole suite jsdom 18014 passed / 16 skipped in
110 s, warpdom (this branch) 18014 / 16 in 81 s, 0 differing tests.

Bench (Node 22.23.3, medians of 5 interleaved runs, main vs branch):
cascade-bench read pass 0.64 -> 0.50 ms, mutate+read 1.76 -> 1.81 ms
(noise); bench:load cold load and windows unchanged (22-24 ms, sheet text
only). A cache-miss-only micro-benchmark (2000 elements of 10 tags,
display, visibility, margin-left and cursor read after each tree change,
no style sheets): 1.9 -> 2.3 ms per pass (jsdom 26 profile), 2.4 -> 3.0 ms
(jsdom 30); jsdom: 129 and 247 ms. The extra is the sheet lookup on
undeclared properties (a map get per property, a tag map, a few rules per
tag), the price of jsdom's values; first computed read per process +1.7 ms
(26) / +3.5 ms (30) for parsing display's declarations (lazy per property;
an eager whole-sheet index cost ~8 ms).
Next: corpus re-run on the branch (getComputedStyle results change for
every profile: suites reading button/heading/body styles move to jsdom's
values); offload to GitHub Actions. Open issues for the left items (system
colors per generation first).

## 2026-10-20: small parity fixes (branch fix/small-parity, #67, #68, #69, #77)

All measured black box on every jsdom release from 20.0.0 to 30.1.3 (42
releases installed as aliases in a scratch directory; scripts not kept),
the environment cases with Vitest 5's jsdom environment (forks and
vmThreads) on jsdom 20.0.3, 26.1.0 and 30.1.3 (a scratch project with its
own copy of vitest, so that it loads the chosen jsdom).

- **#77, event handlers per version.** jsdom's handler sets change at two
  releases, not per minor: before 22.1.0 HTMLElement, SVGElement and
  Document lack 19 GlobalEventHandlers (onbeforeinput, onbeforematch,
  onbeforetoggle, oncontextlost, oncontextrestored, oncopy, oncut,
  onformdata, onpaste, onscrollend, onslotchange, the four touch handlers
  and the four onwebkit* ones), the window also onauxclick; before 27.0.0
  no pointer handlers. Counts as in jsdom: element 61/79/90, Document
  63/81/92, window 78/98/106 (before 22.1.0 / to 26.1.0 / from 27.0.0).
  Content attributes of absent handlers do nothing (the profiles compiled
  `<div onpointerdown>` before 27 too). Before 22.1.0 the elements' and
  Document's onauxclick is inert: it keeps what is assigned (a function or
  object, else null; undefined until set), is never called, and its
  content attribute is ignored (svg's window handlers from 28.1.0 behave
  the same; one inertHandler for both).
- **Handler sets as variants.** The profiles before 27 deleted the
  pointer handlers from five prototypes per window, and #77 added 19 more
  deletes: deleting from those prototypes made the jsdom 20 profile's next
  window 320 -> 500 us. HTMLElement, SVGElement, Document and Window now
  take their handlers from a variant of their descriptors (iface.variant
  and iface.adjust in window.js, built once per module load), which needs
  the compat object before the Window interface is made: profileCompat(),
  split out of setupWindow(). Next window, median of 5 alternating
  processes x 300 windows, Node 22.23.3, main -> branch: jsdom 20.0.3
  profile 325 -> 196 us, 23.2.0 307 -> 177 us, 26.1.0 307 -> 173 us,
  30.1.3 174 -> 175 us.
- **#67.** `window.XPathException` in every version: an own data property
  (writable, enumerable, configurable) holding a plain function (length 2,
  INVALID_EXPRESSION_ERR 51 and TYPE_ERR 52 as writable, enumerable,
  configurable statics) that, with or without new, returns an Error named
  XPathException with the code and message (own stack, message, name,
  code; not an instance of XPathException). jsdom's evaluate() never throws
  one; warpdom's XPath errors stay as they were. One per window.
  `HTMLIFrameElement.prototype.getSVGDocument` (iframe only, not frame,
  embed or object): jsdom's throws "....getSVGDocument is not a function"
  from inside jsdom on every call, so warpdom follows the standard and
  returns null (deviation listed above). onloadend on HTMLElement,
  SVGElement and Document before 22.1.0: inert, as onauxclick. The window's
  onautocomplete, onautocompleteerror and onsort before 27.0.0: working
  handlers (null at first, called for their events), IDL only (body has
  none; body's content attribute does nothing).
- **#69.** `<search>`, `<selectedcontent>` (and `<menuitem>`) are
  HTMLUnknownElement in every jsdom release, from createElement and the
  parser, and no jsdom has HTMLSelectedContentElement: the generator leaves
  them out of html-elements.js (UNKNOWN_IN_JSDOM, NOT_IN_JSDOM); the
  superset test walks the three tags explicitly. jsdom computes
  `<search>`'s display as '' before 27.0.0 and block from it (cascade.js).
- **#68, Window members.** jsdom's window has them all as own properties:
  document, window and self accessors whose getters give the window's
  whatever this is (20.x: configurable, self getter only; from 21.0.0
  document and window not configurable, self [Replaceable]); name a data
  property ('' and any value kept as given) in every version; webkitURL a
  data property, not enumerable (warpdom: an accessor until first read,
  as the interface objects); status and the 13 viewport members data
  properties (writable, enumerable, configurable) before 27.0.0 and
  accessors from 27.0.0, the viewport ones [Replaceable] (an assignment
  makes a data property) and returning their value whatever this is,
  status converting to a string. warpdom now defines them as own
  properties of the window in the same shape (setupWindowData,
  defineSelfMembers); the per-file reset restores them from the snapshot
  (status's state is cleared too, which it was not). Before 24.1.2 (not
  24.0: 24.1.0 and 24.1.1 still lack it) jsdom has no WindowProperties
  object: Window.prototype inherits from EventTarget.prototype, and named
  access is through own properties of the window, so a named element
  hides EventTarget's members (window.addEventListener is the element with
  `<div id="addEventListener">`) but not the window's or
  Object.prototype's. For those profiles Window.prototype itself is a
  proxy that looks the named objects up (named-access.js
  namedAccessPrototype); reading a Window.prototype member there costs
  ~20 ns more (window.location 12 -> 34 ns, addEventListener 22 -> 38
  ns; jsdom 24.1.2 and later unchanged). window.document, an accessor now,
  reads in 8 ns instead of 5.
- **Environments.** Vitest's forks and threads pools copy the window's
  members to Node's global as accessors, for jsdom too, so there
  vi.spyOn(window, 'innerWidth', 'get'), assignments and
  Object.defineProperty already behaved as with jsdom; only window, self,
  top and parent were not enumerable (jsdom: writable, enumerable data
  properties), fixed. Where the global is the window (Jest, Vitest's VM
  pools), jsdom's global has the window's own kinds: the window's data
  members that are not functions (name; status and the viewport members
  before 27) are now the global's own data properties, the global's
  accessors are enumerable as the window's members, an assignment the
  window turns into a data property ([Replaceable] members, methods,
  interface objects) does the same on the global, and one it keeps as an
  accessor (status from 27) is read back from the window; self and parent
  are [Replaceable] accessors from jsdom 21 (getters only in 20, where
  assigning them is ignored, as a VM context's global ignores assignments
  to getter-only properties in strict code too). vi.spyOn(window,
  'innerWidth', 'get') works on data properties too (Vitest's spyOn
  handles both), in every pool and version. Window constructors found as
  data properties (webkitURL after its first read) are no longer bound.
  Tests: fixtures/vitest-viewport (forks and vmThreads, jsdom and warpdom,
  profiles 30.1.2, 26.1.0 and 20.0.3 with the measured results), a Jest
  environment test for 20.0.3, 26.1.0 and 30.1.3.

- **Copilot review on #87.** (1) The per-file reset now clears the inert
  handlers (onauxclick, onloadend before 22.1.0) of the document and the
  kept html, head and body. (2) Under Jest and Vitest's VM pools the
  global's data members (name; viewport and status before 27) and the
  [Replaceable] members it took over after an assignment are the global's
  own, so the window behind it went stale, and inline event handlers read
  that window (`window.innerWidth = 640`, then `onclick` read 1024; from 27
  a second assignment was missed; `window.x = 1` in a handler went to the
  hidden window). jsdom (black box: Vitest vmThreads and
  jest-environment-jsdom on 20.0.3, 26.1.0 and 30.1.3) runs inline handlers
  in the context, seeing every assignment and Object.defineProperty. warpdom
  now compiles them in the VM context (runScript) when the environment has
  one, so their global scope is the global; the exposed descriptors are
  unchanged. Vitest's forks pool is unchanged (there jsdom's handlers run on
  jsdom's own window, not Node's global). (3) restoreOwnProperties()
  compares writable, enumerable and configurable too, so a flag-only
  change (`Object.defineProperty(window, 'innerWidth', { writable: false
  })`) does not survive the reset. Tests: reset.test.js (inert handlers on
  20.0.3; flags on 26.1.0 and 30.1.3), fixtures/vitest-viewport (inline
  handler test in the VM pools, warpdom profiles and real jsdom), a Jest
  environment test on 20.0.3, 26.1.0, 30.1.3.
- **Copilot re-review on #87: named elements in VM-pool handlers.**
  Compiling in the VM context dropped the named-element lookup that
  `with (window)` gave: `onclick="result.textContent = 'ok'"` with a
  sibling `<div id="result">` threw ReferenceError (the VM global does no
  named access). jsdom there (black box, same setups) resolves named
  objects live (a later id resolves, a removed one is gone, two of one id
  give an HTMLCollection, a form's name), after the global's own and
  inherited members (`window.x = 'g'` beats `<div id="x">`, `setTimeout`
  stays the function), and an assignment to such a name goes to the global.
  warpdom now puts a named scope (namedScope in named-access.js) between the
  document and the global: it answers only names the global lacks, and
  forwards writes to the global. Tests: fixtures/vitest-viewport (every
  pool; the global-first cases in the VM pools), a Jest environment test
  and plain-window parity tests on 20.0.3, 26.1.0, 30.1.3. Still open, not
  handler-specific: `window.<named>` on the VM global (decision 2026-10-11)
  and window named access for `<a name>`/`<area name>` (jsdom 20.0.3 and
  26.1.0 have it, 30.1.3 does not; warpdom never).
- **Copilot review on #87, third round.** Measured black box with Vitest
  5's jsdom environment (forks, threads, vmThreads) on jsdom 20.0.3,
  26.1.0, 30.1.3 and jest-environment-jsdom (jsdom 20.0.3, 26.1.0).
  (1) Global let/const of classic scripts in a handler: the comment asked
  for them to win over named elements, but jsdom does not do that in any
  pool: with a script's `let counter = 42` and `<div id="counter">`, an
  inline handler reads the element, its `counter = ...` (and `kc = 8` for
  a `const kc`) assigns a global property that later handler runs read,
  while the scripts' bindings stay 42 and 7; a binding without a colliding
  name or global property is read and assigned (`solo`). Its handler
  scope is the global as an object (with), so the global's functions get
  the global as this. warpdom's VM-pool handlers did the first run right
  and then let the binding win (namedScope answered only names the global
  lacked, and the global was reached as the global scope, behind the
  bindings), and called the global's functions with undefined as this.
  They are now compiled as `with (named) with (global)`: the global's
  properties, then the named objects, then the bindings, as in jsdom;
  namedScope no longer checks the global (one `in` fewer per name).
  (2) frames, and a frame's parent and top, returned the window behind the
  VM global: `window.name = 'updated'` then `frames.name` read '', and
  innerWidth assignments were missed. In jsdom's VM pools and Jest they
  are the global (`frames === window`, `iframe.contentWindow.parent ===
  window`), and window[0] is the frame. warpdom's getters now return the
  exposed global (events.js exposed()), and the index properties are kept
  on the global too. In forks and threads jsdom's frames/parent are its
  own window (not the test's global) with the same values, as warpdom's.
  (3) In forks and threads installWindow made every replaced global
  non-enumerable, dropping Node's navigator from Object.keys(globalThis);
  as with jsdom, a replaced global keeps its enumerability and a new one
  is not enumerable. Tests: jest-environment.test.js (frames and handler
  scope on 20.0.3, 26.1.0, 30.1.3), fixtures/vitest-viewport (frame
  aliases in every pool, identity in the VM pools; Object.keys(globalThis);
  handler scope before script bindings in the VM pools; also run with
  real jsdom), vitest-adapter.test.js (enumerability on a stand-in
  global). Bench (Node 22.23.3, alternating runs vs 1723448): bench:load
  unchanged (next window 0.211 -> 0.208 ms, first window 2.53 -> 2.47 ms),
  bench:hot within noise, inline handler in a VM pool: compile ~21 us and
  call ~4.1 us on both. Left open: in forks and threads warpdom runs classic scripts as
  an indirect eval on Node's global, so a script's let/const do not
  outlive it and its var lands on the test's global (jsdom: its own
  window, behind the test's global); in Vitest's VM pools Node's host
  globals (setTimeout, fetch, atob, queueMicrotask, ...) are not
  enumerable on warpdom's global, enumerable on jsdom's.
- **Copilot re-review on #87 (ae1314d): scope names.** The handler
  compiler reached its scope objects through parameters (__window,
  __document, __form, __element), and each was looked up inside the with
  scopes already entered, so a named object of that name replaced the
  scope: `<div id="__element">` made a bare `id` read "__element",
  `<div id="__document">` hid the document's members (`getElementById`
  undefined), `<form name="__form">` replaced the form owner, and in the
  VM pools `<div id="__window">` replaced the global. This held in every
  pool and on plain windows, since inline handlers got their scopes.
  jsdom (Vitest forks and vmThreads on 20.0.3 and 30.1.3, black box)
  treats them as ordinary named objects. The scopes are now reached as
  this[i] of the compiled function, which nothing shadows. Tests:
  event-handlers.test.js (parity with jsdom 20, 26, 30 on a plain window),
  jest-environment.test.js (20.0.3, 26.1.0, 30.1.3). Handler compile
  (median of 5 alternating runs, 3000 handlers, vs 1723448): plain
  window 6.06 -> 5.44 us, VM pool 20.6 -> 19.9 us; calls unchanged (2.2
  and 3.9 us).
- **Copilot re-review on #87 (d1c1f09): event.view; reset of -0.** In
  jsdom's VM pools and Jest (Vitest vmThreads on 20.0.3, 26.1.0, 30.1.3;
  jest-environment-jsdom on 20.0.3 and 26.1.0), the view of the events
  jsdom fires (focus, focusin, blur, click(), a label's click) is the
  global, so `event.view.name` / `.innerWidth` read the test's
  assignments; warpdom's was the backing window ('' and 1024 after
  `window.name = 'updated'; window.innerWidth = 800`). UIEvent's view getter
  now returns exposed() of the view, as target and currentTarget do, which
  covers every event warpdom fires with the window as view. Checked the
  other references in the same probe: composedPath() already ends with the
  global, postMessage's MessageEvent has source null and the global as
  target, as in jsdom. In forks and threads jsdom's view is its own window
  (not the test's global) with the same values, as warpdom's; there jsdom
  throws for `new MouseEvent('x', { view: window })` (the global is not its
  Window) and warpdom accepts it (unchanged). reset.js compares values with
  Object.is, so `scrollY = -0` (a data property before jsdom 27; jsdom 26
  keeps -0) is undone by the reset. Tests: jest-environment.test.js
  (event.view on 20.0.3, 26.1.0, 30.1.3), fixtures/vitest-viewport
  (event.view in every pool, also with real jsdom), reset.test.js (-0 on
  20.0.3, 26.1.0, 30.1.3).

Left as they are (measured, not in these issues):
- ShadowRoot.prototype.onslotchange: warpdom has it, no jsdom does.
- The window's event handlers and other Window members are on
  Window.prototype in warpdom, own properties of the window in jsdom (the
  superset test does not distinguish; Object.hasOwn(window, 'onclick')
  differs).
- Attributes of other window members: jsdom 21+ has setters
  ([Replaceable]) on length, frames, parent, external (20: none), the six
  bars and screen, and location, top and window are not configurable;
  warpdom's length, frames, parent, bars and screen are getters only.
- In Jest and Vitest's VM pools: the global's document, window and top
  stay configurable (teardown redefines them), its interface objects and
  webkitURL are accessors, and assigning a getter-only member
  (performance) still sets the global's value (jsdom 20 to 26 ignore it,
  27+ throw).
- jsdom 24.1.2 to 26.1.0 have both the WindowProperties object and the
  window's own named properties; warpdom has the former only.
- Assigning window.document or window.window in strict code throws a
  TypeError on warpdom's window outside an environment, as on jsdom 27+;
  jsdom 20 to 26 windows made with runScripts ignore it (a VM context's
  global).

Tests: event-handlers.test.js (handler sets and content attributes on
jsdom 20, 22, 26, 30; counts at 20.0.0, 22.0.0, 22.1.0, 26.1.0, 27.0.0,
30.1.3; inert onauxclick/onloadend; the window's onautocomplete,
onautocompleteerror, onsort), xpath.test.js (XPathException on 20, 25,
30), frames.test.js (getSVGDocument shape on 20, 25, 30; null on
profiles), reflect.test.js (`<search>`, `<selectedcontent>`, `<menuitem>`
on 20, 26, 30; display at 26.1.0/27.0.0), window-features.test.js (member
kinds, assignments, prototype chain and named access on 20, 22, 25, 26,
30; boundaries 20.0.3, 21.0.0, 24.1.1, 24.1.2, 26.1.0, 27.0.0, 30.1.3;
reset), vitest-adapter.test.js and jest-environment.test.js (above). The
superset test's KNOWN entries for these issues are removed (8).

Bench (Node 22.23.3, 5 alternating runs, medians, main -> branch):
bench:load cold load 20.4 -> 20.4 ms, first window 2.39 -> 2.47 ms
(spread 2.2 to 2.5 on both), next window 0.206 -> 0.208 ms; bench:hot
within noise (two rounds of 3 and 5 alternating runs; nothing here
touches tree operations): the largest median differences have
overlapping ranges, setAttribute -1.7% then +3.6%, appendChild +8.2% then
-1.2%, insertBefore +4.5% then +3.4% (main 117.7 to 124.3 ns, branch
116.5 to 130.0 ns). Window creation per profile and member reads as
above.

## 2026-10-20: XMLHttpRequest (branch feat/xhr, #22, #30)

XMLHttpRequest, XMLHttpRequestEventTarget and XMLHttpRequestUpload, as
decided 2026-10-19: written from the XHR standard (src/xhr.js) on top of
the host's fetch, read from the platform's global object when a request
starts (so msw and nock, which replace fetch, see the requests); the core
imports no Node built-ins. On by default in every profile (every jsdom
from 20.0.3 to 30.1.3 has the three interfaces; the API superset test's
XMLHttpRequest entry is gone and the test passes for every version);
`xhr: false` (createWindow, environmentOptions.warpdom.xhr,
testEnvironmentOptions.xhr; frames inherit it) leaves them out, as
before. Lazy like the other interfaces; the upload object is made on first
use. Requests still running stop without events when a test environment
tears down or resets the window, or a frame is discarded, as closing
jsdom's window does. Timers are the host's, taken at load, so a test's
fake timers do not stop requests or their timeouts.

Measured black box (local server, real requests; scratch probes, then
test/xhr.test.js), jsdom 20.0.3 to 30.1.3 and 27.0.0, 27.0.1, 27.1 to 27.3,
28.0.0:
- Two generations: jsdom 20 to 27 make requests with Node's http module,
  28.0.0 and later with undici (compat.xhrUndici). From 28: upload
  progress/load/loadend fire before HEADERS_RECEIVED (before: after it);
  an empty body gets one progress event in HEADERS_RECEIVED; `X-HTTP-Method`
  and the other method-override headers are forbidden with CONNECT, TRACE
  or TRACK; setRequestHeader's errors have their own messages ("Invalid
  header name", "setRequestHeader() can only be called in the OPENED
  state."); buffers and type-less blobs get no Content-Type (before:
  text/plain;charset=UTF-8); repeated response headers are separate lines
  (before: combined); `Access-Control-Expose-Headers: *` exposes all;
  cross-origin and data: uploads report their lengths (before: 0/0, and no
  upload completion for data:); open() after a response resets status
  (before: kept); a cross-origin request redirected to another origin is
  not checked as origin null (before: it is). Before 27.0.0 network and
  CORS errors are reported on the virtual console (warpdom: through the
  environments' "Not implemented" channel, in jsdom's words for CORS).
  Multipart bodies: hex boundaries and no line-break normalization before
  26; filenames never normalized. jsdom 20 sends URL credentials as Basic
  authorization. A view on a SharedArrayBuffer throws from 27.0.1; a
  response charset naming the replacement encoding gives U+FFFD from
  27.4.0.
- Events: readystatechange (1) in open(); loadstart synchronously in
  send(), then upload loadstart (0/total) when upload listeners were ever
  added (a removed listener counts) and the body is not empty;
  readystatechange and progress per received chunk (lengthComputable with
  a Content-Length); readystatechange (4), load and loadend in one task.
  Timeouts: progress (0/0) at the upload if it is incomplete, else at the
  request, then readystatechange (4), upload timeout/loadend, progress,
  timeout, loadend; afterwards readyState is 0 and the headers and body
  are gone but status, statusText and responseURL stay. Abort: as the
  standard, with responseURL kept. A timeout changed during a request is
  measured from its start; 0 cancels it; a request started without one
  never gets one.
- CORS as jsdom checks it: Origin on cross-origin requests; a preflight
  (Origin, Access-Control-Request-Method, -Headers: the author's names as
  written, joined by ", ") only for methods other than GET, HEAD and POST,
  author headers other than Accept, Accept-Language, Content-Language and
  Content-Type (any value), or upload listeners; it needs a 2xx status,
  the allowed origin and the headers in Access-Control-Allow-Headers (or
  *); allowed methods are not checked. Cross-origin responses expose the
  safelisted headers and Access-Control-Expose-Headers.
- Bodies and responses: Content-Type defaults and the charset rewrite to
  UTF-8 for strings and documents (URLSearchParams are sent as strings,
  text/plain, as jsdom does), the document serialization with its doctype,
  response types (arraybuffer and blob give the bytes so far before DONE,
  as jsdom; json decodes UTF-8 only; documents: text/html only for
  responseType document, XML for XML types and no Content-Type, null on a
  parse error, contentType application/xml, characterSet from the
  charset), getAllResponseHeaders() without a trailing CRLF, Set-Cookie
  and Set-Cookie2 hidden, the URL's fragment kept in responseURL without
  a redirect, data: URLs.
- Synchronous XHR: jsdom runs it in a child process (it works when the
  server is in another process; with the server in the same process it
  deadlocks until "Sync XHR worker timed out"). warpdom throws a
  NotSupportedError at send() that says to make the request asynchronous;
  open()'s own checks (InvalidAccessError with a timeout or responseType)
  are jsdom's. open(m, u, undefined) is synchronous, as in jsdom.
- Cookies: jsdom stores a response's Set-Cookie in the jar document.cookie
  reads and sends the document's cookies with same-origin requests (and
  credentialed cross-origin ones); warpdom does neither (decided).

Differences are listed in "Deliberate deviations" above and in the
README. Mock compatibility (test/xhr-mocks.test.js, fixtures/vitest-xhr-
mocks, same specs on warpdom in forks and vmThreads and on jsdom in forks;
jsdom's VM context cannot load msw or nock, no web streams): axios takes
its XHR adapter (as with jsdom; with xhr: false Node's http client, nock
intercepts it); msw answers the request the XHR makes through fetch, so
its CORS checks apply (a cross-origin mocked response needs
Access-Control-Allow-Origin, on jsdom too); nock 14 answers XHR itself
through @mswjs/interceptors' XMLHttpRequest interceptor (no CORS). Not
run under Jest (the Jest CLI is not a devDependency): there msw and nock
replace the test global's XMLHttpRequest, which is the window's, as with
jsdom. devDependencies: msw 3, nock 14 (15 needs Node 22.20), axios 1.

Tests: test/xhr.test.js (parity scenarios on jsdom 20.0.3, 27.4.0, 28.1.0,
30.1.3, some on 22, 25 and 26; each engine against its own server,
several at a time, ~11 s; plus the option, laziness, sync, reset and
teardown, fake timers, realms, profile boundaries and the documented
differences), test/xhr-mocks.test.js, the type tests.

WPT (checkout 87b5d13099, runner fixed: the host's WebSocket stays on the
global, else every warpdom file failed since fix/websocket-window; data:
and blob: URLs through the host's fetch): xhr/ 531 of 1,438 subtests,
score 29.1% (jsdom 30.1.2: 486, 30.1%). Most of xhr/ needs wptserve
(.py handlers, other origins): neither engine reaches it here (jsdom's
requests fail DNS, which passes tests that expect an error), so the
area's number says little until the runner has a server: wptserve with
its Python handlers and the www1/www2 hosts resolving to it (Node's
lookup or /etc/hosts), https. Of jsdom's 55 subtests warpdom fails: 19
synchronous XHR, ~25 server-dependent, 4 FormData iteration and its
idlharness line (forms.js, not XHR), 1 ProgressEvent conversion, 2
responseXML importNode/adoptNode of XHTML scripts, 3 timeout files that
stop at postMessage with one argument. The subtests in other areas that
needed XMLHttpRequest now pass (main vs branch, warpdom, FileAPI, url,
fetch/api/headers, domxpath, dom/events, hr-time, user-timing,
WebCryptoAPI, encoding without the legacy CJK and streams directories:
+1,410 subtests, 0 lost): domxpath/xml_xpath_runner 1,024 (jsdom 0),
url/failure.html 190, encoding/single-byte-decoder?XMLHttpRequest 168,
unsupported-encodings 14, replacement-encodings 6, fetch/api/headers 4,
dom/events 4 (relatedTarget, event-global). xhr added to the WPT
workflow's default areas.

Measured (Node 22.17.1, interleaved with main 74f6b34, medians of 5):
cold load 21.9 -> 23.1 ms (+1.2 ms: the xhr.js module, ~0.9 ms to load
alone; minifying it does not help), first window 2.52 -> 1.93 ms, next
windows 0.203 -> 0.200 ms. bench:hot (warpdom only) every case within
-3% to +4%, none of the hot paths touched. `npm test` on Node 22.23.3 and
22.12.0 and `npm run test:types` pass.

### Copilot review on #89 (2026-10-20)

Eight comments on src/xhr.js, each checked black box on jsdom 20.0.3,
27.4.0, 28.1.0 and 30.1.3 (local server; 21 to 26 where the answer moved)
and against the XHR and Fetch standards. Seven held; fixed with parity
scenarios or tests (test/xhr.test.js):
- overrideMimeType() without a charset kept no charset: the response's
  charset now stays (XHR "get a final encoding"; every jsdom), for text and
  for documents' characterSet.
- Timeouts measured elapsed time with the global Date.now(), so a faked or
  frozen Date (fake timers) moved them; now the host's Date.now taken at
  load, as the timers are.
- Redirects: fetch's own following checks no CORS on the way and sends its
  own Origin and Referer. warpdom now follows redirects itself (redirect:
  'manual', at most 20, 301/302 POST and 303 to GET without the body
  headers, Authorization dropped across origins as fetch does) with
  jsdom's checks per hop, which differ by generation (black box, three
  origins): jsdom 28+ checks a redirect from another origin when the
  request started cross-origin or goes on to another origin, taints the
  origin (Origin: null, final check against null) when such a redirect
  goes to yet another origin, sends Origin once a hop was cross-origin, and
  keeps the request's fragment when the Location has none; jsdom before 28
  checks every response once a hop was cross-origin, taints as the
  standard, sends Origin on every redirected hop and the previous URL as
  Referer, and keeps no fragment. Decided: a failed redirect check is a
  network error in every profile (jsdom before 28 fires error and then
  follows the redirect to load: a bug not worth copying; README). Not
  done: a preflight for a redirected request that needs one (the
  standard's, Copilot's suggestion): no jsdom sends it (a PUT redirected by
  307 to another origin goes without preflight), and preflighting would
  fail requests to servers and mocks that pass on jsdom.
- An about:blank iframe had the origin "null": it now has its creator's
  (window.origin, XHR's origin checks and Origin header; location.origin
  stays "null", as jsdom), and its creator's base URL as fallback base URL
  (relative URLs, baseURI, a.href), followed live before jsdom 26 and kept
  from the first use from 26. A frame reports "Not implemented" and jsdom
  20-26's XHR errors where its parent does (jsdom: one virtual console).
- After a network error or a CORS failure the arraybuffer and blob
  responses were an empty buffer or blob: now null, as jsdom.
- getResponseHeader() with a name that is not a header name ('' or
  'bad name') threw fetch's TypeError: now null; a name that is not a
  ByteString throws jsdom's TypeError.
- Requests of iframes (nested ones too) survived the parent's reset,
  teardown and the removal of an outer frame: abortWindowRequests() now
  goes through the frames.
Did not hold for parity: an XML response's XML declaration encoding (and
an HTML document's meta charset) is not used by any jsdom (UTF-8, U+FFFD
for other bytes); the standard uses them. warpdom stays with jsdom; the
responseTypes scenario now covers both, so a jsdom change shows.
Also: the timeouts scenario's body-timeout cases got a wider margin
(jsdom took more than 150 ms to the headers on CI), and the Vitest output
in test/xhr-mocks.test.js is matched without ANSI colors (CI colors it).

### Copilot's re-review of 6620899 on #89 (2026-10-20)

Six more on src/xhr.js, checked black box on jsdom 20.0.3, 27.4.0, 28.1.0
and 30.1.3 (local server) and against the standards. All six held in
some form; fixed with tests (test/xhr.test.js):
- Referer with credentials (window at http://user:secret@host/page#frag):
  every jsdom sends the document's URL with credentials and fragment
  (warpdom already dropped the fragment). Before 28 a redirected hop
  sends the previous request URL as requested (fragment, credentials).
  Referrer Policy strips both: warpdom now does, in every profile
  (deviation; README, differences test). The redirectHops scenario
  compares Referers without their fragment and loads without lengths.
- A request stopped (abort(), open(), teardown) between fetchFollowing()'s
  check and run() resuming went on: readystatechange 2 after the abort, or
  the old response over the reopened request. run() now checks again and
  cancels the stale body (test with a fetch whose promise gets a
  continuation after XHR's).
- Bodyless documents: every jsdom gives no document (response and
  responseXML null) for HEAD, 204, 304 and also an empty 200 body (one
  byte, even a space, makes one). The standard returns null only for a
  null body and parses an empty one; warpdom follows jsdom: no bytes, no
  document. Parity cases in responseTypes.
- XML parse failure was detected by a parsererror root in Firefox's
  namespace, so a well-formed document with that root was null; jsdom
  returns it. xml.js has parseXMLInto() (returns whether the text was
  well-formed; parseXMLDocument() keeps its shape); parity cases for the
  valid parsererror document and a document without a root.
- A header named `__proto__` went through `{}` (lost). jsdom loses it as
  well (no header; jsdom 28+ lists it in the preflight, 20-27 do not
  preflight for it). Now a null-prototype record, and fetch gets the
  headers as name/value pairs (fetch's record conversion drops
  `__proto__` too). Node's fetch (22 and 24) still leaves it off the
  wire, so on the wire nothing changes; a fetch mock (msw) sees it.

### Copilot's re-review of 338c646 on #89 (2026-10-20)

No open issues; three "previously missed" items in unchanged code, all
fixed (probe: scratchpad p10.mjs, jsdom 20.0.3, 27.4.0, 28.1.0, 30.1.3
agree on everything):
- Document cloneNode() lost the encoding: every jsdom keeps it, shallow and
  deep (windows-1252 and UTF-16LE XHR documents; other documents UTF-8).
  cloneNode copies the charset for every document (interfaces.js). Parity
  cases in responseTypes. Seen on the way, not changed: jsdom's clone of
  an XML response document and its DOMParser documents are XMLDocument
  objects (warpdom: Document, as the standard and browsers).
- send(xmlDocument) threw InvalidStateError for markup that is not
  well-formed (a comment with "--", PI data with "?>", U+0001 in text or an
  attribute, a doctype public id with both quotes): every jsdom sends the
  serialization as is (XHR's "serialize" has no well-formed flag; a
  document without an element: empty body). XML documents now go through
  serializeXML(); parity cases in bodies.
- Browsers' fetch gives an opaqueredirect (status 0, no Location) for
  redirect: 'manual', so the browser entry reported an empty status-0
  load. Such a response marks that fetch function (a WeakSet) as one that
  follows redirects itself: the request is sent again with redirect:
  'follow', and later ones go straight to it. The hops are then the
  host's, with its CORS checks; responseURL is the response's URL (the
  request's fragment kept from 28 on), and the final response is checked
  when it or the request is cross-origin. Documented (README, docs/api.md);
  test with a fetch stub.

### Copilot's re-review of 8bc5d15 on #89 (2026-10-20)

No open issues; three "previously missed" items in unchanged code
(decided by the coordinator for Sonu):
- The timers and clock were taken from the global of the context that
  evaluates warpdom: the CommonJS bundle evaluated in a Jest test file's
  VM context after fake timers were installed got the fake ones (a timeout
  never fired). Now from PLATFORM_GLOBAL (Node's main global in the
  bundle). Test in test/cjs.test.js (bundle in a VM context with
  never-firing timers and a frozen Date: the timeout fires).
- Every fetch (request, preflight, redirect retry) passes credentials:
  'omit': warpdom has no cookies, and a browser host's must not go with
  its requests (no-op on Node). Test with a fetch stub.
- Not done: browser fetch filters cross-origin responses (CORS headers
  hidden), so warpdom's own CORS checks reject allowed responses on a
  browser host. Documented as a limitation (README, docs/api.md); issue
  #91, for the SSR/edge milestone.

### Copilot's re-review of e9b57a1 on #89 (2026-10-20)

No open issues; three "previously missed" items in unchanged code, all
done:
- A frame's uncaught listener exceptions (an XHR onload too) went to the
  frame's own onUnhandledError (console.error; under Vitest nothing was
  printed). Black box, jsdom under Vitest 5 (jsdom 30) and Jest 30
  (jest-environment-jsdom 30.5.2): such an exception does not fail the
  test (only the top window's 'error' event is watched); jsdom's virtual
  console reports it (jsdomError "Uncaught [Error: x]", type "unhandled
  exception" with detail before 27, "unhandled-exception" with cause
  from 27), which Vitest prints on the setup console and Jest's
  environment sends to the test's console. Copilot asked for the test to
  fail; warpdom matches jsdom instead (a suite that passes on jsdom must
  not fail): frames hand them to the top window's new reportError hook
  (window internals; jsdom's virtual console errors), which the Vitest
  environment sends to the setup console and the Jest environment to the
  test's console in jsdom's shape. The top window's errors still fail the
  test. Tests: fixtures/vitest-frame-errors (warpdom and jsdom),
  test/jest-environment.test.js (profiles 20.0.3 and 30.1.3).
- jsdom 20's Basic authorization from URL credentials is UTF-8 (é:p is
  w6k6cA==, €:p 4oKsOnA=); undecodable ones (%FF) are a network error
  reported as "URIError: URI malformed". warpdom used btoa on the decoded
  string (Latin-1; € threw from send()). Now UTF-8, and the network
  error. Parity cases in urls.
- The AbortController for a request's fetch came from the evaluating
  context: the CommonJS bundle in a VM context without one had no
  controller, so a preflighted request threw at req.controller.signal.
  Now PLATFORM_GLOBAL's (the signal goes to its fetch). Test in
  test/cjs.test.js.

### Copilot's re-review of d6305eb on #89 (2026-10-20)

Four "previously missed" items. Fixed: the jsdom 20 profile's Basic
authorization used the evaluating global's btoa (the CommonJS bundle in a
VM context without one failed with a ReferenceError); now PLATFORM_GLOBAL's
(test in test/cjs.test.js). Deferred to #92 (to verify against jsdom per
generation first): an unknown override charset label falling back to the
response's charset; cancelling an in-flight preflight body on abort; jsdom
28+ upload events seeing the final response, and cancelling the body when
an upload handler aborts or reopens.

### XHR follow-ups (#92, 2026-10-21, branch fix/xhr-followups)

The three items deferred from the d6305eb review and four added later on
#92, each checked black box on jsdom 20.0.3, 27.4.0, 28.1.0 and 30.1.3
(local server; 21 to 26 where the answer moved) and against the standards:
- overrideMimeType() with a charset that names no encoding ('unknown',
  'utf-9'): every jsdom keeps the response's charset (UTF-8 without one),
  for text and documents' characterSet. Held; the override's label must
  name an encoding to win. Seen on the way: documents' characterSet was
  warpdom's lowercase name (iso-8859-2, shift_jis); every jsdom gives the
  Encoding standard's (ISO-8859-2, Shift_JIS, Big5, GBK, IBM866). Fixed.
  Not done: jsdom before 27 gives UTF-8 for iso-8859-8-i, x-mac-cyrillic
  and iso-2022-jp, and before 23 for x-user-defined (its decoder lacks
  them); warpdom decodes them in every profile.
- Abort during a pending preflight: jsdom's events (readystatechange 4,
  abort, loadend, nothing after) and open()'s (nothing) were warpdom's
  already. Held for the body: the preflight's body is now cancelled when
  the request was stopped meanwhile. Parity cases in aborts (the test
  server answers OPTIONS after pfwait ms), test with a fetch stub.
- Upload handlers in jsdom 28+ run in OPENED with status 0, no
  responseURL and no headers (20 and 27 run them in HEADERS_RECEIVED with
  the response). Held: warpdom stored the response before them; now after.
  abort() or open() in such a handler left the fetched body uncancelled:
  now cancelled. jsdom goes on after such a stop (the upload's load and
  loadend; from 28 also readystatechange with readyState 2, stuck there);
  warpdom stops, as the standard (deviation, README). Parity scenario
  uploadHandlers, test with a fetch stub (27.4.0 and 30.1.3 profiles).
- A pending reader.read() on a stream that ignores the abort signal: the
  request keeps its reader and stop() cancels it (abort, open, timeout,
  teardown). Test with a fetch stub.
- open()'s argument conversions: every jsdom converts the method
  (ByteString), URL, user name and password before any check, so a
  toString() exception propagates (warpdom: SyntaxError), a symbol throws
  jsdom's TypeError (warpdom used 'Symbol(url)'), and a method outside
  Latin-1 throws "not a valid ByteString" (warpdom: SyntaxError). Fixed;
  parity cases in conversions.
- about:blank#section frames: no jsdom gives them the creator's origin or
  base URL (origin null, own URL as base URL, relative XHR URLs throw,
  Origin: null), nor for about:blank?q or about:blank#. warpdom already
  matched; not changed (the standard would inherit). Parity cases in
  aboutBlankFrames.
- window.atob/btoa and FileReader.readAsDataURL used the evaluating
  context's atob/btoa: the CommonJS bundle in a VM context without them
  threw. Now PLATFORM_GLOBAL's; test in test/cjs.test.js.


## 2026-10-21: benchmark comparison on pull requests (branch ci/bench-workflow, #95)

Every pull request to main gets before/after numbers from a GitHub-hosted
runner (`.github/workflows/bench.yml`), so a PR no longer needs local
benchmarks on a busy laptop to be judged.
- The workflow checks out the PR head and its base commit, `npm ci` in both
  (Node 22.22), and runs `bench/ci-compare.mjs` from the workflow's own
  revision (the PR head; for manual runs the commit the run starts from,
  so an older ref can be measured too): 7
  rounds of `bench/load.js` and `bench/hot.js --only warpdom` on each side,
  alternating (the side that goes first alternates too), medians per
  measure, head/base change, flagged beyond +-5%. Both sides run the same
  bench scripts, so the measured checkouts need no `--json` support and a changed case
  measures the same code path on both sides (a case the base cannot run
  shows n/a).
- Output: the run's summary page, an artifact (report.md, results.json),
  and one PR comment (marker `<!-- warpdom-bench -->`) edited on every
  push. Fork and Dependabot PRs have a read-only token: summary page only.
  Manual runs (workflow_dispatch, optional ref) compare against main's tip.
- Report only: never fails on a regression; not a required check.
- `bench/load.js` and `bench/hot.js` take a warpdom checkout as an optional
  argument (as the `*-bench.mjs` scripts do) and `--json`; default output
  unchanged. `hot.js` loads only the environments it measures. The JSON
  records the measured checkout and ci-compare checks it (Copilot on #95:
  `hot.js <dir>` without `--only` ignored the directory).
- First run (#95, same source on both sides, so an A/A test): all 21
  measures within +-2.4%; single-round outliers up to 2.7x (querySelectorAll
  after a change) that the median absorbs. The job takes about 2 minutes
  (1.5 of them benchmarking); 4-CPU runner. Numbers are higher than on the
  laptop (cold load 34 ms vs ~24 ms), so compare within a run only. The
  second A/A run flagged 1 of 21 measures beyond +5%: single flags are
  often noise.

## 2026-10-21: style objects as jsdom has them per version (branch fix/style-declaration-accessors, #72)

Phase 1 (black box, jsdom 20.0.0 to 30.1.3 with cssstyle 2.3.0 to 6.2.0):
warpdom's accessor name sets already matched every cssstyle/jsdom group
except azimuth for cssstyle 4.3 and earlier; the gap was the interface.
jsdom 20 to 28 (cssstyle) make el.style and getComputedStyle()
CSSStyleDeclarations whose one prototype has the accessors and the
methods (no CSSStyleProperties global, no @@iterator or @@toStringTag), so
`vi.spyOn(CSSStyleDeclaration.prototype, 'width', 'get')` intercepts
el.style and computed reads there; on warpdom it threw (the accessors were
CSSStyleProperties' in every profile).

- **Design.** Before jsdom 29, CSSStyleProperties is an alias of
  CSSStyleDeclaration (interface definition `alias`; materialize returns
  the other interface and points protos.CSSStyleProperties at its
  prototype, so the style code keeps one entry point; applyCompat deletes
  the global). CSSStyleDeclaration's members are a variant per style
  surface (as #87's event handler sets): `adjust` returns the accessors'
  descriptor map with the members added (copying 1,600 accessors into the
  members' map cost ~0.3 ms at first use), built once per module load;
  each window still gets its own prototype. `untagged` leaves out
  @@toStringTag. Members per cssstyle group: 2 to 4.3 enumerable, item/1,
  setProperty/3, the three legacy stubs (length 0, return undefined); 4.4
  and later non-enumerable (cssFloat too), item/0, setProperty/2 (3 in
  5.3); a missing argument is no error except item() and setProperty()
  from 4.4; setProperty with no value does nothing.
- **azimuth**: cssstyle 2 to 4.3 convert to an angle in degrees (CSS 2
  aural positions, `behind` mirrors, grad and rad converted, then into
  [0, 360] as jsdom does: 720deg is 360deg), keywords case-insensitive,
  '' and null ignored by the accessor; 4.2 and 4.3 write NaNdeg for every
  angle (a cssstyle bug; FINDINGS said "A-C convert", measured on 4.1);
  4.4 to 5.2 keep any value (already so); 5.3 only CSS-wide keywords.
- jsdom 29+: unchanged, except CSSStyleProperties' own @@iterator (jsdom's
  is CSSStyleDeclaration's, Array.prototype.values); KNOWN entry narrowed.
- **Tests**: test/style-declaration.test.js, parity with jsdom 20, 22, 25,
  26, 27.4, 28.1, 29.1.1 and 30 (chains, member owners/kinds/lengths,
  tags, stubs, missing arguments, a spied width accessor seeing el.style
  and computed reads and writes, azimuth); cssstyle 4.2/4.3 NaNdeg;
  per-window prototypes. fixtures/vitest-style-spy (vi.spyOn, profiles
  20.0.3, 26.1.0, 28.1.0, 30.1.3, and Vitest's jsdom environment) and a
  Jest environment test with jest-mock's spyOn. The superset test's two
  CSSStyleDeclaration KNOWN entries are gone.
- **Bench** (Node 22.23.3, medians, base c2fb3d4 vs branch, interleaved):
  bench:load cold load 21.7 vs 21.6 ms, first window 2.73 vs 2.72 ms (30
  fresh processes each), next windows 0.206 vs 0.209 ms; bench:hot within
  noise (-2.5% to +4.2%, no style members there). Style micro-bench
  (1,000 elements; ns per op; profiles 20.0.3 / 26.1.0 / 28.1.0 / 30.1.3):
  write 131.5/136.1/145.9/138.0 vs 132.9/140.8/141.0/130.8, read
  42.4/54.8/42.5/42.5 vs 41.0/55.0/42.6/55.6 (bimodal 41/55 on both
  sides; 10 more 30.1.3 runs show the same spread for both),
  getComputedStyle 645/793/805/783 vs 639/790/795/782; first style
  access per process 2.30/1.39 vs 2.33/1.42 ms (20.0.3/28.1.0).
- **Not done**: (4) with cssstyle 5.3 and earlier jsdom's setProperty(),
  cssText, the style attribute and getComputedStyle() call the (spied)
  setters; doing so needs a descriptor lookup per declaration written on
  the hot path, skipped. (5) Getter names `get width` for jsdom 29+:
  renaming the 3,200 functions cost +1 ms at first style access
  (defineProperty) or +1.4 ms and +0.3 ms per window (computed-key
  literals); skipped. Also not modeled: cssstyle's length setter (leaves
  its state inconsistent) and underscore members, jsdom 29.0.0's internal
  computed classes, CSSStyleRule.style without accessors before 27.1.0,
  computed azimuth with cssstyle 4.2/4.3 (NaNdeg vs ''), and cssText
  `azimuth: inherit !important` with cssstyle 5.3 (jsdom drops the
  priority). docs/differences.md lists them.


## 2026-10-21: computed values per jsdom version (branch fix/computed-values, #84, #76)

Black box on every jsdom release from 20.0.0 to 30.1.3 (jsdoms-misc,
jsdoms-36 clean installs) and cssstyle 2.3.0 to 6.2.0 (colors, ~170 length
properties with 0 and em, box shorthands, font sizes and weights,
font-family, vertical-align, :link, the dialog's user agent styles).

| | measured | warpdom before |
|---|---|---|
| colors before 22.1.0 | as declared, computed too (`Red`, `transparent`, `GrayText`); undeclared background and border colors '' | rgb() |
| colors 22.1 to 26 | named/hex/rgb() resolved, system colors (and currentColor before cssstyle 4.4) as declared, a border side's hsl()/RGB() as written | system colors to rgb() |
| colors 27+ | all system colors to jsdom's values (ButtonFace/ThreeDFace rgb(204, 204, 204), GrayText rgb(102, 102, 102), Highlight rgb(0, 153, 255), LinkText rgb(0, 0, 255), Mark rgb(255, 255, 0), ButtonBorder rgb(51, 51, 51), ...) | 10 known, other values |
| cssstyle < 4.4 | keywords as written, only CSS 2's 28 system colors (ThreeDFace yes, Canvas no); border-color lowercased and border on the full border before 4.3.1; border widths and border-spacing 0 as written | lowercased, ThreeDFace rejected |
| cssstyle 4.4, 4.5 | system colors keep their case, SelectedItem(Text) unknown | lowercased |
| cssstyle < 4.2 | older color parser: hex alpha to 3 decimals (0.502; #f00f rgba(..., 1)), alpha as written, lowercase comma-syntax functions only, integers or percentages (floored); cssstyle 2/3 read hsl()'s hue in turns (hsl(120, 50%, 50%) rgb(64, 64, 64)) | current parser |
| cssstyle 5 (27.0-28.0) | system colors dropped in border sides and a lone one in background/text-decoration | kept |
| alpha | a number to 3 decimals (0.1234 -> 0.123) in every version from cssstyle 4.2; rgb() mixing numbers and % in the comma syntax invalid; hsl() hues in grad, rad and turn from cssstyle 4.2 | byte-quantized (0.12); accepted |
| a declared 0 | 0 before 28.1.0 where cssstyle does not parse the property (text-indent, min-width, letter-spacing; cssstyle 5 parses margins, paddings, widths, heights, offsets, border widths, border-spacing, flex-basis, font-size, background-size); 0px from 28.1.0, vertical-align too | 0px |
| margin/padding/border-width before 27 | as declared (2px 6px 3px 6px), all four sides once a longhand changed them, '' with a side ''; from cssstyle 4.4 the margin/padding accessors read the shortest form ('' with a side '', a declared var() or CSS-wide keyword as getPropertyValue), getPropertyValue/cssText as written | shortest |
| font-family 29.0.2+ | 'depends on user agent' when undeclared/initial | '' |
| vertical-align: inherit 29.0.2+ | inherits (td/tr middle from tbody), baseline from a parent without one | baseline |
| lengths 30.0+ | one length or math function to px, 6 significant digits: em/ex(0.5)/ch(0.5)/cap/ic/lh(1.2em) from the element's font size (font-size from its parent's), rem/rex/rlh from the root's, vw/vh/vi/vb/vmin/vmax at 1024 x 768, cm/mm/q/in/pt/pc at 96 dpi, calc/min/max/clamp; font-size keywords (9/10/13/16/18/24/32/48px), larger/smaller (x1.2), %; other % and lists as declared | as declared |
| bolder/lighter 30.1.0+ | CSS Fonts 4 table from the parent's weight (b 700, h1 b 900, bolder keeps 900 to 1000) | bolder |
| :link | an SVG a with href matches :link/:any-link (xlink:href does not), every version | HTML only |
| default cssstyle | 2.3 to 21.0.x, 3.0 21.1-23.0.x, 4.x from 23.1.0 (dependency ranges) | 3.0 for 21-23 |

#76 (dialog): jsdom 20-22.0 white/black (named colors as declared), an open
dialog's display '' before 27 (already so), inset-inline-start 0 in 27.0 to
28.0 (the zero rule). The earlier note that 27.4.0's parser drops the
dialog's Canvas and fit-content was a measurement artifact: jsdom 27.1+
parses style sheets with the cssstyle `@acemir/cssom` resolves, and the
jsdoms install had a hoisted cssstyle 2.3.0 next to it (sheets then drop
CSS 4 system colors, fit-content, uppercase units, use the old hsl() and
hex alpha). Clean installs (jsdoms-36) keep them; warpdom follows the clean
install. The repository's jsdom27/28 aliases resolved the root cssstyle
4.6.0 there too, so parity scenarios for 27/28 avoided sheet values where
4.6 and 5.3 differ (fixed by #138: each alias now loads its own). Projects with jest-environment-jsdom 29 beside jsdom
27+ can hit the artifact for real; not modeled.

Implementation: colors.js (jsdom's system color table, the CSS 2 set,
legacy/'cssstyle3'/'floor' parsers, numeric alpha), css.js (surface color
dialect colorKeywords per cssstyle, rejectsColor, zeroAsWritten for
cssstyle 5, box shorthands as written, margin/padding accessors), cascade.js
(computeColors per compat.computedColors, zeroLengths, box shorthands,
vertical-align inheritance, font-family initial), lengths.js (jsdom 30's
absolute lengths; a small calc evaluator), selectors.js (:link), compat
flags colorKeywords, computedColors, zeroLengths, absoluteLengths,
relativeWeights. Tests: test/computed-values.test.js (parity with jsdom 20,
22, 25, 26, 27, 28, 29, 30 per item, boundaries as plain tests).

Bench (Node 22.17.1, machine shared with another agent, medians of 5
interleaved runs, main 3c0cf9f vs branch): cascade-bench read pass 0.50 ->
0.52 ms, mutate+read 1.84 -> 1.85 ms; bench:hot within noise (no style
cases); bench:load within noise (loaded machine). Cache-miss pass, 2,000
elements x 8 properties (colors, em lengths, font size and weight), ms per
jsdom 20.0.3 / 26.1.0 / 28.1.0 / 30.1.3 profile: 7.3/7.4/7.2/9.2 -> 6.0/7.8/
7.7/11.0. The 30.1.3 extra is resolving em through the ancestors' font
sizes (kept with each element's cascaded values; 12.9 ms without).

Left (measured, not modeled): the font shorthand composed from its
longhands (computed `font`: 30.1.3 `16px depends on user agent`, 30.1.0
`400 16px ...`, 29.0.2 `medium ...`; el.style.font from longhands in every
version); a shorthand followed by a longhand in a declaration block (jsdom
expands to longhands: `margin: 1px 2px; margin-top: 3px` reads `3px 2px
1px`; warpdom keeps both declarations and a stale shorthand) - every
version, worth an issue; `!important` in style sheets ignored by jsdom
before 29 (and lost for a longhand after its shorthand in 29) - worth an
issue; jsdom 30.1's calc(100% - 1em) as calc(100% - 0px); declared values
in jsdom 29/30 (uppercase units lowercased, calc() simplified, min()/max()
dropped in 29); cssText as written vs accessor for 4.4+ (done) but sheet
cssText as written in 27.0; color: initial '' with cssstyle 4.3.1; a
border shorthand's hex alpha rounded down in 22.1-26; author lowercase
`currentcolor` in a full border with cssstyle 2/3 (computed '').

## 2026-10-22: a pending longhand meets a declared one by order (branch fix/antd-descriptions-padding)

Corpus regression from #103: 8 Ant Design tests (Descriptions, nested
descriptions preserve inner styles, inner bordered) failed on warpdom and
passed on jsdom 26.1.0. The bordered cell rule declares `padding:
var(--p) var(--q)` (more specific), a later rule `padding-bottom: var(--b)`
(and `padding-bottom: 0` for the last row). #103 made the shorthand's
longhands pending, and the pending padding-bottom won by specificity:
computed padding-bottom '' where jsdom gives `var(--b)`.

Black box (jsdom 26.1.0 with cssstyle 4.3.1, 4.4.0, 4.6.0; 27.4.0, 28.1.0,
29.0.2, 29.1.0, 29.1.1, 30.0.0, 30.1.0 to 30.1.3): a pending longhand and a
longhand declared as itself meet by document order, whatever their
specificity and importance (an !important shorthand with var() loses to a
later plain longhand, an !important longhand to a later var() shorthand),
across style elements too; from 30.1.3 the cascade decides, but two
!important ones still meet by order. cssstyle before 4.4 declares no
pending longhands (unchanged). Before 28 the latest matching pending and
declared ones meet (jsdom applies rules in document order: `.d.d td {
padding: var(--a) } td { padding-bottom: 7px } td { padding: var(--a) }`
leaves padding-bottom pending), from 28 each declared property's winner
by specificity (7px there). Implemented as compat.pendingByOrder
('latest' before 28, 'all' to 30.1.2, 'important' from 30.1.3) and
cascade.js cascadeByOrder (one scan; it stops at a first match from a
shorthand without var(), and is skipped for a normal inline declaration
with no !important rules: 400 cache-miss reads with 5,000 unrelated
var() rules 55.7 -> 40.7 ms on the 26.1.0 profile, 53.5 -> 39.4 ms on
30.1.2, Node 22.23.3); a
longhand from a shorthand without var() still meets the pending one by
the cascade.

Left (measured, not modeled): jsdom 20 to 27.4 cascade author rules by
document order without specificity (`.a.b > td { color: red } td { color:
blue }` computes blue; 28.1 and later by specificity); a shorthand with
var() against a later shorthand without it (26/27 by order, 29 to 30.1.2
the one without var() wins).

## 2026-10-21: window setters and their receiver (branch fix/setter-receivers, #90)

#90 (from Copilot's review of #87): the window's self setter, and self and
parent on the VM pools' global, write to the window they close over, so
`Object.create(window).self = 7` replaces window.self instead of giving
the derived object its own property.

Measured black box (jsdom 20.0.3, 21.1.2, 22.1.0, 26.1.0, 27.4.0, 28.1.0,
29.1.1, 30.1.3; new JSDOM() with and without runScripts, and the window as
a VM context's global, getInternalVMContext(), as jest-environment-jsdom
uses it; Vitest 5 forks and vmThreads with its jsdom environment on
30.1.2):
- jsdom's own window accessors (self and parent from 21; frames, length,
  external, origin, event, the bars, screen; status and the viewport
  members from 27) act on their own window whatever this is: called on
  another object or another window, the setter replaces this window's
  member (status: its string), and status's getter reads it. So the
  issue's premise holds only for some windows:
- Up to 26 a window made with runScripts (as the test environments make
  it) is a VM context's global, and an assignment through an object that
  inherits from it gives that object its own data property and keeps the
  window's, for every member (also jsdom 20's getter-only self). Without
  runScripts it replaces the window's (21 to 26).
- From 27 (with or without runScripts; getInternalVMContext() is the
  window itself from 27) such an assignment replaces the window's member
  and the derived object gets nothing, for self, parent, status and the
  viewport members.
- Data properties (name; status and the viewport members before 27;
  interface objects, Image, Option, Audio, console, webkitURL,
  HTMLDocument, WebSocket) give the derived object its own property in
  every version.

warpdom before: self replaced the window's member in every profile (jsdom
21 to 26 with runScripts give the derived object its own); on 27+ the
viewport setters gave the derived object its own (jsdom replaces the
window's) and status's setter and getter threw on another object; the
members warpdom makes on first read (interface objects, Image, Option,
Audio, console, webkitURL, HTMLDocument, WebSocket) replaced the window's
member where jsdom's data properties give the derived object its own. Now:
- self's setter: unchanged, it replaces the window's self whatever this
  is (window.js defineSelfMembers). The first version of this branch had
  it define the receiver's own property, before 27, when the receiver
  inherits from the window; Copilot's review on #96 noted that jsdom's
  setter called that way (`Object.getOwnPropertyDescriptor(window,
  'self').set.call(Object.create(window), 7)`) replaces the window's self.
  Measured on 21.1.2 and 26.1.0, with and without runScripts: explicit
  calls (on a derived object, on an object further down the chain)
  replace the window's self in both; `Object.create(window).self = 7` and
  `Reflect.set(window, 'self', 9, {})` give the receiver its own data
  property with runScripts (the VM context's global, not the setter) and
  replace the window's self without. A setter cannot tell such an
  assignment from a call, so warpdom's window (not a VM global) matches
  jsdom's window made without runScripts; warpdom's global in Jest and
  Vitest's VM pools is a VM global and matches it with runScripts.
- From 27 the viewport setters and status's getter and setter are made per
  window and act on it whatever this is (window-features.js
  defineWindowAccessors).
- The lazy members' setters give an object that inherits from the window
  its own property (writable, enumerable, configurable) and leave the
  window's (internal.js lazyDataSetter, assignThrough). Copilot's review
  of 4cc1bc8 on #96: they defined that property whatever the receiver
  already had. Now they follow OrdinarySet's receiver step, as the data
  property does (`super.Image = 7` from a method of an object inheriting
  from the window, called on the receiver; black box, jsdom 20.0.3,
  26.1.0, 30.1.3, matched cold and materialized): an own writable data
  property gets the value and keeps its flags (also non-configurable), a
  read-only or accessor own property or a new property on a
  non-extensible receiver throws a TypeError, without calling the own
  setter.
- The viewport loops (window-features.js setupWindowData,
  defineWindowAccessors) iterate the table's own keys: with an enumerable
  Object.prototype key (`Object.prototype.extra = 1`) for...in made 27+
  window creation throw ("Getter must be a function: 1") and gave earlier
  windows an own extra member (Copilot's review of 4cc1bc8 on #96).
- Jest and Vitest's VM pools: no code change. The global's setters already
  replace the global's member whatever this is, as jsdom's; an assignment
  through an object that inherits from the global never reaches them, as
  warpdom's global is a contextified VM global (V8 gives the derived
  object its own property), which matches jsdom up to 26. Vitest's forks
  and threads pools match jsdom too (Node's global with Vitest-style
  copies).

Left as they are:
- jsdom 21 to 26 windows made with runScripts, outside a test environment
  (warpdom's createWindow): `Object.create(window).self = 7` gives the
  derived object its own self in jsdom, and replaces the window's self in
  warpdom (see above; matching both it and the setter's explicit calls
  needs a window that is a VM context's global).
- From jsdom 27, in Jest and Vitest's VM pools, `Object.create(window).self
  = 7` (also parent, status, the viewport members) replaces jsdom's global
  member; warpdom's contextified global gives the derived object its own.
  Matching it needs a global that is not contextified (node:vm
  DONT_CONTEXTIFY; jsdom 27's VM context is the window itself), which may
  also cover the getter-only assignment difference listed under #87
  (performance: 27+ throw). A follow-up, not small.
- Lazy members, a failed assignment through a receiver (read-only or
  accessor own property, non-extensible receiver) while the member is
  still made on first read: a setter cannot return false, so it throws a
  TypeError, as strict code does with the data property; sloppy code
  silently ignores it and Reflect.set returns false once the member is
  materialized (and in jsdom), and both get the TypeError while it is
  cold. Matching that needs the members to be data properties from the
  start. Test files are ES modules (strict), and the case needs a
  read-only or accessor own property on an object inheriting from the
  window, reached through super or Reflect.set.
- jsdom 20 windows with runScripts let a derived object have its own self
  (getter only); warpdom's 20 profile throws in strict code, as a jsdom 20
  window without runScripts does.
- parent, frames, length, external, origin, event, the bars and screen are
  Window.prototype members in warpdom (see #87's notes): an assignment
  through a derived object gives it its own property where warpdom has a
  setter (external, origin, event; jsdom 27+ replaces the window's) and
  throws in strict code where it has none (jsdom 21 to 26 with runScripts
  give the derived object its own).

Tests: window-features.test.js (receiver cases for Image,
MutationObserver, console and webkitURL, cold and materialized, parity on
jsdom 20, 26, 30; window creation on 26.1.0 and 30.1.3 with
Object.prototype.extra; parity on jsdom 20, 22, 26, 27, 30:
assignments through a derived object for self, name, status, the viewport
members and the lazy members, assigned while still made on first read,
the setters called on another object and on a derived object, status's
getter on another object; self's derived assignment on 22 and 26 against
windows made without runScripts; per-profile results at 20.0.3, 21.0.0,
26.1.0, 27.0.0, 30.1.3), jest-environment.test.js (20.0.3, 26.1.0,
30.1.3: derived assignments to self, parent, innerWidth, status, name,
Image, MutationObserver, and the global's setters called on another
object; expectations measured on jsdom's VM context), fixtures/vitest-viewport
(derived assignments in every pool, with warpdom and real jsdom).

Bench (Node 22.17.1, bench:load, two runs each, main -> branch): cold load
23.1/23.0 -> 22.8/23.1 ms, first window 1.96/1.98 -> 2.00/2.00 ms, next
windows 0.193/0.197 -> 0.197/0.199 ms (the 13 viewport setters and
status's accessor are made per window on 27+ profiles); within noise.

## 2026-10-21: road to 1.0, stability and security policy (branch docs/road-to-1.0)

Two maintainers declined adoption PRs because warpdom is pre-1.0 and has
little traction yet, so 1.0 gets a public, checkable definition:

- [docs/road-to-1.0.md](docs/road-to-1.0.md): what 1.0 promises (jsdom's
  results, no breaking upgrades within 1.x, compare and migrate to check
  and switch back), the public API the promise covers, and 7 criteria with
  how each is checked and its status. Mapping to the milestones: criteria
  1-4 are M1's exit (API superset test with KNOWN limited to documented
  differences, parity issues closed or documented, the corpus check on 25+
  suites, WPT gaps with issues); 5-7 are M6's release and security parts
  (public API frozen and typed, 3 minor releases and 6 weeks without a
  breaking change, docs complete). Adoption outside the corpus (M4) is a
  goal after 1.0, not a criterion (decided by Sonu 2026-10-21: maintainers
  wait for 1.0, so 1.0 must not wait for them). M2, M3 and M5 do not block 1.0; after 1.0, M3
  (modern APIs on by default) is a major release unless it stays opt-in or
  limited to new jsdom profiles.
- [docs/stability.md](docs/stability.md): 0.x vs semver from 1.0, what is
  and is not breaking (fixes toward jsdom's results are not; they are
  listed in the release notes with the corpus check), jsdom 20.0.3 to
  NEWEST_MODELED_JSDOM with the warning and upstream watch, Node 22.12+
  (CI 22.22 and 24), Vitest 2+ and Jest 27+, the deprecation process.
- [SECURITY.md](SECURITY.md): private reports through GitHub security
  advisories; fixes for the latest minor only. Private vulnerability
  reporting is enabled in the repository settings (since 2026-10-21).
- README: the status line links both docs; "warpdom models jsdom 20.0.3
  to 30.1.2" corrected to 30.1.3 (NEWEST_MODELED_JSDOM).

Status on 2026-10-21: met 3 (corpus check for 0.1.7); 5 and 7 nearly
(typed except the Vitest `url` option, missing from WarpdomVitestOptions;
setXPathLoader only in its type); not met 1 and 2 (KNOWN had 5 entries
under #70 and #71, none after fix/parity-70-71; open parity issues #51, #70, #71, #76, #84, #90, #97,
#98 and the audit #17), 4 (WPT run of 2026-10-19: html/semantics behind,
#51; domparsing 341 vs 342 subtests, no issue yet) and 6 (0.1.7 changed a
default). Proposed numbers to confirm on the PR: 25 suites, 3 releases
and 6 weeks, 4 weeks to model a new jsdom, deprecations kept 2 minor
releases and 3 months, security answer within 7 days.

## 2026-10-22: form and CSS rule shapes per jsdom version (branch fix/parity-70-71, #70, #71)

Black box (property descriptors, prototype chains, behavior) on jsdom
20.0.3, 21.1.2, 22.0.0, 22.1.0, 23.2.0, 24.0.0, 24.1.0, 24.1.3, 25.0.1,
26.0.0, 26.1.0, 27.0.0, 27.1.0, 27.2.0, 27.4.0, 28.0.0, 28.1.0, 29.1.1 and
30.1.3. The API superset test's KNOWN list is now empty: every walked
path jsdom has, warpdom has with the same kind, place and parent.

- **#70, forms.** HTMLFormControlsCollection, HTMLOptionsCollection and
  RadioNodeList have their own @@iterator in every version (jsdom: each
  Array.prototype.values; warpdom: the same function as HTMLCollection's
  and NodeList's). A form is iterable from 26.1.0, with form[i]
  (compat.formIndexed; 26.0.0 has neither); the form's descriptors are a
  variant. autofocus is an own member of HTMLButtonElement,
  HTMLInputElement, HTMLSelectElement and HTMLTextAreaElement, inputMode of
  HTMLInputElement and HTMLTextAreaElement, in every version; jsdom has
  neither on HTMLElement (warpdom keeps HTMLElement's for other elements)
  and reflects inputMode as written (input.inputMode is 'NUMERIC' for
  inputmode="NUMERIC"), so the own inputMode does too.
- **#70, CSS (29+).** CSSSupportsRule.matches: jsdom's evaluation,
  measured on 24 conditions: selector() false, custom properties false,
  !important accepted, a bare declaration false (CSS.supports differs on
  those; css.js supportsRuleMatches). CSSKeyframesRule's @@iterator is
  Array.prototype.values (keyframes are indexed properties).
  CSSStyleProperties already had its own @@iterator.
- **#71, CSS rules before 29 (compat.cssomShape).** The shape follows the
  CSSOM library each jsdom installs: before 27.1.0 cssom 0.5 and
  rrweb-cssom 0.6 (to 24.0.x), 0.7 (24.1.0 to 25.x), 0.8 (26.0.0 to
  27.0.x); 27.1.0 to 28.x @acemir/cssom. Before 27.1.0: CSSStyleRule
  extends CSSRule (no cssRules, insertRule); each rule interface's
  prototype has parentRule and parentStyleSheet (null), type and, for
  @media, @supports, @container and @layer blocks, cssRules ([]) as
  writable data properties, cssText an accessor; CSSConditionRule's
  conditionText and cssText are data (''); each rule has its own
  parentRule, parentStyleSheet, cssRules and (@supports) conditionText,
  as jsdom's do (set when the rule is made: only in those profiles, a
  WeakSet lookup per rule otherwise); deleting a rule resets its
  parentRule but keeps its parentStyleSheet; a style sheet has its own
  parentStyleSheet and CSSStyleSheet.prototype a data one and toString()
  (each rule's text and a line break). CSSStyleRule.parse(text) and the
  style rule cssText setter take the selector before the last complete
  block and every block's declarations (parse('garbage') has the empty
  selector and cssText ''); @import's cssText setter and @media's and
  @container's conditionText setters reparse. 27.1.0 to 28: type a
  read-only data property and cssText a getter on each rule interface
  (types: @container 17, @layer block 18, statements and @scope 0),
  CSSRule's constants and cssRule ('') on its prototype,
  CSSImportRule.prototype.parse (a function named value that reparses the
  rule), CSSKeyframesRule's own @@iterator and CSSStyleSheet toString().
  CSSRule's constants: UNKNOWN_RULE, DOCUMENT_RULE, VIEWPORT_RULE and
  REGION_STYLE_RULE before 29, CONTAINER_RULE and STARTING_STYLE_RULE from
  24.1.0, LAYER_BLOCK_RULE from 26.0.0 (as warpdom's other constants:
  read-only; jsdom's statics are writable). Descriptors per variant
  (window.js iface.variant/adjust), the parent per profile
  (iface.parentFor) and statics as a function of the compat object.
  Not modeled: jsdom before 29 serializes rules differently and cannot
  parse @container or @layer before 24.1/26.0; parse() on
  CSSNamespaceRule and CSSCounterStyleRule (27.1.0 to 28, not on jsdom's
  window); 26's CSSLayerBlockRule.layerNameText; old jsdom's rule.style
  being cssom's declaration object (color null when not set).
- Cost: none per node; sheet parsing 2,000 rules and window creation the
  same as main within noise (Node 22.23.3).

## 2026-10-24: style rules in document order before jsdom 28.1 (branch fix/document-order-cascade, #121)

Black box, on clean installs (one jsdom release per directory; see #138
for why the shared installs are not reliable for 27.1 to 28.1), 20.0.0 to
30.1.3:
- Before 28.1.0 (20.0.0 to 28.0.0) getComputedStyle applies the page's
  style rules in document order: specificity counts for nothing (`.a.b >
  td { color: red } td { color: blue }` gives blue; from 28.1.0 red), and
  so does !important in a rule (`td { color: blue !important } .a.b > td {
  color: red }` gives red; the style attribute's color wins over a rule's
  !important one). The boundary is 28.0.0/28.1.0, not 27.4/28.0.
- The style attribute wins over all rules, its own !important or not.
- The user agent sheet is under every rule: `* { display: inline }` makes
  a div inline, and any display rule shows an element with the hidden
  attribute (`div { display: block }`). From 28.1.0 the user agent rules
  cascade with the page's by specificity (#136, not modeled).
- Rules in `@media screen` apply at their place in the order; `@media all`
  and an empty list do not apply before 29.0.0 (warpdom applied them from
  27); @supports and @layer never.
- Shorthands and longhands, and the pending longhands of a var()
  shorthand (#118), meet by order like everything else: the later
  declaration wins (`.a.b > td { padding: 1px } td { padding-top: 2px }`
  gives 2px, the reverse 1px; `.a.b > td { padding-bottom: 7px } td {
  padding: var(--p) }` leaves padding-bottom pending, '').
- Ties: same as in later releases (the later rule).
- The sheets in document.styleSheets order, which before 30.1.2 (20.0.0
  to 30.0.1) is the order the sheets were created in, not tree order: a
  `<style>` inserted before another, or one whose text changes (even to the
  same text, or a text node appended), comes last; moving one (remove and
  insert) too; insertRule and the media attribute do not. That also
  decides ties in 28.1 to 30.0.1. `<link rel=stylesheet>` sheets (with
  resources: 'usable') come in when loaded, after the style elements, before
  30.1.2; warpdom loads none. No release has adoptedStyleSheets.

Implemented as compat.documentOrder (before 28.1.0: the rule index is
sorted by order alone and every rule declaration is normal; the hidden
attribute's display: none comes with the user agent sheet, under the
rules) and compat.sheetsByCreation (before 30.1.2: internal.js stamps a
style element when it is inserted into a document and when a text child
is inserted, removed or its data set, to the same data too, but not for a
comment or an element child; documentStyleSheets sorts by that). In every
release those make a new sheet from the element's text, without the old
sheet's CSSOM edits (a moved style element too, which warpdom kept
before; review on #139). The 'latest'
mode of compat.pendingByOrder is gone (document order covers it), and
mediaApplies applies all/empty lists from 29. The newer profiles' hot path
is unchanged: one tag test per inserted element and per child change of a
parent.

Measurement matrix (145 cases x 18 releases, scratchpad m121): 579
case-release differences fixed, none added; differences left are #136,
#137, #113's in-order block model and older pre-existing ones.

## 2026-10-24: each jsdom alias loads its own cssstyle (branch fix/jsdom-alias-cssstyle, #138)

- Problem: jsdom 27.1.0 to 28.1.0 parse style sheets with @acemir/cssom,
  which requires cssstyle without declaring it. In the devDependency tree
  one @acemir/cssom was hoisted to the root and resolved the root cssstyle
  (4.6.0, for jsdom23/24/26), so jsdom27 (27.4.0) and jsdom28 (28.1.0)
  loaded two cssstyles: their own for the style attribute and 4.6.0 for
  sheets. A single-jsdom install loads one: 5.3.7 for 27.1.x to 28.0.x,
  6.2.0 for 28.1.0 (checked through require.cache after a window parses a
  sheet, scratchpad/jsdoms-clean). The shared scratch install (jsdoms,
  cssstyle 2.3.0 at the root) was worse: sheets dropped var() and CSS-wide
  keyword declarations for 27.1 to 28.1.
- Fix: a root devDependency "@acemir/cssom":
  "file:test/fixtures/acemir-cssom-slot" (an empty private package) holds
  the root slot, so npm nests the real @acemir/cssom under jsdom27 and
  jsdom28, where it resolves that jsdom's cssstyle exactly as jsdom does.
  Chosen over npm overrides (an override replaces a version on an existing
  edge; @acemir/cssom has no cssstyle edge to override, and one shared copy
  serves both aliases), nested per-version installs (an extra install step
  and cache in CI, imports by path in the tests) and a resolution shim (one
  module instance is shared by both aliases, so a shim cannot give each its
  own cssstyle). No CI change: npm ci installs the link. The guard test
  (jsdom-api-superset.test.js) checks in a process per alias that only the
  alias's own cssstyle is loaded once a sheet is parsed.
- Re-run: one parity test changed result, "shorthands with var(), per
  version (jsdom 28)": jsdom 28.1.0 with its own cssstyle gives padding 1px
  for .i { padding: 1px !important } .j { padding: var(--p) !important }.
  Black box (clean installs of 26.1.0 to 30.1.3): from 27.1.0 to 29.1.1 a
  declaration with var() in a style rule loses its !important (rule
  cssText "padding: var(--p);", priority ''), custom properties keep it;
  the cascade shows it from 28.1.0 (before, rules apply in document order,
  #139). warpdom: compat.varDropsImportant (28.1.0 to 29.1.1) makes such
  declarations normal in the rule index; it replaces the two jsdom 29
  special cases ("an !important shorthand with var() does not override
  another !important one"). Checked on 12 cascade cases on 27.4.0, 28.0.0,
  28.1.0, 29.0.0, 29.1.1 and 30.1.3.
- The parity scenarios for 27 and 28 were also run against clean installs
  of 27.0.1, 27.1.0, 27.2.0, 27.3.0, 27.4.0, 28.0.0 and 28.1.0 with each
  release's own profile: 28.0.0 still lets tests write to computed styles
  (28.1.0 throws); compat.mutableComputedStyle is now before 28.1.0 (was
  before 28). The document-order boundary of #139 (28.1.0) and the
  parity scenarios of #116, #118 and #132 pass on those clean installs.
- Not modeled (#141): the rule cssText and getPropertyPriority()
  of var() declarations from 27.1.0 to 29.1.1, and the style attribute's
  (from 27.0.0 a var() declaration loses !important there too; border:
  var(--b) !important is dropped to 28.1.0). Done: see below.

## 2026-10-26: var() with !important in declarations (branch fix/141-var-important-serialization, #141)

- Black box on the aliases (20.0.3 to 30.1.3, each with its own
  cssstyle), boundaries inside 27 from #141's single-jsdom installs:
  - 27.0.0 to 29.1.1: a declaration with var() (not a custom property)
    loses its !important in the style attribute, cssText and setProperty
    (cssText without it, getPropertyPriority ''); style sheets from 27.1.0
    (rule cssText, insertRule, rule.style setters). In the attribute it
    still keeps later normal declarations of the property out (color:
    var(--c) !important; color: red is color: var(--c)); in a sheet it is
    a normal declaration (color: red wins).
  - 28.1.0 to 29.1.1, cascade: the attribute's color: var(--c, blue)
    !important loses to a rule's color: red !important; a pending longhand
    of padding: var(--p) !important still wins over .r { padding-top: 3px
    !important } (by order, as the latest), not over .r { padding: 3px
    !important }; border and its sides count as different shorthands.
  - 27.0.0 to 28.1.0: in the attribute and cssText, border: var(--b) (any
    value with var()) leaves the whole block empty, border-top and the
    other sides with var() are dropped; setProperty and sheets keep them;
    border-width, -style and -color with var() declare pending longhands.
  - cssstyle 4.6.0 (jsdom 23.2.0, 24.1.3, 26.1.0): a custom property loses
    its !important in the attribute, cssText and setProperty, not in rule
    styles; 4.1.0 (jsdom 25.0.1) keeps it; 4.2 to 4.5 not measured.
- warpdom: compat.varDropsImportant ('declarations' 27.0.x, 'all' 27.1.0
  to 29.1.1), compat.customDropsImportant, compat.borderVarDrops, carried
  on the style surface (setValidationMode now takes the compat object);
  css.js parseInto drops the !important (masked in the attribute),
  cascade.js no longer drops it itself and lets a masked pending inline
  longhand meet the rules' winner by order.
- Diff harness (warpdom before/after on 1.27M values: setProperty, the
  attribute and a rule for every property with 19 values, normal and
  !important, plus computed values, on all 12 aliases): 25,331 changed,
  each checked against jsdom: 25,273 now match, 56 still differ (both
  before and after), 2 regressed (computed, "border-width: var(--w)
  !important !important" in 27.4.0 and 28.1.0: a doubled !important jsdom
  drops, warpdom keeps; pending now). Every other value unchanged.
- Not modeled: in style sheets (27.0.0 to 30.1.3) the last declaration of
  a property wins whatever its importance (color: red !important; color:
  blue is blue); a longhand after a var() shorthand replaces it in a sheet
  and with cssstyle 4.x; shorthands set every longhand (length 5 for
  padding: 2px) from 27; VAR(--c) (uppercase) declares nothing from 27;
  before 26 (cssstyle 2.3 to 4.1) style sheets keep var() declarations
  warpdom drops; in the attribute an !important var() declaration does not
  replace an earlier !important one (27 to 30); from 29 a normal pending
  inline longhand against !important rules.

- Review fixes (#154): a declaration with a priority token left over
  (color: var(--c) !important !important, var(--c) !, var(--c) !important
  !foo, outside quotes and functions) is dropped from the style attribute,
  an element's cssText and a rule's cssText, as jsdom 27.4.0 to 30.1.3 do
  (the 2 regressions above now match). After a style write the cascade
  parses the text the style wrote (jsdom computes from it: background:
  url(a.png) center loses its position in 27 to 29) without dropping
  border declarations with var(), and keeps the masked declarations from
  the style object (css.js writtenDeclarations; jsdom 27 to 30:
  style.setProperty('border', 'var(--b)') after style.color keeps the
  color, an opacity write keeps padding: var(--p) !important masked).
  setValidationMode looks the variant surface up before building it
  (152 ns a call, was 236). Set directly to the text the style last wrote,
  the style attribute is not parsed again (jsdom 27.4.0 and 28.1.0 keep
  both declarations of style.color = 'red' and style.setProperty('border',
  'var(--b)')); any other text is parsed and clears that marker
  (es.styleWritten; resetWindow clears it too).

## 2026-10-26: box shorthands in document order, !important by order (branch fix/122-var-shorthand-cascade, #122)

Stacked on fix/141-var-important-serialization (both change cascade.js's
rule index and cascade()).

- Re-measured with each jsdom alias loading its own cssstyle (#138):
  27.4.0 gives '' for both of the issue's rows (as warpdom did; the
  issue's 8px predates #138). The gap is 28.1.0 to 30.1.2.
- Black box: every order, importance and specificity of padding-bottom:
  7px, padding: 8px and padding: var(--p) (three rules and pairs, 360
  cases, on a td and on a span) on all 12 aliases. jsdom 28.1.0 to
  30.1.2 behave as if the matching declarations were applied in document
  order to one declaration block with setProperty, each name only when
  it wins over the declaration that set it last; an emulation using the
  aliases' own declaration blocks reproduced all 360 cases on 28.1.0,
  29.1.1 and 30.1.2. The block's own rules (measured with setProperty):
  a shorthand sets its longhands and itself, a normal one leaving an
  !important longhand; with var() it empties its longhands; a longhand
  set after it removes the shorthand; before 30 an !important longhand
  set over an !important shorthand loses its !important.
- From 28.1.0 (to 30.1.3) the later of two !important declarations wins
  whatever their specificity (.d.d p { color: red !important } p {
  color: blue !important } is blue); 30.1.3 is otherwise the existing
  model.
- warpdom: lists.important sorted by order; cascade.js cascadeInOrder for
  margin, padding and their longhands when compat.pendingByOrder is
  'all' (28.1.0 to 30.1.2), the style attribute last; a new
  compat.longhandLosesImportant (before 30). Matrix: 28.1.0 111, 29.1.1
  111, 30.1.2 141, 30.1.3 62 mismatches of 360 to 0 (all aliases 0).
  Random rule sets with a style attribute (695 cases, padding and
  margin): 28.1.0 74 to 36, 30.1.2 89 to 38, 30.1.3 57 to 46; every
  remaining one has a rule with two declarations (the style sheet parse,
  #141's follow-up). Diff harness: 108 of 1.27M values changed, all now
  as jsdom. The emulation scans all of the family's matching
  declarations: getComputedStyle of margin and padding on a synthetic
  page of 600 margin/padding rules took 1.9x as long on 28.1 to 30.1.2
  profiles (30.1.3 unchanged).
- Not modeled: the other shorthand families (border, font, background,
  flex) still use the specificity model with pendingByOrder.
- Review fix (#155): computed margin and padding (the shorthands) come
  from the same block in 28.1.0: the block keeps the shorthand while it
  holds it (cascaded(element, 'padding')), and the shorthand reads ''
  when the block's longhands differ in importance (.d.d td { padding:
  var(--p) } td { padding: 8px } gives 8px, was ''). The matrix reads the
  shorthand from 28 (360 cases plus 6 margin ones, 0 mismatches on 28,
  29 and 30.1.3); before 28 the shorthand still differs in 57 (27.4.0)
  and 67 (26.1.0) of the 360 cases (not modeled, #157).

## 2026-10-26: lazy window members and receivers that are not the window (branch fix/98-lazy-setters, #98)

The setters of the members made on first read (interface objects, Image,
Option, Audio, console, webkitURL, HTMLDocument, WebSocket) handled only
the window and objects inheriting from it (isPrototypeOf): any other
receiver replaced the window's member while it was cold and got its own
property once materialized (`super.Image = 7` called on `{}`,
`Reflect.set(window, 'Image', 7, {})`), and isPrototypeOf called a
proxy's getPrototypeOf trap (a throwing trap failed cold, not
materialized).

Black box (jsdom 20.0.3, 21.1.2, 22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.1.0,
27.4.0, 28.1.0, 29.1.1, 30.1.3 with runScripts; the same cold and
materialized in every version, console enumerable before 27): a plain
object, or a proxy over an object derived from the window with a throwing
getPrototypeOf trap, gets its own data property (writable, enumerable,
configurable) and the window keeps its member; a primitive or frozen
receiver fails (TypeError in strict code, Reflect.set false); a proxy over
the window is an alias: assigning through it (or Reflect.set with it as
receiver) replaces the window's member with a data property with the
member's flags, and the trap is not called.

Now the setter, with a receiver other than the window, makes the window's
member first (as a read does; only while the window's property is still
that accessor) and then does OrdinarySet's receiver step without looking
at the receiver's prototypes (internal.js lazyDataSetter, assignThrough).
A proxy over the window then shows the data property, so it gets the value
through its defineProperty trap with `{ value }` as in jsdom. The first
version of this branch instead gave a receiver whose own property was the
window's lazy accessor (matched by setter) a data property with the
accessor's flags; Copilot's review on #153 noted two differences between
cold and materialized there: a proxy whose getOwnPropertyDescriptor trap
takes the descriptor and then reads target[name] (making the member)
returned the accessor while the window's was already a data property, a
TypeError cold (jsdom 20.0.3 to 30.1.3 and warpdom materialized: the
window's member replaced, traps getOwnPropertyDescriptor then
defineProperty with { value }); and a copy of the cold accessor on another
object passed the check, so `super.Image = 7` called on it replaced the
copy cold but failed (TypeError) once the window's member was made, where
the engine finds the copy's accessor and does not call the setter. Now
both are the same cold and materialized: the trap case matches jsdom, and
a copy of a member's descriptor taken before its first read (an accessor;
jsdom's copy is a writable data property and gets the value) fails
assignment (TypeError, the copy kept) through super, Reflect.set or the
copy itself. The setter cannot tell an assignment to the copy from one
through the window, and the latter fails once the member is made, so this
is the only behavior the same before and after the read. Making the
member costs nothing at window creation: interface setters are inlined in
window.js (bench:load: next windows 0.211 to 0.215 ms base, 0.211 to 0.215
ms head, alternating rounds). Tests: window-features.test.js "from other
receivers" (with the reentrant trap; jsdom 20, 26, 30; also run on 22, 25,
27, 28, 29) and "a copy of a member made on first read", cold and
materialized.

Left as they are (setters cannot return false): Reflect.set with a
primitive, frozen or other failing receiver throws a TypeError where jsdom
returns false (as before for derived receivers, #96).

## 2026-10-28: status

Releases: 0.1.8 (2026-10-24), 0.1.9 (10-25), 0.1.10 (10-26) and 0.1.11
(10-28), each published from CI with npm provenance and checked with a fresh
install. Every behavior change in them passed the corpus check (19 suites
plus Ant Design, Mantine, Excalidraw and wire-webapp) with no test changing
status apart from the documented differences.

Merged since 0.1.11 (for 0.1.12): #169 (the list cache and the cascade's
rule root no longer keep a closed window alive), #170 (callbacks invoked
directly, as jsdom does), #171 (docs: switching back to jsdom), #178
(migrate notes, `compare --baseline` on a migrated project), #182/#183
(CodeRabbit approves or requests changes).

Open pull requests: #176 (`resetWindow` releases frame windows), #177
(FormData iterators walk the live list), #180 (the user agent sheet by
specificity from jsdom 28.1), #186 (fast mode: globals a test file added
are removed before the next file), #188 (`color-scheme: dark` system colors
from jsdom 27, closes #51). Corpus: Ant Design moved its Jest config to
`.jest.ts` on 2026-10-28; dom-api-tracer#8 makes the harness follow the
rename, and the open pull requests' Ant Design results come from that
branch.

1.0 criteria: [docs/road-to-1.0.md](docs/road-to-1.0.md) (updated today).
Criterion 1 is met (the API superset test's allowlist is empty). The
others wait on the open parity issues (mostly narrow version-specific CSS
differences), two more suites in the corpus check (23 of 25), a fresh
Web Platform Tests run, the Vitest `url` option's
type, `setXPathLoader` docs, and six weeks without a breaking change.

Next: the cascade issues that build on #180 (#137, #123, #147, #179), the
fast-mode follow-up for top-level code in test files (documented limit in
docs/fast-mode.md), and the adoption plan's n8n measurement (A6) on an idle
machine.

## 2026-10-30: status

**Merged 2026-10-29 and 10-30, for 0.1.12:**
- #176: `resetWindow` releases frame windows (#173).
- #177: FormData iterators walk the live list (#174).
- #180: the user agent sheet cascades by specificity from jsdom 28.1 (#136).
- #186: fast mode removes the globals a file added (#175).
- #188: `color-scheme: dark` system colors (#51).
- #190: `compare`/`migrate` edge cases (#185).
- #191: escaped `url()` with cssstyle 4.4 to 4.6 (#163).
- #195: `border: none` in jsdom 27 to 29 (#179).
- #197: the README's version details and differences move to
  docs/jsdom-versions.md and docs/differences.md.
- #198: shadow trees' style sheets and kept computed values (#137).
- #206: one index-property definition per frame insertion (#184).
- #194: npm keywords.

dom-api-tracer#9 and #12 follow wire-webapp's switch to npm, Just and
Node 26 `devEngines`.

**0.1.12 (#209)** is waiting on #210 (#196, the fast-mode reset on
Vitest 3.2). Its release corpus check, on all four corpora, is clean.

**Open pull requests:**
- #207: #145, collections.
- #210: #196.
- #211: #205 (iframes in shadow trees get a window from jsdom 30.1.0 and are
  never counted in `window.length`; `adopt()` now walks shadow trees, which
  also fixes #204).
- #212: #181, `compare` with file comments and `environmentMatchGlobs`.
- #215: CONTRIBUTING.md.

**Decisions:**
- **Touch lists are plain arrays and there is no `TouchList`** (#145),
  as in every jsdom. The browser-like `TouchList` changed results for tests
  written against jsdom: array methods, `Array.isArray`, snapshots and
  `toStrictEqual`. A browser-like `TouchList` belongs with the opt-in APIs
  (M2), off by default.
- **Review stop rule:** after about three review rounds, the remaining
  marginal items are filed as one issue.
- **Code review:** the maintainer no longer reviews diffs. Copilot and
  CodeRabbit reviews, parity tests against real jsdom, corpus runs for
  behavior changes and benchmarks for hot paths are the bar.
- **Benchmark noise:** "first window" on CI runners lands at two speed
  levels. A single run over 5% (#207's +12.9%, #198's +15.2%) needs a rerun
  and a local check before it is treated as a regression.

**Contributors:** issues are labeled "good first issue" (#146, #203,
#213, #214) and "help wanted" (#9, #10, #12, #161, #202). CONTRIBUTING.md
(#215) explains black-box measurement and parity tests.

**Next:**
- In progress: #193 (the dark-scheme default text color) and #200
  (`migrate`: map warpdom comments to their projects).
- After those: #199 (computed colors), #202 (`:empty`), #192 and #201
  (fast-mode stubs), #208 (CSSOM leftovers).

## 2026-11-10: a unitless zero font size after keywords is 0px, jsdom 26 (branch fix/264-jsdom26-zero-font-size, #264 item 83, first part)

Black box, 26.1.0, setProperty and the style attribute: when font's size
is a unitless zero (0, 0., .0, -0, +0, 0e0) with only keywords before it
(normal, a style, a weight keyword, small-caps, a stretch) and no slash
after it, jsdom 26 reads it as 0px and sets the longhands from it
(`0 Arial` is `0px Arial`, font-size 0px; `BOLD 0 SERIF` is `bold 0px
serif`; `0` alone is `0px`). warpdom kept `0` and set no longhands
(parseFont read it as a weight and then failed at the family).
jsdom26ZeroSize writes that zero as 0px before the family check. Left
as they are: leading zeros (`00 Arial`, invalid there), and a size after
the zero before the first comma (`0 larger`, `0 Arial Large`).

Left in item 83: a number before the size. jsdom 26 gives it to
font-variant, font-weight and line-height alike, and the first word a
longhand takes wins (`0 12px Arial` is `0 12px Arial` with variant,
weight and line height 0; `bold 0 12px` keeps bold and reads `0 bold
12px`; `400 0 Arial` is `400 0px Arial`), a zero before a slash (`0/1.5
Arial` is `0 0px / 1.5 Arial`), and the size-keyword cases (`0 Large,
Arial`, `.0 Arial Large`). Measured while writing the test, filed as
item 97: font sets font-variant to normal in jsdom 26 to 30.1.3 (warpdom
leaves it ''), and 27 to 30.1.3 reject `small-caps` in font (warpdom
drops the word and keeps the rest); 26 keeps it (item 77).

## 2026-11-09: a family given twice in font, jsdom 27 and later (branch fix/264-font-repeated-family, #264 item 86)

Black box, 27.4.0 to 30.1.3 (27 and 28 measured now too): font leaves out
a family given twice after its first, comparing them as written (`12px
A,B,A` is `12px A, B`, its font-family `A, B`; `"A"` and `A`, `a` and
`A`, `serif` and `SERIF` differ; `Open Sans` and `Open  Sans`, both
`"Open Sans"`, do not). font-family keeps the repeat (`A, B, A`). warpdom
kept it in font too. onceFamilies wraps quotedFamilies for font. Bench
(5 interleaved runs, medians, ns per spec font and font-family write):
185 -> 184. Left: jsdom 26 rejects a list with a repeated name in both
properties (`font-family: A, A` is `""`; with #302's family parser).
The long-family-list timing test matches the shorter font now.

## 2026-11-10: a unitless zero written other than 0 is no length, jsdom 27 to 29 (branch fix/264-jsdom27-zero-spelling, #264 item 91, first part)

Black box, 27.4.0, 28.1.0 and 29.1.1, setProperty: a unitless zero is
a length only when it is written 0. 00, .0, 0., -0, +0, 0.0, 0e0, 0e-1
make width, height, margin, padding, top, font-size, flex-basis, the
border widths, border and its sides, flex's basis (1 1 0.0) and
background-position invalid. jsdom 30 reads them as 0px, and warpdom did
the same in every profile (border: 0e0 solid was 0 solid in 27 to 29).
Where the zero is a number (line-height, opacity, flex-grow: flex: 0.0)
or the value is kept as written (translate, outline, the logical
borders), it stays. zeroAsLength finds the first case without a list of
properties: the value reads the same with the zero written 0 and 0px.
Values with a function or a string are left out. This replaces the #297
review's placeholder test (border: 0e0 solid read 0 solid in 27 to 29).

Cost: declaredValue runs it on a cache miss in the jsdom 27 to 29
profiles, for a value whose text has 00, 0., .0, 0e, -0 or +0.
setProperty of 200,000 new width and margin values, many of them ending
in 00px (node 22.17.1, 5 interleaved runs, medians): 240.3 ms on main,
246.5 ms here (+2.6%, near noise; a check on every value with a 0 in
it was +12%, 256.0 to 288.6 ms).

Review of #309: each zero is probed on its own (flex: 0.0 1 0.0 has a
number and a length), and jsdom 27 to 29 reject any flex of two numbers
and a unitless zero basis, plain 0 included: flex: 1 1 0, 0 1 0 and 2 2 0
are invalid there (26 and 30 read 1 1 0px; flex: 1 0 stays). flexZeroBasis
checks that before the probe.

Left in item 91: jsdom 25 rejects an exponent in these values (0e0px
and 1e0px too) and border: 0.0 solid. In jsdom 29, the style attribute
and cssText throw a TypeError for border: 0e0 solid (and 0.0 solid);
warpdom drops it, as setProperty does. Also measured: rotate: 0.0 (and
0e0, 00) is invalid in jsdom 27 (warpdom keeps it), and z-index: 00 is
kept as 00 (warpdom drops it).

## 2026-11-10: calc() of numbers in flex-grow and flex-shrink, jsdom 26 (branch fix/264-jsdom26-flex-calc, #264 item 71)

Black box, 26.1.0, setProperty and the style attribute: jsdom 26
evaluates a calc(), min(), max() or clamp() at the start of flex-grow
and flex-shrink: calc(2 * 3) is calc(6), min(1, 2) calc(1), calc(10 / 3)
calc(3.33333) (6 significant digits), calc(1 / 0) calc(infinity),
calc(0 / 0) calc(NaN), calc(2 * pi) calc(6.28319). What follows the
function goes inside the calc() as written (calc(1) bold is calc(1
bold), calc(1)x calc(1x)), and a function left open at the end is closed
through setProperty (calc(1 + 1 is calc(2); the style attribute drops
it). warpdom kept all of them as written. jsdom26NumberMath evaluates
numbers only (+ and - with whitespace around them, * and /, parentheses,
e, pi, infinity, NaN) and leaves anything else as written.

Left in item 71 (rare in tests, measured while writing the test): jsdom
26 evaluates more than that, through a full math library. abs(),
round(), sign(), sqrt(), pow(), sin() and mod() are evaluated. Units are
reduced (calc(1px + 1px) is calc(2px), calc(1px + 1em) calc(1em + 1px)).
Every function in the value is evaluated (calc(1) calc(2) is calc(1 2),
calc(a) calc(1 + 1) is calc(a) 2), and some inputs read oddly: calc(1+ 2)
is calc(3), calc(1 2 + 3) is calc(5), and calc(2) calc(1px + 2) is
calc(2 * calc(1px + 2)). setProperty('flex-shrink', 'calc(1 + 1px) x')
throws in jsdom 26.

## 2026-11-10: family strings in double quotes, escapes dropped, jsdom 26 (branch fix/264-jsdom26-family-escaped-newline, #264 item 92)

Black box, 26.1.0, font-family and font, setProperty and the style
attribute: jsdom 26 writes a family string again in double quotes, each
escape's backslash dropped and the character after it kept, a quote or
backslash in the name escaped: 'Open Sans', serif is "Open Sans", serif;
"A\<LF>B" is "A<LF>B"; "A\41 B" is "A41 B" (no hex escapes); 'A"B' is
"A\"B"; "A\\B" stays "A\\B". warpdom kept every string as written,
single quotes too (jsdom 25 and 27 to 30.1.3 already matched: 25 keeps
single quotes, 27 and later write double quotes). jsdom26String does it
in jsdom26Families, for a string that passes its checks.

Left in item 92: a line break that is not escaped. In font-family, "A<LF>B"
alone is "A B", and with another family after it the value is dropped. In
font, it is "A B" (12px "A<LF>B", serif). warpdom keeps the line break in
all of them, on main too.

## 2026-11-10: 1.0 triage of the open parity issues (branch docs/1-0-parity-triage)

Decision (2026-11-11, Sonu): 1.0 does not wait for jsdom 31. It models
jsdom 20.0.3 to 30.1.3; jsdom 31 (#269, 184 of 2,630 parity tests differ,
mostly var() in computed styles) is modeled after the 1.0 fixes land and
ships in 1.1, as the stability policy has a new jsdom version arrive in a
minor release.

Decision (2026-11-10, Sonu): for 1.0 criterion 2, each open parity issue
is fixed or listed in docs/differences.md item by item; fix what real
suites are likely to hit, document the narrow quirks of one version.
The 18 open issues (#97 to #265, about 150 items) were audited item by
item against differences.md and jsdom-versions.md; about 80 items were
neither fixed nor listed. Fixed in their own PRs: a zero next to a
function in box shorthands in jsdom 26 and 30 (#310; jsdom 25 is listed), the number patterns and hasVar() in
linear time (#311), and #306, #307 and #309 (#264 items 83, 71 and 91,
first parts). The rest is now in differences.md, grouped by area, and two
stale lines were corrected (uppercase units: jsdom 27 to 30 write `5PX`
as `5px`; jsdom 26's keyword lowercasing is matched since #289).

The one item likely to show up in real suites stays open as work, listed
in differences.md meanwhile: a longhand written after its shorthand
(React style objects such as `{ border, borderColor }`). jsdom 27 to 30
rewrite the shorthand (`border: 1px blue;`, `flex: 2 1 0%;`); warpdom
keeps both declarations. #313 (item 78's phase 2) models the reads
(the accessor and getPropertyValue); the attribute and cssText rewrite
stays listed.

## 2026-11-10: number patterns and hasVar() in linear time (branch fix/linear-number-patterns, #224 item 4, #264 item 7)

Found again in the 1.0 triage (untrusted HTML can reach both). The
number pattern `\d+\.?\d*` can split a run of digits in many ways, so a
long run that then fails to match backtracks quadratically: rgb() with
20,000 digits and a bad unit took 1,330 ms to set in the jsdom 30
profile (659 ms in 26), all in one regular expression. All 28 uses in
src/ now read `\d+(?:\.\d*)?`, which matches the same text in one way
(the capture groups are unchanged): 0.8 ms. hasVar() searched for var(
again after every comment, so 20,000 comments before a quoted
"var(--c)" took 75 ms; it now keeps the next var( until the scan passes
it, and stops when there is none: 15 ms. BG_LENGTH_3 (#224's other
pattern) is among the 28.

Ordinary values are unchanged: 40,000 rounds of setProperty for width,
color, margin and flex plus a computed width (node 22.17.1, 5
interleaved runs, medians): 357.5 ms on main, 358.1 ms here. A test
times the slow inputs: the digit runs under 150 ms each, and the comments
before var() under 3 times the same comments before a plain string (a
fixed limit failed in CI at 219 ms; on main the ratio is 10, here 1).

## 2026-11-10: a shorthand read after one of its longhands, phase 2 (branch fix/264-shorthand-reads-longhands, #264 item 78)

Phase 2 of the design under the #305 entry. Black box, 26.1.0 to 30.1.3,
the accessor and getPropertyValue after a shorthand then one of its
longhands (setProperty or the accessors):
- jsdom 27 and later read flex and border-width, -style and -color from
  the current longhands in both (flex: 1 1 0% then flex-grow: 2 is 2 1 0%;
  border-width: 1px then border-top-width: 2px is 2px 1px 1px), border
  and a border side as '' once a side's longhand follows, and font from
  its longhands in the accessor only (12px Arial then font-size: 14px:
  style.font 14px Arial, getPropertyValue 12px Arial).
- jsdom 26 (cssstyle 4.4 and later) recomposes flex, font, a border side
  and border (after border-width, -style or -color) in the accessor only.
- Not modeled (in docs/differences.md): border after border-color or
  border-width in 27 and later (jsdom keeps parts of it: 1px blue, 2px),
  and background (style.background reads blue after background: red and
  background-color: blue).

Review (#313): font-variant is part of font (font then font-variant:
small-caps reads small-caps 12px Arial, 26 to 30); a border side read
through border is '' once that side's longhand follows (27 and later;
the other sides keep their value); jsdom 26's border accessor reads
border-width, -style and -color over its own parts and ignores a side's
longhand after them; and a part before the shorthand keeps the shorthand
as written: a longhand written again in place keeps its position, so
order can't be told (jsdom 26: fontSize, font, fontSize reads 14px Arial
there; not modeled, as on main).

readShorthand does it for getPropertyValue and the accessors of these
shorthands only; cssText is unchanged (phase 3). A write of one of their
longhands (parseInto, setDeclaration) sets decls.later, so a block
without one reads as before without a scan. With the flag set, a read
scans the names after the shorthand, and a recomposed value is cached on
the identities of the declarations after it (a write stores a new
declaration object).

Cost (node 22.17.1, 5 interleaved runs, medians; scratchpad b78.mjs:
200 elements with width, color, margin, flex, border and font in the
style attribute, 3,000 rounds of 7 reads each: width, color,
getPropertyValue('margin'), flex, getPropertyValue('flex'), border,
font): no longhand after a shorthand 70.4 ms on main, 76.4 ms here
(+8%: the extra function on getPropertyValue and the shorthands'
accessors); flex-grow after flex on half of them 72.1 and 146.7 ms (those
reads recompose, about 60 ns each). After the #313 review (the cache
compares every declaration of the block, not only those after the
shorthand): 67.9 and 74.2 ms, and 72.2 and 179.2 ms. First tries were 10x (fromShorthand
on every read) and 3.5x (an entries scan allocating per read). Style
reads are not in bench:hot; the slowdown buys jsdom's values for a
shorthand that a later longhand changed. cold load 27.6 ms.

Second review (#313, Copilot): jsdom 26's border accessor was wrong in
456 of 630 write orders surveyed (border, then two or three of
border-width, -style and -color). jsdom 26 reads the parts written:
border's own words, each replaced by a sub-shorthand's value, a none
style left out (red, then border-width: medium and border-color:
currentcolor, is medium currentcolor); nothing left reads border as
written. With no border declared, the accessor reads the sub-shorthands
(border-width: thin is thin; on main too). Now 0 of 1,397 differ, apart
from two write-side gaps on main, left for later: borderStyle = 'none'
after another style clears the style in jsdom 26 (listed in
differences.md), and border: none removes earlier border declarations in
jsdom 26 (matched on main by 2026-11-14: border-color, border-top,
border-width or border-left-style before border: none give the same
text as jsdom 26, setter and cssText; #312 review). Cost (b78j26.mjs: b78 in the
jsdom 26 profile with border-color instead of border, so every border
read now composes): 151.5 to 159.2 ms (+5%), the price of a value where
'' was wrong; b78.mjs within noise (163.8 and 167.0 ms).

Third review (#313, CodeRabbit): flex and font read '' once a longhand
of theirs with var() follows them (jsdom 26 to 30, the accessor,
getPropertyValue and removeProperty; jsdom 26 removes the shorthand
there), and flex once a longhand of another priority follows (27 and
later: flex: 1 1 0% !important then flex-grow: 2). blockedRead does it on
a recomposed read; jsdom 26's getPropertyValue looks only when a var()
longhand was written (decls.laterVar), so other reads skip it. Cost
against the previous head (5 interleaved runs, medians): b78.mjs 179.7
and 175.4 ms, b78j26.mjs 165.5 and 170.1 ms (noise; a first version,
through the cache for every jsdom 26 getPropertyValue, was +16%). Not
modeled: what cssText keeps after such a write (phase 3), and jsdom 27
and later dropping a var() longhand after its shorthand in a style
attribute.

Review (#313, 2026-11-12; CodeRabbit outside the diff, Copilot's summary;
black box, jsdom 26.1.0 to 30.1.3): in jsdom 26 a font longhand written
before font is reset by the font write, so fontStyle = 'italic', font =
'12px Arial', then fontSize = '20px' reads 20px Arial (warpdom: 12px Arial)
and then fontSize = 'var(--g)' reads '' (warpdom: 12px Arial). readShorthand
no longer stops at such a longhand for jsdom 26's font, and composeFont reads
it from font. 27 to 30 and flex already matched. Test: four sequences added
to blockedReads (and flex's, which matched). Cost (node 22.17.1, 5
interleaved runs, medians, scratchpad bench313g.mjs, 100,000 elements):
font alone 108 to 65 ms and font then fontSize 400 to 359 ms (noise); the
fixed sequence 92 to 240 ms, as it now recomposes (it returned the stale
value before). Not modeled, for docs/differences.md with #312: a system
font (caption, icon, menu) then a longhand, and font read from longhands
alone with no font declared (jsdom 20 to 26 compose them; warpdom reads '').

## 2026-11-10: a unitless zero next to a function in a box shorthand, jsdom 26 and 30 (branch fix/zero-beside-function, 1.0 triage)

Found in the 1.0 triage of the open parity issues (common in real CSS:
margin: 0 calc(50% - 10px) centers a block). Black box, 26.1.0 and
30.1.3, setProperty and the style attribute: in margin, padding,
border-width, border-spacing and background-position, a unitless zero
next to a function is 0px, as it is alone (0 calc(50% - 10px) is 0px
calc(50% - 10px)); jsdom 30 also drops repeated sides of margin and
padding then (0 calc(10%) 0 is 0px calc(10%)). warpdom kept both as
written once the value had a function. zerosBesideFunctions does it in
serializeDeclared, for values with a function and no var(); only those
values pay for it.

Left, to be listed in docs/differences.md: calc() simplification inside
these values (calc(1px + 2%) is calc(2% + 1px), calc(1px + 2px)
calc(3px) in jsdom 26 and later, in a longhand too). jsdom 27 to 29
reject most such lists (1px calc(10%) 2px; #265 item 9). jsdom 23 to 25
write the zero as 0px too, but jsdom 20 and 22 keep it, and 22 and 23
share warpdom's mode.

## 2026-11-11: flex keeps the parts written before cssstyle 4.4 (branch fix/legacy-flex-parts, 1.0 triage)

Found while reviewing #314. Black box, jsdom 20.0.3 to 25.0.1 and
cssstyle 2.3.0 to 4.6.0 on their own: before cssstyle 4.4 (jsdom 20 to 22,
25 with cssstyle 4.1; Jest 29's jsdom 20) flex keeps the parts written. A
number first is the grow, second the shrink, a length anywhere the basis
(a later one replacing it; 0 written so is also 0px), at most three
parts, written grow shrink basis: flex: 1 is 1 with flex-shrink and
flex-basis '', 1 0 is 1 0 0px, 10px is 10px. none is 0 0 auto; auto alone
declares flex-basis: auto only, and style.flex then reads the longhands
declared, joined (auto); inherit and var() declare nothing; numbers
before 4.2 without exponent or trailing dot, from 4.2 with them but no
leading zero (#239). initial is 0 1 auto in jsdom 20 to 26. warpdom wrote
every part (1 1 0%), took 10px 1 as 1 1 1 and accepted foo and content.
Computed values follow (flex: 1 computes flex-shrink '').

legacyFlexValue (css.js) parses it; expand() re-reads the stored value by
the parts' places (shorthands.js legacyFlexLonghands, cached), so a part
not written has no longhand. Not modeled (differences.md): the places of
the parts after the first write (flex: 10px 1 reads 1 10px, its 1 the
shrink in jsdom), later longhand writes and removeProperty('flex'), which
leave jsdom's style.flex unchanged, and cssstyle 4.4 to 4.6 reading a
calc() first as the grow.

Test: css-profiles.test.js "flex keeps the parts written before cssstyle
4.4" (parity 20, 21, 22, 23, 25, 26: 38 values through the accessor and
the style attribute, longhands and computed values).

Cost (node 22.17.1, 5 interleaved runs, medians; scratchpad bench-fx.mjs:
200 elements, 300 rounds of a style attribute with flex and width, a flex
write and three flex reads): jsdom 20 profile 74.9 ms on main, 79.9 here
(+7%: flex: auto now declares flex-basis instead, which reindexes the
block, and one write in six is auto there); default profile 73.8 and
71.1 ms. A first version did not cache the expansion (+15%).

Review (#315, 2026-11-12; black box, jsdom 20.0.3, 22.1.0, 25.0.1 and
cssstyle 4.2.1 and 4.3.1 on their own): any whitespace separates the parts
(1\r2 and 1\f2 are 1 2) and a comma between them is invalid (1,2, 1 ,2);
from 4.2 an exponent basis is kept as written (1 1 1e1px, lowercase e, no +
and no leading zero; before 4.2 invalid); a grow written 0.0000001 is stored
as 1e-7 and stays the grow (expand() took it as the basis). Test: "flex
parts in cssstyle 4.2 and 4.3" and new values in the parity matrix. Cost
level (bench-fx.mjs medians, jsdom 20 77.1 to 77.6 ms, 26 76.1 to 74.3 ms).
After #314 merged (main merged in): a longhand before flex is removed
(cssText = 'flex-shrink: 3; flex: 1' is flex: 1), and flex: inherit, in
any case, declares nothing but removes flex and its longhands before 4.4
(black box, jsdom 20.0.3 to 25.0.1; a sheet keeps it as written), as font:
inherit does (legacyFlexInherit). Test: a cssText column in "flex keeps
the parts written before cssstyle 4.4". Cost against main with #314:
bench-fx.mjs jsdom 20 75.5 to 81.3 ms (+7.7%, the part-keeping above), 26
77.6 to 78.8 ms.
A number too large (flex: 1e309) is stored as Infinity in cssstyle 4.2
and 4.3 and stays the grow or shrink (black box, 4.2.1 and 4.3.1; both
reject the word Infinity itself, and 4.1 rejects 1e309), so the stored
parts' pattern accepts Infinity and -Infinity (#315 review).
Second #315 review (black box, jsdom 20.0.3 and cssstyle 4.1.0, 4.2.1
and 4.3.1 on their own): flex takes any number of parts, a later basis
replacing the earlier one (1 1 10px 20px is 1 1 20px, 10px 20px 30px
40px is 40px, a 0 anywhere the basis 0px) and a number third or later
invalid (1 1 10px 2), where warpdom rejected a fourth part; and flex:
auto changes a basis declared before it in place and drops !important
(flex-basis: 10px; color: red; flex: auto is flex-basis: auto; color:
red; cssText, the style attribute and setProperty with 'important').
Cost level (bench-fx.mjs, 5 interleaved runs, medians, node 22.17.1:
jsdom 20 85.7 to 85.9 ms, 26 82.1 to 82.3 ms). Found while probing, on
main and not from this branch: a flex with the basis first (10px 1 2)
reads 1 1 2 in every profile from jsdom 26 (jsdom 26 reads 1 2 10px, 27
to 30 reject it); filed as #317. Third #315 review: only auto written
alone is flex-basis: auto (10px auto and auto auto are flex: auto and
keep !important, in every path; black box, same versions).
Fourth #315 review (black box, jsdom 20.0.3, 22.1.0 and 25.0.1 with
cssstyle 4.1.0, 4.2.1 and 4.3.1 on their own): a calc() basis may hold a
line break (1 1 calc(10px<LF> + 5%) is kept; LEGACY_FLEX_BASIS was
rejecting it), and flex: auto through a setter removes flex-grow and
flex-shrink only, one attribute change each, and keeps a flex declared
before (flex: 1 then flex: auto is flex: 1; flex-basis: auto with one
MutationObserver record; warpdom removed flex and queued two). Not
modeled, to list with #312: jsdom 20 to 22 write the style attribute for
a write that changes nothing (color = red twice queues a record), and
every jsdom queues 4 records for flex written again (warpdom 1). Cost
level (bench-fx.mjs: jsdom 20 85.1 to 84.2 ms, 26 79.5 to 80.2 ms).

## 2026-11-10: a border, flex or background write removes earlier parts, jsdom 20 to 26 (branch fix/legacy-border-resets, 1.0 triage)

Found while checking a #313 review finding. Black box, 20.0.3 to 26.1.0
(each release's cssstyle), setProperty and the style attribute: a border
write removes border-width, -style and -color and the four sides, and of
the sides' longhands those of the parts its value has (border: 0 the
widths, red the colors, none alone all of them; inherit and var() none).
With var(), jsdom 26 keeps the sides and 20 to 25 (which reject the
value) keep the sub-shorthands. A side removes its own longhands. border:
none and a side's none or inherit declare nothing but still remove
(border-color: blue; border: none was border-color: blue here; jsdom
reads it empty). The style attribute is set declaration by declaration
there, so a shorthand in it resets what came before it, as setProperty
does: border, flex and background (border-color: blue; border: 0 kept the
color here). Before, setProperty removed every border longhand whatever
the value (border-top-color: blue; border: 0 kept it in jsdom), and the
attribute removed none. jsdom 27 and later already matched.

Test: css-profiles.test.js "a border, flex or background write removes
earlier parts" (parity 20 to 26: 11 earlier declarations, 31 writes, both
paths).

Cost (node 22.17.1, 5 interleaved runs, medians; scratchpad
bench-bn.mjs: 200 elements, 300 rounds of a style attribute with
border-color then border, flex and margin, setProperty('border'),
borderTopColor and width): jsdom 26 profile 178.8 ms on main, 173.2 here;
default profile 188.6 and 187.4. A first version looked up all 19 names a
border may remove on every write (+57%); the reset walks the block's own
names instead and reads the value's parts only when a side longhand is
there.

Review (#314, 2026-11-12, Copilot; black box, jsdom 20.0.3, 22.1.0,
25.0.1 and 26.1.0): a side whose none (or in 26 hidden) clears every part
declares nothing but still removes the side's longhands (border-top: 0
none, 1px none, in 26 hidden and 0 hidden); warpdom rejected it and kept
them. borderValue now gives '' for it. Before 26 a side's none clears the
width only, not a color before it (red none is red); border and the sides
take a style in lowercase only (1px SOLID, 0 NONE rejected) and no calc()
width. A rejected value resets: inherit (any case) everywhere, border's none
(any case) and var(), and in 20 to 25 any other rejected border value
removes the sides' shorthands only (as var() does); initial, unset and
revert reset nothing (the keyword list reset on them). setDeclaration's ''
branch removed the background longhands for any name (now not for border
and its sides). Not modeled, for docs/differences.md with #312: a part
given twice (border-top: 0 0, none none, 0 none 0, blue none solid in 20 to
25; border: 0 0 and none none). Test: new values in "a border, flex or
background write removes earlier parts" (parity 20 to 26). Cost (node
22.17.1, 5 interleaved runs, medians): bench-border.mjs jsdom 20 530 to
544 ms (+2.6%: the case and calc() checks per word, kept for the rejected
values above), 26 488 to 480 ms; bench-bn.mjs 20 172.8 to 176.6 ms, 26
176.1 to 175.5 ms.

## 2026-11-09: keywords jsdom 26 takes in some properties (branch fix/264-jsdom26-keyword-sets, #264 item 77, first part)

Black box, 26.1.0, setProperty and the style attribute: jsdom 26 checks
some properties with older lists than the grammar warpdom validates:
a side's border style is one of dotted, dashed, solid, double, groove,
ridge, inset, outset (no none or hidden; border-style takes them);
float left, right, none, inline-start or inline-end (not top, bottom,
snap-block); font-style normal, italic or oblique (not left, right,
`oblique 10deg`); background-attachment and background-repeat one keyword
(no lists, no two values); width and height no contain, stretch,
-webkit-fill-available or fit-content() (fit-content, min-content,
max-content are fine); flex-basis no contain or fit-content; flex no
contain. warpdom kept them all. JSDOM26_KEYWORD_RULES holds the measured
lists; jsdom26Rejects runs after jsdom26Case for those properties only
(CSS-wide keywords and var() pass). The rest of item 77 (calc()
simplified in more properties, font's longhands in cssText, the cssstyle
4.3.1 profile, font with calc(), an escaped comma in a family) stays open.

## 2026-11-09: a lone number in calc() kept as written, jsdom 26 (branch fix/264-jsdom26-calc-exponent, #264 item 72)

Black box, 26.1.0, lengths (width, margin, ...): jsdom 26 evaluates a
calc() of one term (calc(1e1px) is calc(10px), calc(00.5px) calc(0.5px)),
but keeps it as written when the number is an integer whose text has a
digit run starting with 0, not after the point, or a + in its exponent:
calc(1e01px), calc(0010px), calc(01px), calc(00px), calc(-01px),
calc(1e+1px), calc(10e00px), calc(1e-00px), calc(1.5e01px). Not an
integer, it is evaluated (calc(1e-01px) is calc(0.1px), calc(010.5px)
calc(10.5px)); with an operator too (calc(01px + 1px) is calc(2px)). A
lone + is dropped (calc(+1px) is calc(1px); warpdom kept it).
simplifyCalc checks the lone term (LONE_KEPT), which only that path runs.
The rule is a model fitted to the measured values (the 25 test rows and
more probes), not jsdom's code; a value it misses would be a parity
failure.

## 2026-11-09: a shorthand written after its longhand, jsdom 27 and later (branch fix/264-shorthand-replaces-longhands, #264 items 78 and 94, phase 1)

Phase 1 of the design below: border, its sides, border-color, -style and
-width, flex, font and (jsdom 30) background-position replace the
longhands and smaller shorthands declared before them (REPLACES), from
setProperty, an accessor, a style attribute, cssText and a style sheet.
An !important longhand stays in a style attribute and cssText (not in a
sheet, and not against setProperty), as in jsdom. Left for phase 3:
style.length, the listing jsdom gives once an !important longhand stays,
and the longhands a shorthand sets without naming them (font-variant
under font reads `normal` in jsdom, `''` here; border-image under
border `none`).

Cost (node 22.17.1, a fresh element per iteration, 5 runs interleaved,
medians in ns per element; scratchpad bench78b.mjs), after the #305
review: five writes of color, border, flex, width and font 1066 on main,
1151 here; a longhand then its shorthand (border-top-color, border,
flex-grow, flex) 890 and 847; a cssText of four declarations, one of
them replaced, 1118 and 1203 (replaceCovered 3.7% of a profile of it,
doing the replacing). Only a write of one of these shorthands walks the
block (replaceCovered: Sets, the block's own names, nothing for an empty
block); other properties look up nothing more. REPLACES is a Map: as an
object of dashed names its lookup was 5.3% of that profile. A per-block
flag would skip the walk, but would have to be kept by every place that
declares a name (12, and replays): not worth the risk for writes outside
bench:hot.

Review (#305): a border or a side with var() in a style attribute
replaces nothing from jsdom 29 (jsdom drops it, cascade.js); only the
border shorthands keep an !important longhand there (one without var(),
and in 27 and 28 a masked one), not flex, font or background-position;
and a shorthand given again after another one sharing longhands is
declared last, so that it wins.

Second review (#305): in a style attribute and cssText an !important
border longhand also stays against an !important border shorthand (flex
and font still replace theirs); setProperty replaces it. Two gaps found
there are older than this PR (main has them too) and go to phase 3: the
longhands of an !important shorthand report priority `''` (jsdom:
`important`), and the computed value takes the shorthand's, not the kept
!important longhand's (`border-top-color: red !important; border: 1px
solid blue !important` computes rgb(255, 0, 0) in jsdom).

### Design: shorthands stored as longhands (#264 items 78, 51, 94, 82, 50)

Black box, `setProperty`, jsdom 26.1.0, 27.4.0, 28.1.0, 29.1.1 and 30.1.3
(probe78b.mjs). The 12 shorthands are background, background-position (30),
border, border-top/-right/-bottom/-left, border-color, -style, -width, flex
and font.

jsdom 27 to 30, one model:
- Setting a shorthand stores each longhand as an entry, then the shorthand
  itself as an entry. `border` also stores its sub-shorthands
  (border-width, border-top, ...), and an earlier longhand keeps its index.
  (`border-top-color: red; border: 1px solid blue` gives length 21, with
  border-top-color first.)
- Setting a longhand updates that entry. Shorthand entries containing it
  are then either recomposed (flex, border-width, border-color: `2px 1px 1px`)
  or removed (border, border-top after border-top-color). font and background
  keep their old entry: getPropertyValue('font') and cssText stay
  `12px Times`, while the accessor `style.font` reads `12px Arial`.
- cssText uses a shorthand only while its entry exists and all of its
  longhands are present. Otherwise it lists the longhands, grouped by any
  remaining sub-shorthand entries (`border-width: 1px; border-style: solid;
  border-color: red blue blue; border-image: none;`).

jsdom 26 (cssstyle 4) mostly matches warpdom already. One difference: the
accessor recomposes from the longhands while getPropertyValue stays as
written (`flex: 1; flex-grow: 2` reads style.flex `2 1 0%` and
getPropertyValue `1 1 0%`). The same holds for font, background and
border-left.

Phases. Each is its own PR, and each is measured against the black box
before the next one starts:
1. A shorthand written after a longhand replaces it, for jsdom 27 and later.
   This fixes the getters (borderTopColor `blue`, fontFamily `Times`) and
   cssText for the longhand-then-shorthand order. background already does
   this (clearBackground).
2. The shorthand accessor reads from the current longhands (26 to 30).
   getPropertyValue recomposes for flex, border-width/-style/-color, and
   reads `''` for border and its sides once a longhand follows, on 27 and
   later.
3. Entries: length, item() and cssText list the longhands and the remaining
   shorthand entries (27 and later). This is the storage change proper,
   and the one with the most risk for snapshot tests. Its hot-path cost
   (setDeclaration per write) needs bench:hot numbers.

## 2026-11-09: a family list with var() kept as written, jsdom 26 (branch fix/264-jsdom26-family-var, #264 item 62)

Black box, 26.1.0: a `font-family` or `font` value with var() (as jsdom
finds it: at the start, or after whitespace or `(`) is kept as written,
its spacing around commas too: `var(--f),x`, `x , var(--f)`, `x,
var(--f)`, `x,<TAB>var(--f)`, `var(--f) ,x`, `x,(var(--f))`, `12px x ,
var(--f)`, `var(--a) x,y`. warpdom wrote `, ` between the families.
serializeDeclared returns such a value as written in jsdom 26 mode.
Left (#264 item 95): `,var(` is no var() to jsdom, and the family parser
it then uses drops one-letter families (`x,var(--f)`, `Arial,y` is
`Arial`) and writes the rest with `, ` (`Arial,var(--f)`); warpdom drops
those lists.

## 2026-11-09: font family names as jsdom 26 reads them (branch fix/264-jsdom26-multiword-family, #264 items 74 and 95)

Black box, 26.1.0: jsdom 26 reads a family list with a parser of its own.
An unquoted name of one word starts with two letters or hyphens (`ab`,
`-ab`, `Font01`; not `x`, `a1`, `--x`, `ab_c`, `aé`); a name of more words
has each word start with a capital and one more character (`Open Sans`,
`Ab9 Cd`, `HELVETICA NEUE`; not `ab cd`, `helvetica neue`, `Ab C`, `x
Sans`, `Café Sans`), its whitespace one space (`Open  Sans`). Strings,
generic families and var() pass. In font-family a first family that fails
drops the declaration and a later one, or an empty one, is left out
(`Arial,y` is `Arial`, `ab,,cd` is `ab, cd`); in font any family that
fails drops it. warpdom kept them all. jsdom26Families does this after
jsdom26Case, for a value without var().
Left: an empty family in font (`12px ab,,cd` is `12px ab, , cd`; warpdom's
grammar drops it). font's families start after the size as jsdom 26
finds it (jsdom26FontEnd, shared with jsdom26Case): after a zero size (`0
x` is invalid), and at a size keyword after a family (`.0 Arial Large`:
`Large` is the size, item 83); a keyword in a string or a later family is
a family (#302 review). An escaped quote in a string (`"a\"b"`) is
invalid in jsdom 26, as in warpdom. The
long-family-list timing test uses two-letter names now (jsdom 26 takes no
`A`). Bench (5 interleaved runs, medians, ns per jsdom 26 font and
font-family write): 166 -> 169 (noise).

## 2026-11-09: comments after a value of more than one part, jsdom 27 and later (branch fix/264-trailing-comment, #264 item 87)

Black box, 27.4.0 to 30.1.3: a value jsdom keeps as written keeps the
comments after it when it has more than one part (`border-radius: 1px
2px/**/`, `1px/**/2px/**/`, `content: "a" "b"/**/`, `container-name: a b
/**/`, `transition: a 1s/**/`), with the whitespace before them; trailing
whitespace goes. setProperty keeps the comments before it too (`/**/1px
2px`); the style attribute and cssText drop those. A value of one part
drops them from 28 (`1px/**/` is `1px`); 27 keeps them there, setProperty
the leading ones too, in some properties (#264 item 84, still open). Sheets
from 29 (27 and 28's remove comments). A property that serializes (margin,
font-family) drops them. warpdom dropped them everywhere.

innerComments decides it: its probe is now the tokens with two spaces in
every gap, so a property that serializes changes it (margin: `1px  2px` is
`1px 2px`) where the old probe, comments as two spaces and then trimmed,
missed a value already in its serialized form; one part is given twice
(`1px  1px`), as a single token is its own serialization (jsdom 27 keeps
`border-radius: 1px/**/`, not `width: 10px/**/`). It keeps the comments after
a value of more than one part (any part in cssstyle 5), and with setter
(writtenValue) those before it. parseInto and writtenValue look at a valid
value again only when a comment is at its end (EDGE_COMMENT; or start).

Bench (node 22.17.1, 5 interleaved runs, medians, ns per cssText write):
no comments 963 -> 968; comments that change nothing (`color: red /* c
*/`, `margin: 1px /* c */ 2px`) 1,587 -> 1,634 (+3%); with `border-radius:
1px 2px/**/`, which now keeps its comment, 1,797 -> 2,064 (+15%). The
cost is the probe's second validation, for values with a comment at the
end only, which is what decides whether jsdom keeps it.

Review: the recheck took a valid custom property too, and dropped its
leading comment (`--x: /*lead*/a b/**/`, kept whole by jsdom 27 to 30);
custom properties are left out of it. A comment left open after a value
of more than one part (`border-radius: 1px 2px /*u; color: red`, the rest
in the value) already matched; it is a test row now.
Second review: parts with no space between them count too (`content:
"a""b"/**/`, `will-change: a,b/**/`, `border-radius: 1px/2px/**/` keep
the comment in 28 to 30): a top-level `,` or `/`, and a string next to
another token, part the value. One item of a list (`animation-name:
foo/**/`) drops it in 27 as well, as warpdom does.
Third review: parts are counted the way jsdom's parse tree has them, at
every depth. A function is its name and arguments (`rotate(45deg)/**/`
keeps the comment), adjacent functions are two parts, a `url("a.png")`
is one (drops it), a hex escape ends at one whitespace (`\61 b` is one
name, drops it). The probe now puts two spaces at every boundary
(`1px  /  2px`, `rotate(  45deg)`), and when they are all inside a
function it also checks the value given twice (warpdom keeps `width:
calc(  1px)` as written where jsdom writes `calc(1px)`: #264 item 93). The
one-part rule for jsdom 27 is out again: 27 keeps the comment around one
part in border-radius and content but not in container-name, so item 84's
first case stays open.
Bench after the review rounds (node 22.17.1, 5 interleaved runs against
the base, medians, ns per cssText write): no comments 1,018 -> 1,025;
comments that change nothing 1,665 -> 1,747 (+5%); `border-radius: 1px
2px/**/`, which now keeps its comment, 1,902 -> 2,208 (+16%). The cost is
the part scan and the probe's validation, for declarations with a comment
only. Building the probe in a second pass, only when needed, was slower
(+12% and +30%, a closure and two passes) and was dropped.
Fourth review: the value given twice is checked only with a math function
(calc, min, max, clamp), the case it is for; other functions may not
repeat (`steps(2)`, `circle(10px)`), so `animation-timing-function:
steps(/**/2)` had lost its inner comment and `clip-path: circle(10px)/**/`
its trailing one.

## 2026-11-09: a font of a size alone, jsdom 26 (branch fix/264-jsdom26-font-size-alone, #264 item 63)

Black box, 26.1.0: jsdom 26 takes a `font` with a size and no family, as
the size and what comes before it: `font: 1px`, `10%`, `1.5em`, `LARGE`
(`large`), `BOLD 1px` (`bold 1px`), `italic 1px`, `calc(1px)`, `1e39px`
(`1e+39px`), `1e400px` (`Infinitypx`); fontSize, fontWeight, fontStyle and
lineHeight read from it, fontFamily is empty. Not with a line height
(`1px/2`) or without a size (`bold`). warpdom dropped them: its grammar
needs a family. jsdom26SizeAlone accepts such a value (no `/`, valid with
a family after it), parseFont gives an empty family, and the longhands
leave font-family out. Also `Infinitypx` is a length to parseFont now, so
`1e400px Arial` has its font-size (it was empty, on main too).
Left: `0` is `0px` and `01 1px` is `1px` there (#264 item 83), and jsdom
26 lists font's longhands in cssText and length, with a family too (#264
item 78). The check runs only for a jsdom 26 font that fails validation.

## 2026-11-01: window members locked before their first read (branch fix/160-locked-lazy-members, #160)

A member made on first read (interface objects, Image, Option, Audio,
console, webkitURL, HTMLDocument, WebSocket) made non-configurable before
that read (`Object.defineProperty(window, 'Image', { configurable: false })`,
`Object.seal(window)`, `Object.freeze(window)`) kept warpdom's accessor,
which could no longer become the data property: reading it, assigning it on
the window or through a proxy over it threw "Cannot redefine property"
(interface objects read only from the second read on).

Black box (jsdom 20.0.3, 22.1.0, 26.1.0, 28.1.0, 30.1.3 with runScripts):
after `{ configurable: false }` the member is a writable, non-configurable
data property: it reads as the member (the same value each time, also
through a proxy over the window and Object.create(window)), and assigning on
the window (strict or sloppy), with Reflect.set or through a proxy over it
replaces it; an object inheriting from the window gets its own property.
Object.seal, Object.freeze and Object.preventExtensions on the window throw
before 27; from 27, seal is the same as `{ configurable: false }`, and after
freeze the member reads as the value and every assignment fails (strict:
TypeError "Cannot assign to read only property 'Image' of object '[object
Window]'", also through an inheriting object, which gets no property; sloppy
and Reflect.set: false). A frozen jsdom window then throws on its load event.

Now the getters define the data property with Reflect.defineProperty, and
when that fails they return the value kept for the window and name
(internal.js lockedRead: the one made on the first such read, or assigned
before it). The setters do the same: on the window, or through a proxy over
it (the receiver's own property is the locked accessor), the value is kept
(lockedWrite); on a frozen window the assignment fails with jsdom's
TypeError, for every receiver. The interface getters look there only once a
constructor property of the window was found locked (one closure flag). The
first-read path is unchanged otherwise: window creation plus 20 first reads
and 20 second reads, alternating runs, 267 to 290 µs base and 273 to 300 µs
with this change.

Left as they are: the locked member's descriptor is still an accessor's
(jsdom: a data property, writable unless frozen); a frozen window's sloppy
assignments and Reflect.set throw where jsdom returns false (#96); a locked
copy of the accessor on another object is indistinguishable from a proxy
over the window, so assigning to it updates the window's member;
`Object.defineProperty(window, 'Image', { writable: false })` before the
first read turns the accessor into a data property whose value is undefined
(jsdom 28.1.0 and 30.1.3 keep the value read-only; 20.0.3 to 26.1.0 read
undefined on the window too, the value through a proxy); Object.seal, freeze
and preventExtensions do not throw for profiles before jsdom 27. Tests:
window-features.test.js "a window member locked before its first read"
(jsdom 20, 26, 30; read first and assign first), "a window member sealed
before its first read" (jsdom 30) and "frozen with the window before it".

Review (Copilot on #227): assigning a locked member through a proxy over the
window now defines `{ value }` on the proxy first, as jsdom's receiver step
does (black box, 20.0.3, 26.1.0, 30.1.3): a defineProperty trap returning
false fails a strict-mode assignment ("'defineProperty' on proxy: trap
returned falsish for property 'Image'") and keeps the member, one returning
true keeps it without an error, one forwarding to the window replaces it.
The locked accessor rejects `{ value }`, so a forwarding trap and a false one
both give false; a second definition, `{}`, tells them apart, and a trap sees
that extra call (jsdom: one). Sloppy assignments and Reflect.set throw where
jsdom returns false (#96). A value kept through a proxy now also turns on
the interface getters' lookup: after a per-file reset the constructors are
cached, so the getter did not look and still returned the constructor.
Tests: "assigned through a proxy, honors its defineProperty trap" (jsdom 20,
26, 30) and "locked after a reset and assigned through a proxy".

## 2026-11-03: a style rule's style as cssom's before jsdom 27.1.0 (branch fix/244-cssom-rule-style, #244)

Grafana's TableNG styles.test.tsx (jsdom 20.0.2) reads
`rule.style.getPropertyValue('background-color')` and expects the hex value
as written, and finds a rule by its `var()` value, which warpdom's 20.0.3
profile dropped: 7 tests failed.

Black box (20.0.3, 22.1.0, 25.0.1, 26.1.0, 27.0.0, 27.0.1, 27.1.0, 27.4.0,
30.1.3): the switch is 27.1.0, as for the rule shapes (cssomShape): up to
27.0.1 a style rule's style is cssom's CSSStyleDeclaration
(CSSStyleDeclaration.js and the declaration states of parse.js are the same
in cssom 0.5 and rrweb-cssom 0.6 to 0.8). A plain object: own `length`,
`parentRule`, `_importants`, indices and one property per name; values as
written, names matched by exact case, last value at the first position for
a repeated name, no shorthand expansion, no `item()` or camelCase
accessors; `setProperty` stores `String(value)` and the priority as given;
`cssText` set parses `#bogus{text}` and throws cssom's Error (`Unmatched "`,
`Unexpected }`) after clearing; the rule serializes as `.a {color: red;}`.
jsdom's cascade (style-rules.js) gives each declaration to cssstyle's
setProperty in index order, so the computed style has parsed values,
values the cssstyle version rejects drop out, and `color: red; color: bogus`
in one rule computes no color (cssom kept only `bogus`).

Now (cssom-declaration.js) the rule's `style` in the cssom shape is a port
of that object, made on the first read of `style` or `cssText` from the
rule's declaration text (kept as `body`); it is a Proxy that reports any
write (its methods, or `rule.style.color = 'green'` as the #137 tests do).
The rule's parsed declarations stay what the cascade reads; a change
re-parses them from the cssom object's declarations in sheet context and
bumps cssomChanges.rev, so the kept-style rules (#137) are unchanged. At
sheet parse the cssom object is made at once only for a rule that dropped
a declaration and repeats a name (parseInto counts the declarations in
context 'cssom'). The rule's `cssText` setter and `CSSStyleRule.parse()`
re-parse from the cssom object too.

Benchmarks (Node 22.17.1, 5 to 7 alternating runs, medians, base -> this
change): sheet parse in the 26.1.0 profile (20 sheets of 400 rules) 16.85
-> 17.33 ms; 30.1.3 17.87 -> 17.99 ms; getComputedStyle 300 elements
(26.1.0) unchanged within noise; box-cascade-bench 26.1.0 all 3.1 -> 3.0,
miss 40.6 -> 41.2 µs/element; 20.0.3 all 4.2 -> 4.1 µs/element;
cascade-bench read pass 0.48 -> 0.46 ms, mutate+read 1.72 -> 1.70 ms. The
first read of a rule's style costs about 2 µs per rule (400 rules read
twice: 1.25 -> 2.03 ms).

Tests: cssom.test.js "CSSStyleRule style: values as written before 27.1.0"
(parity, jsdom 20, 22, 25, 26: getPropertyValue, priorities, setProperty,
removeProperty, cssText get and set with errors, direct writes,
insertRule, the rule's cssText setter, and getComputedStyle after each) and
"cssom object up to 27.0.1, parsed from 27.1.0". Not modeled (in
differences.md): `style` and `selectorText` as own data properties of the
rule, `__starts`, cssom's format for grouping, font-face and keyframe
rules. Side findings, not changed: a value with an upper-case unit (`3PX`)
computes as written in warpdom (jsdom 20 to 25: '', from 26: `3px`); jsdom
27 and 28 rewrite single quotes in selectorText to double quotes.

Review round 1 (#251), black box 20.0.3 to 27.0.1: the cascade now replays
the cssom object's declarations one by one (css.js replayDeclarations,
context 'replay'), as jsdom gives each to cssstyle's setProperty: a later
declaration replaces an earlier one whatever their priority (27.0.x:
`color: red!important; COLOR: blue` is blue), and a value holding a ';'
sets nothing (`setProperty('color', 'red; display: none')`: no color, display
block). A rule's text is parsed without its comments, which cssom drops
wherever they are (`width: 1px; /* x */ width: 2px` is 2px, `color: red /* c
*/` is red; warpdom dropped the declaration before); a priority cssom
leaves in the value (`red ! important`, `red !IMPORTANT`: no color) sends
the rule through the replay. Batching of change reports is per object, so
a value's toString changing another rule's style is seen. stripComments
copies the text between comments at once. Sheet parse (26.1.0, 7
alternating runs, medians, PR head -> this): 16.50 -> 16.55 ms; with a
comment in every rule 21.14 -> 20.45 ms (getComputedStyle there 12.5 ->
18.4 ms, as the declarations with comments now apply). Tests: cssom.test.js
"the cascade replays cssom's declarations" (parity 20, 22, 25, 26; 27.0.0
and 27.0.1) and "comments in the cascade before 27.1.0" (parity 20 to 26).

Review round 2 (#251), black box 20.0.3 to 27.0.1: the first cascade of a
rule disagreed with cssom's declarations in cases the fast-path checks did
not catch (27.0.x `margin: 1px !important; margin-left: 2px` lost
margin-left until any change replayed it; `w i d t h: 1px` is width in
cssom; `url(foo/* note */bar.png)` is url(foobar.png); `width: 1px;;
color: red` declares `;color`; `border: ...; border-left-width: 2px;
BORDER: 3px solid blue` gives a 3px left border). Building every rule's
cascade from cssom's entries (blockEntries + replayDeclarations) cost +50
to +90% on sheet parse (16.85 -> 31.86 ms in the 26.1.0 profile), so the
sheet parse is kept where it gives the same by construction: the text
without its comments (withoutComments; cssom drops them, in url() too)
has none of cssom's special characters (simpleText: strings, braces,
at-signs, backslashes, priorities other than !important, empty
declarations), and parseInto in context 'cssom' kept every declaration it
read, or dropped some only for invalid values (no !important, every name
plain and declared once whatever its case: plainNames). Other rules are
replayed from cssom's entries in order: a name given again is applied
last (decls.delete before set), an empty value removes what the rule
declared of that name (`COLOR: red; color: ''` is no color; `MARGIN: ''`
keeps an earlier margin-left, as cssstyle does), custom properties are
kept as written (`--x: a;b`, `red !IMPORTANT`), values are coerced to
strings (`style.opacity = 0.5`). Left: an empty value removing the
property as earlier rules declare it (jsdom's one cssstyle declaration
over all matching rules; differences.md).

Sheet parse (Node 22.17.1, 7 alternating runs, medians, 20 sheets x 400
rules; origin/main / 45f4ea4 / this): 26.1.0 16.02 / 16.73 / 17.88 ms;
20.0.3 15.58 / 20.07 / 19.28; a comment in every rule (26.1.0) 17.13 /
20.57 / 19.51; 27.0.1 16.85 / 17.13 / 18.14; !important and font: 12px/1.5
in every rule (26.1.0) 19.35 / 20.65 / 21.31; 30.1.3 15.90 / 15.83 / 16.10.
getComputedStyle unchanged within noise. Tests: cssom.test.js "the
cascade from cssom's declarations" and "replayed in order within a rule"
(parity 20 to 26; 27.0.0 and 27.0.1 against measured values).

Review round 3 (#251), black box 20.0.3 to 27.0.1: a value whose
toString wrote the rule's style re-entered the change hook through
cssomEntries and overflowed the stack (jsdom does not). The hook now
guards per rule: a write during a sync marks it, and the sync reads the
declarations again with each object value turned into a string once
(cssomEntries' coerced map), at most 8 passes. With cssstyle before 4.4
(cssstyle 2.3.0 to 4.3.1 measured; jsdom 20 to 25) an object value sets
nothing in the cascade (compat.cssomObjectValues). The sheet shortcut and
simpleBlock now leave to cssom's parser a value starting with ( ) / : ; !
@ { } (--x: (a;b) is (a and b);color there, --x: / 2px is /2px), a custom
property's name with spaces (--my Var is --myVar), and an !important that
does not end the value (a!importantb is ab, important). Sheet parse
(d9dc934 -> this, 7 alternating runs, medians): 26.1.0 17.09 -> 17.16 ms,
20.0.3 18.63 -> 18.98, comments 18.75 -> 18.93, 27.0.1 17.39 -> 17.96,
!important and / 21.09 -> 21.21, 30.1.3 15.91 -> 16.17. Test: cssom.test.js
"forms cssom reads otherwise" (parity 20 to 26; 27.0.0 and 27.0.1).

## 2026-11-08: a ! and an ident at the end of a value, jsdom 27 and later (branch fix/264-custom-bang, #264 item 65)

Black box, 27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3 (the style
attribute, an element's and a rule's cssText, setProperty, a style
element; color and a custom property):
- A top-level `!` with one ident after it, to the end of the value, is
  `!important`: `red !b`, `a ! b`, `a!b`, `a !-b`, `a !--b`, `a !é`,
  `a !\62`, `a ! /**/ b`. Whitespace and comments may come around the ident.
- Any other top-level `!` drops the declaration: `a !`, `a !b c`,
  `a !b!c`, `a !1`, `a !-`, `a !b(c)`, `a !"s"`, `a !b !important`, and
  `!b` with nothing before it. A `!` in a string or a block is part of
  the value, as before.
- This holds in declaration blocks from 27 and in style sheets from 29.
  27 and 28's sheets drop such a normal property and keep a custom one as
  written, as warpdom did. setProperty keeps the value as written (and
  rejects it for a normal property), as before.
- `var()` in a normal property loses the priority in 27 to 29, as it
  does with `!important` (varDropsImportant): `color: var(--c) !foo` is
  `var(--c)` there and `var(--c) !important` in 30.

warpdom kept `--x: a !b` as written and dropped `color: red !b`. strayBang
scans the value once (strings, comments, escapes and blocks skipped) on
these paths, before the stray-priority check (strayPriority), which
dropped only a leftover `!important` or a lone `!`. strayPriority still
runs after it, and is what checks a block warpdom wrote itself ('written')
and a replay, which strayBang skips.
Not measured: jsdom 30.0 (treated as 30).

Review: the ident after the `!` was matched by a regular expression that
backtracked exponentially on comments (`--x: a !` and 24 `/**/` took
425 ms through cssText) and let a comment run past its `*/` (`a !b/**/ c`
was important; jsdom drops it). A hex escape takes one whitespace after it
(`a !\62 c` is one ident, important in jsdom), which it did not. identToEnd
reads it in one pass per CSS Syntax 3.

Left (#264 item 85): in 27 and 28's sheets, a custom property keeps
`!IMPORTANT` as written (warpdom lowercases it), and `--x: a !important b`
is `a  b !important`.

Bench (node 22.17.1, 5 interleaved runs, medians, ns per write): cssText
1,446 -> 1,463, cssText with !important 1,026 -> 1,030, setAttribute 800
-> 812 (noise).

Second review (Copilot, both reproduced on 27.4.0 to 30.1.3): strayBang
counted any closer against any opener, so `--x: a [) !b]` and `a (] !b)`
were dropped (jsdom keeps them: a block closes at its own closer only),
and read into unquoted url()s (`url(a]!b)` dropped, `url(a[b) !foo` not
made important). It now keeps a stack of the closers it waits for and
skips an unquoted url() as one token (urlTokenEnd). And an escaped `!`
before `important` was taken as the priority (`a !b\!important` lost its
`!b\` ident and was dropped): on these paths an escaped `!` is part of an
ident, so the value is `a` with a stray `!b\!important`, important, as in
jsdom (kept as written in 27 and 28's sheets). The stack is allocated only
for a value with a `!`.
Left (#264 item 89): in 27 and 28's sheets a `{}` block in a custom
property makes a nested rule, and an unclosed `(` loses the rule.

Third review (Copilot, reproduced on 27.4.0 to 30.1.3): an `!important`
inside a comment that runs to the end (`--x: a !b /* !important`) was
taken as the priority, so `!b` became a second one and the declaration
was dropped; jsdom reads `a !important`. On these paths a priority whose
`!` is inside a comment is no priority now (insideComment, run only for a
value with a comment).

Fourth review (Copilot, three findings, all reproduced): a backslash at
the end of the value escapes U+FFFD, so `--x: a !b\` is `a !important` in
jsdom 30 (27 to 29 drop it; identToEnd's eofEscape, spec mode only). A
line break ends a string, a bad one, so `--x: url("a` LF `) !foo` has a
top-level `!foo` (important; `!foo bar` drops it); strayBang read through
to the next quote. And the older strayPriority check ran after strayBang
and read a quote inside an unquoted url() as a string's (`url(a"b)
")!x" !foo` was dropped); it now runs only on the paths strayBang skips.
Fifth review: insideComment read a string through a raw line break, so
in `--x: url("a` LF `) !b /* !important` it missed the open comment and
took the `!important` in it (dropped; jsdom: important). It ends a string
at a line break now, as strayBang does.
Sixth review: urlTokenEnd took `#url(` and `@url(` for a url(, and
`url(` after an escape (`a\ url(`, `\61 url(`, one name), so it ended the
token at a `)` inside a string and strayBang saw the `!b` in it (`--x:
#url(a") !b")` was dropped; jsdom 27 to 30 keep it, as main did). The
check before `url(` (partOfToken) now rules out a hash, an at-keyword and
the end of an escape.
Seventh review: a backslash before a line break escapes nothing (`a\`
LF `url(a"b) !foo` has a url() and a top-level `!foo`), and CR LF ends a
hex escape as one whitespace (`\61` CR LF `url(` is one name).
Eighth review: jsdom 30's end-of-text escape (`a !important\` at the very
end escapes U+FFFD) was also taken for a backslash before a line break
the trim removed (`a !important\` LF); only a backslash that ends the raw
text counts now.
Ninth review (black box, 27.4.0 to 30.1.3): a backslash before a space
or tab escapes it, so `--x: a !b\<space>` is the stray `!b\ ` and reads
`--x: a !important`; the trim had left a bare backslash and the
declaration was dropped (main kept `a !b\`). jsdom 27 and 28 trim the
text first, so there the last declaration's escape is gone and it is
dropped (`--x: a !b\ ; left: 1px` is important in all four).
Tenth review (Copilot "needs a closer look", black box, 27.4.0 to
30.1.3, 140 cases): JavaScript's trim also takes what CSS doesn't read as
whitespace: NBSP, U+2003, U+FEFF, U+2028 and a vertical tab. An escaped
one, or a non-ASCII one (a name code point), is part of the stray ident
(`!b\<NBSP>` is important in jsdom; warpdom dropped it), and a bare
vertical tab ends it (`!b<VT>` is dropped from 29). The stray scan now
reads the value trimmed of CSS whitespace only (cssTrimmed), except the
last declaration in 27 and 28.

## 2026-11-08: an unclosed block in a value runs to the end of the sheet, jsdom 29 and later (branch fix/264-custom-unclosed, #264 item 68)

Black box, 29.1.1, 30.1.2 and 30.1.3 (a style element, insertRule,
replaceSync):
- An unclosed `(`, `[` or function in a declaration's value is a block
  that only its closer or the end of the sheet ends, as in CSS Syntax 3.
  The rule's `}` and every rule after it become part of the value, in an
  `@media` block too: `.x { --v: (a  b } .y { color: red }` is one rule,
  `.x { --v: (a  b } .y { color: red }; }`.
- A custom property keeps that text as written: a `}`, `]` or `;` in it
  keeps it so. Another property is dropped, and the rules after it go
  with it (`.x { color: (a } .y { … }` is `.x { }` alone).
- A custom value that reaches the end with a block or string still open
  is re-serialized with them closed: `(a  b` is `(a b)`, `f(a,  b` is
  `f(a,b)`, `(a  [b` is `(a[b])`, `"a  b` is `"a  b"`, `a  "b` is `a"b"`.
  A bad `url(` stays as written. Item 59 had kept an unclosed block or
  string as written; the measurement that led to that had a `}` after it.
- jsdom 29.1.1 and 30.1.2 throw from appendChild for `.x { width:
  calc(1px } .y {}` (a css-tree error); 30.1.3 gives `.x { }`, as warpdom
  now does. warpdom does not throw.

blockEnd (cssom.js) counts the ( and [ blocks open when nested
(nestedBlocks: jsdom 29 and later, the same parser change as
customReserialized), so a } inside one closes nothing. readString and
readList (custom-value.js) close a string or block at the end instead of
keeping the value as written.

Bench (node 22.17.1, 5 interleaved runs, medians): a style element with
200 rules and 200 @media rules 601.3 -> 610.1 µs, insertRule 4.9 -> 5.0
µs (noise). A first version (a stack of closers, one string comparison
each per character) cost +25%, and counters with string comparisons +3%;
blockEnd now reads char codes and calls skipToken only where a comment,
string or url() can start, in every mode.

Review: blocks are matched by kind (`({a})` closes, `(a ]` stays open),
and a `;` inside a `(`, `[` or `{` block is part of the value: in 29 and
later's sheets, and in the style attribute and cssText from 27 (`--v: [a;
b]`, `{a; b}` and `(a; b]; c)` are one declaration in jsdom 27 to 30.1.3;
warpdom split them on main too). splitDeclarations and
commentedDeclarations keep a stack of closers there; 27 and 28's sheets
are unchanged. A custom property's value in a sheet keeps its comments
for reserializeCustom, which reads them itself and keeps a value it
cannot read as written (`[a /* ; */ b; c]`). Bench (5 interleaved runs,
medians): cssText 1,467 -> 1,484 ns, cssText with [] 2,157 -> 2,172 ns,
the 200-rule sheet 741.6 -> 758.1 µs (noise).

Second review (Copilot, three findings, all reproduced on 29.1.1 and
30.1.3, the first also in 27 and 28's style attribute and cssText):
- An `!important` inside an unclosed block was taken as the priority
  (`--v: [a; !important`, `{a; !important`, `(a  !important`); jsdom keeps
  it in the value, with no priority. parseInto now checks that the `!` is
  at the top level (openAt) where blocks nest.
- Keeping a custom property's comments for reserializeCustom hid a
  priority with comments after or inside it (`a !important /* c */` lost
  its priority, `a !/**/important` read `a ! important`). customPriority
  finds it on the text with its comments blanked and writes `!important`
  after the comments before it; in the style attribute and cssText too,
  where `a !/**/important` was kept as written on main.
- `(a \); color: red` at the end of a sheet went to the plain splitter,
  which took the escaped `)` as the closer and split at the `;`. A source
  with a backslash now takes the nested splitter too.
Also found: in 29 and later's sheets a `!` inside a block keeps a custom
property's value as written (`(a  !b)`, closed or not; warpdom collapsed
the spaces, on main too); reserializeCustom now gives up there. The new
work runs only for a value with a priority and a block, a custom property
with a comment, or a source with a backslash.

Third review (Copilot, both reproduced on 27.4.0 to 30.1.3):
customPriority cut the value where the priority's whitespace started on
the blanked text, which also crossed the comments before the `!`
(`--v: a/**/!/**/important` read `a`; jsdom keeps `a/**/`). It now cuts at
the `!` and trims only whitespace. And an `!important` inside a comment
that runs to the end (`--v: a /* !important`, at the end of a sheet or in
the style attribute) was the priority; jsdom keeps it in the value.
parseInto now skips a priority whose `!` is inside a comment (insideComment,
run only for a value with a comment).

Fourth review (Copilot, reproduced on 27.4.0 to 30.1.3): customPriority
returned early when the raw text ended in `!important`, so in `--v: a
!important /* !important` the one inside the comment was found, rejected,
and the real one before it lost (jsdom: `a`, important). It now looks on
the comment-blanked text whenever the value has a comment.

Fifth review (Copilot, reproduced on 27.4.0 to 30.1.3): openAt read a
string to its closing quote, so in `--v: url("a\nb) !important` (a real
line break) the `(` stayed open and the priority stayed in the value, a
regression from main. A line break now ends the string there (a bad
string), as the declaration splitters already read it. Found while
measuring, older than this PR (main too), left for #264: a line break
doesn't end a string in `--v: "a\nb !important; color: red` (style
attribute, cssText and style sheets keep everything in --v; jsdom 27 and
later: `"a\nb`, important, and color red), nor inside parentheses
(`--v: (a 'b\nc) !important; color: red`), nor in a style sheet's
`url("a\nb) !important` (the priority stays in the value).

## 2026-11-08: keywords and units in lowercase, jsdom 26 (branch fix/264-jsdom26-keyword-case, #264 item 46)

Surveyed black box on jsdom 26.1.0: every style property, 49 upper-case
keywords and 17 values with units, functions and colors, through
setProperty, the style attribute and a style sheet rule. In an element's
style (setProperty, the attribute), the properties jsdom 26 parses
(JSDOM26_PARSED, JSDOM26_OWN, and the keyword properties
background-attachment, background-repeat, border-style and its sides,
border-collapse, clear, float, font-style) write keywords and units in
lowercase: `width: AUTO` is `auto`, `10PX` is `10px`, `border: 1px SOLID
RED` is `1px solid red`. Generic families are lowercased too (serif,
sans-serif, monospace, cursive, fantasy, system-ui, ui-serif,
ui-sans-serif, ui-monospace, ui-rounded, math; not emoji or fangsong), but
other family names and strings stay as written (`Arial, SANS-SERIF` is
`Arial, sans-serif`). In font, the words up to the size are keywords.
`calc()`, `url()` or a gradient not in lowercase is invalid (`CALC(1px)`,
`URL(a.png)` read `''`); color functions are not (`RGB(` is fine).
background-image lowercases `NONE` alone (`NONE, NONE` stays). Rules keep
the case. cssstyle 4.3.1 on its own differs (`width: 10PX` is invalid,
`float: LEFT` kept), so this applies with cssstyle 4.4 and later, as the
other jsdom 26 rules do. css.js jsdom26Case, before jsdom26Numbers in
declaredValue.

Survey differences, before -> after: keywords 128 -> 19, units and
functions 193 -> 22. What is left also differs with lowercase input
(#264 item 77): border-*-style none and hidden, contain in width and
height, float: top and font-style: left are invalid in jsdom 26; font of
a size alone (item 63); calc() simplified in border widths, line-height,
flex-grow and background; font's longhands listed in an element's
cssText.

Performance (Node 22.17.1, 5 alternating runs, medians, 26.1.0 profile,
two setProperty writes each): cache misses in lowercase 2,661 -> 2,711 ns
(noise), in upper case 2,600 -> 2,742 ns (the value is now read as a
valid lowercase one, as lowercase misses are), cache hits 194 -> 197 ns
(noise). A first version used a regular expression replace and a
function scan for every value (3,427 ns); ASCII text without quotes or
parentheses now takes toLowerCase().

Review (#289): function-like text in a string is no function
(`"URL(Font)", SERIF` is `"URL(Font)", serif`), but var( after
whitespace in a string is a var() to jsdom, so the value keeps its case
(`"a var(--face)", SERIF`; hasVarFunction). font splits words at any
whitespace with a function as one word, and a function can be the size
or the line height (`calc(12px) Arial`, `12px/calc(1EM) SERIF` is
`12px / calc(1em) serif`); escaped commas stay in a family name. Font
writes 10,831 -> 11,018 ns (noise). Left for item 77: jsdom 26 simplifies
calc() in font (`calc(12px + 1px)` is `calc(13px)`) and rejects a line
height calc() with spaces (`12px / calc(1em + 2em)`); an escaped comma
in a family name is invalid there.
Second review: font's words are split by a scan that tracks
parentheses and strings (fontWords; a function nested at any depth is
one word), and only a slash outside parentheses starts a line height
(`calc(1PX + 1EM * calc(1VW / 1VH)) / 1EM SERIF`). Font writes 10,632
-> 10,205 ns (noise).

Third review: a unitless zero size (`0 Arial`, `BOLD 0 SERIF`, `0/1EM
Arial`) marks where the families start when no size has a unit; in a run
of zeros the last is the size (`0 0 Arial`). Only the family's case is
compared: jsdom 26 also reads the zero as `0px` and takes a leading `0` as
a weight, as on main (#264 item 83). The extra check runs only when no size
word is found.
Fourth review (Copilot): the size search ran into the family list, so
`.0 Arial, Large` took `Large` as the size and lowercased both families.
The size is now looked for only up to the first word with a comma outside
strings and parentheses (`0 Large, Arial` still takes `Large` as the size,
as jsdom 26 does).
Fifth review (Copilot): a zero with an exponent (`0e0 Arial`, `BOLD 0e-1
Arial`) was no zero size, so the family was lowercased; FONT_ZERO_WORD
takes an exponent now. A size keyword after a family (`.0 Arial Large`)
stays the size: jsdom 26 reads it so (`0 large`, font-size large, Arial
dropped; that last part is #264 item 83).
Sixth review (Copilot, both reproduced on 26.1.0): the mask that hides
strings took an escape of any character but a line break, so `"A\`
LF `URL(Font)", SERIF` showed `URL(` outside the string and was dropped;
QUOTED_STRINGS now takes `\[\s\S]`. And with no space after a comma
(`0 Large,Arial`) the size keyword and the next family were one word, so
`Large` kept its case; fontWords now ends a word at a top-level comma
(jsdom 26 then drops the backslash before a line break: #264 item 92).
Seventh review (Copilot, "needs a closer look": quadratic regular
expression work on malformed values): lowerOutsideStrings's regular
expression retried `url\([^)]*\)` from every `url(` without a `)`, and a
string pattern from every quote that does not close; `width:
Aurl(url(...` with 20,000 `url(` took 558 ms (1 ms on main). It is one
pass now: a `url(` without a `)` after it means no later one has one, and
a string that runs to the end means no later one of its quote closes, so
each scan runs to the end at most once (a string broken by an escaped
line break does not set that, as a later one may still close). 400,000
random values give the same result as the regular expression; 1 ms on
20,000 `url(`, and the other shapes scale linearly, as on main.

## 2026-11-09: a zero with an exponent in the border shorthands, jsdom 26 and 30 (branch fix/264-jsdom26-zero-exponent, #264 item 73)

Black box, 26.1.0 and 30.1.3: in border and its sides a unitless zero with
an exponent is a 0px width, as 0 is (`border: 0e0 solid` is `0px solid`;
`0e1`, `0e-1`, `+0e0`, `-0e0`, `0.0e0`, `0E0`, in any position;
`border-top: 0e0` is `0px`). `0e+1` and `00` stay invalid, and
`border-width: 0e0` already read `0px`. warpdom wrote `0`. borderValue now
reads such a width as a zero in those versions (Number first, so the
regular expression runs only for a zero).
Bench (node 22.17.1, 5 interleaved runs, medians, ns per border
setProperty): spec 110 -> 107, jsdom 26 225 -> 227 (noise).

Measuring it showed the other versions differ (#264 item 91): 27 to 29
reject `0e0` as a length everywhere (29 throws a TypeError from
setAttribute for the border shorthands), and 25 rejects exponents and
`0.0` in border.

## 2026-11-08: strings in a value, jsdom 27 and later (branch fix/264-canonical-string, #264 item 60)

Surveyed black box with every style property (27.4.0, 28.1.0, 29.1.1,
30.1.2, 30.1.3; cssstyle 5.0.0, 5.3.7, 6.0.0 and 6.2.0 on their own),
through setProperty, the style attribute, a rule and the accessors:
- From 28, a value that is one string is written as a CSS string in the
  properties that take one (content, animation-name, list-style-type,
  text-overflow, grid-template-areas, font-feature-settings,
  hyphenate-character, text-emphasis-style and others; css.js
  STRING_VALUED): double quotes, escapes read, an escaped line break
  removed, an unclosed string closed (`'x'` and `"\78"` are `"x"`). 28
  escapes only the quote (`"a\\b"` is `"a\b"`, a control character
  stays); 29 and later serialize as CSSOM does (`\\`, `\a `, `\1 `,
  NUL as U+FFFD). quotes, two strings and values with more than a string
  (`"x" counter(a)`, `inside "x"`) stay as written.
- From 27, the strings in font-family and font are written so (`'Open
  Sans', serif` is `"Open Sans", serif`), with the quote escaped and
  backslashes dropped (`"a\\b"` is `"ab"`), as quoteFamily already wrote
  names of several words; a list with var() stays as written.
- An escaped NUL or a backslash at the end is removed before 30 and is
  U+FFFD from 30 (setProperty, the style attribute, rules; the accessors
  differ, below). An unclosed string that ends in an escaped quote is
  that quote alone (`"ab\"` is `"\""`), in every version.
- A raw line break in a string makes it invalid (27 to 30); 27 keeps an
  unclosed one string as written (`content: "abc`).
css.js stringsWritten (before the grammar, from declaredValue in jsdom
27 and later) with readCssString and cssString; quoteFamily writes a
single-quoted name without escapes. Survey differences, main -> branch,
setProperty: 27 1,657 -> 1,611, 28 527 -> 367, 29 543 -> 361, 30 and
30.1.3 381 -> 221 (the style attribute and rules alike). Left (logged on
#264): about 25 properties that reject any string (cursor, d, nav-*,
animation-range, voice-pitch; warpdom does not check them), two strings
in voice-family (invalid), a raw CR LF in a font-family string (`"a b"`),
jsdom 30's accessors (NUL, an escaped NUL and a backslash at the end as
in 29), and the sheet parser (an escaped
quote outside a string drops the declaration; 27 and 28 throw for an
unclosed string in insertRule).

Performance (Node 22.17.1, 5 alternating runs, medians, default
profile): a font-family cache miss with a string 536 -> 600 ns
(double quotes) and 537 -> 640 ns (single quotes), the check for
unclosed strings and escapes (stringsWritten) and the quote change; a
first version that read every string with a loop cost 200 ns more.
content misses 6,374 -> 6,473 ns (noise), other misses and cache hits
unchanged, bench:hot within noise (no style member there). A value with
a string is read once per value (the cache), so this is the first write
of each family list; jsdom compatibility needs the rewritten form.

Review (#291): 28's form of a string whose text ends in a backslash is
not a closed string (`content: "a\5c"` is `"a\"` in jsdom 28.1.0), so
it is final, not checked against the grammar again (STRING_FINAL);
stringsClosed scans once (a list of 200 single-quoted names: 534 -> 525
us, noise: the rest of the family code dominates).

Third review: a slash in a family string is no line height's.
parseFont spaced the first slash anywhere (`12px "a/b"` was `12px "a /
b"`, on main too; with this branch `'a\2f b'` became that as well). It
now spaces only the first slash outside strings (spacedSlash). The same
check showed that jsdom writes a newline in a font family as a space only
without a line height: `12px/1.5 "a\A b"` and `12px/normal "a\A b"` keep
it. The family test also runs each value after `12px/1.5`. Font writes
10,021 -> 9,955 ns (noise).

Fourth review (Copilot, three findings, all reproduced on 27.4.0 to
30.1.3):
- A family list with `notvar(` in a string (`'a\62 cnotvar(x)'`) was kept
  as written, as if it had var(); jsdom writes `"abcnotvar(x)"`. And a
  string-valued property with var() in its string (`content: 'a
  var(--x)'`, with a raw newline before var( too) had its string rewritten
  or was dropped; jsdom keeps it as written. Both now ask hasVarFunction.
- A slash inside a function (`calc(12px / 2)`) counted as a line height's.
  Only a top-level slash does now. Checking it showed more: jsdom turns a
  newline, CR or form feed into a space only in the first family, when it
  is a string (`12px Arial, "a\A b"` keeps the newline; `12px "a\D b"`
  is `"a b"`), and with a function before the families such a string
  drops font (`calc(12px) "a\A b"`, `12px/calc(2) "a\C b"`). A tab stays.
Left (#264 item 90): jsdom evaluates calc() in font and font-size
(`calc(12px + 2px)` is `calc(14px)`; warpdom keeps it), and in a style
sheet a bad string with var() takes the rule's `}` into the value.

## 2026-11-08: a comment inside a value, jsdom 27 and later (branch fix/264-inner-comments, #264 item 61)

Black box, 27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3 (every style
property; setProperty, the accessor, cssText, the style attribute and a
style element):
- A property whose value jsdom keeps as written keeps a comment between
  its tokens as written: `border-radius: 1px/**/2px`, `container-name:
  a /* x */ b`, `will-change: a/**/,b`, `content: "a"/**/"b"`. This holds
  on every declaration path from 27, and in style sheets from 29 (27 and
  28's sheets drop the comment, as warpdom already did). warpdom wrote a
  space for each comment (`1px 2px`, or `1px   2px` with spaces around it).
- A property jsdom serializes reads the comment as a space, as before
  (`margin: 1px/**/2px` is `1px 2px`).
- `border-spacing` and `background-size` write each run of whitespace as
  one space and a comma as `, ` (`1px  2px ,  3px` is `1px 2px, 3px`), but
  not in a value with var(). warpdom kept them as written.

Design: innerComments(name, value) finds the comments outside strings,
escapes and unquoted url()s. With none between tokens it returns null.
Otherwise it reads the value with each comment as two spaces and asks
declaredValue: a property that keeps text as written returns that text
unchanged (two spaces stay two), and one that serializes it does not. The
value is then kept with only its leading and trailing comments removed.
writtenValue (setProperty, the accessor) and commentedDeclarations (the
style attribute, cssText, sheets from 29) use it, and parseInto accepts
the kept value. The doubled-space probe needs warpdom to collapse spaces
wherever jsdom does; a survey of every property with `1px  2px`, `a  b`,
`1px  2px red` and `a  ,  b` found only border-spacing and
background-size, fixed here.

Left (#264 item 84): jsdom 27 keeps leading and trailing comments in
setProperty and the accessor (`/**/1px`); background, background-position
and background-size reject `1px/**/2px`; `font-family: a/**/b` is `ab`;
voice-family and animation-range-center drop a leading or trailing
comment; calc() with comments or spaces in border-spacing and
background-size (`calc(1px  +  2px)` is `calc(3px)` in 30, invalid before).

Bench (node 22.17.1, 5 interleaved runs, medians, ns per write): setProperty
border-spacing 670 -> 684, setProperty width 526 -> 541, cssText 1,592 ->
1,597 (noise); a cssText with `border-radius: 1px/**/2px` 1,382 -> 1,784
(+29%). That path now probes the value through declaredValue instead of
writing spaces for its comments, and only a value with a comment between
tokens takes it.

Review: a priority with comments around or inside it (`1px/**/2px
!important/**/`, `!/**/important`) was not found, so the value lost its
comment (`1px 2px`). commentedDeclarations finds the priority on the text
with its comments blanked to spaces of the same length (blankComments),
cuts the value at the `!`, and keeps the comments before it, as jsdom 28
and later do (`1px/**/2px/**/ !important`, `1px/**/2px /* a */ /* b */
!important`). parseInto keeps them too for a declaration with a priority.
jsdom 27 drops the priority there instead (#264 item 84).

Second review (Copilot): blankComments read the `/*` in an unquoted url()
as a comment (`content: "a"/**/url(a/*b.png) !important`), blanked the
priority with it, and lost the inner comment. It now skips an unquoted
url() as one token, as innerComments does. Two older cases found on the
way go to #264: a trailing comment after a value of more than one part
stays in jsdom 27 and later (`"a" "b"/**/`, item 87), and jsdom 28's sheets
lose every rule after a `/*` in a url() (item 88).

## 2026-11-08: a long comma list in the grammar matcher (branch fix/grammar-repeat-linear)

Found while checking the #289 review (Copilot asked for a closer look at
malformed values that rescan): `font: 12px` with a long family list,
written to an element whose font-family was set first, took 78 ms for
250 families, 3.6 s for 1,000 and 27 s for 2,000 (every profile, main
too). Profile: matchRepeat's union, from checkValue.
- The font grammar (webref) ends in `<'font-family'>#`, and font-family is
  `[ <font-family-name> | <generic-font-family> ]#`: a comma list of comma
  lists, which a long list can split in quadratically many ways.
  matchRepeat reads such a list (X# of X = Y#, both unbounded) as Y#,
  which accepts the same values.
- matchRepeat collects the ends it finds in a set and sorts them once,
  instead of a union (copy, set, sort) per repetition.
2,000 families: 27 s -> 1.7 ms. Test: "declarations: a long family list
is matched quickly" (26.1.0, 30.1.3 and the latest profile; 26.7 s
before).

Bench (node 22.17.1, 5 interleaved runs, medians, ns per uncached
setProperty): font 9,059 -> 6,720, font-family 2,989 -> 2,680, box-shadow
8,805 -> 8,485, transition 5,156 -> 5,032, grid-template-columns 5,662 ->
5,566.

Found at the same time (#264 item 86): jsdom 29 to 30.1.3 drop a repeated
family name in font (`12px A,B,A` is `12px A, B`) but not in font-family;
jsdom 26 rejects a family list with a repeated name in both.

## 2026-11-08: a javascript: URL given to location runs, document.location = url (branch fix/264-location-javascript-url, #264 item 75)

Black box, jsdom 20.0.3, 22.1.0, 25.0.1, 26.1.0, 27.4.0, 28.1.0, 29.1.1 and
30.1.2 with runScripts 'dangerously': a javascript: URL given to location
(location.href, assign(), replace(), window.location =, document.location
=) runs as a script in a later task, as a link's does; the scheme in any
case, the source percent-decoded, location.href and history unchanged. A
string result (`javascript:'x'`, `""`, a template) reports "Not
implemented: string results from 'javascript:' URLs" (every version; 25
and 26 print its stack), for a link too; numbers, objects, `new
String()` and undefined report nothing. An exception is reported as a
link's is. Without runScripts or with 'outside-only' nothing runs
(warpdom always runs scripts, as Vitest's jsdom environment). warpdom
ignored the URL (navigation.js said jsdom did too; it doesn't, in any
version measured) and ignored a string result. navigate() now queues
runJavascriptURL, which reports a string result; runInWindow returns the
script's result.

Found on the way: document.location had no setter in warpdom, so
`document.location = url` threw in strict code. jsdom forwards it to
location.href ([PutForwards=href]) and throws a TypeError ("Property
'location' is not an object") on a document without a window. Added on
Document.prototype; jsdom has it as an own, non-configurable property of
each document ([LegacyUnforgeable]), which warpdom does not model (a
per-document property costs every document; nothing seen depends on it).

Performance (Node 22.17.1, bench:load, 5 alternating runs in the same
worktree, medians, origin/main -> this): cold load 28.8 -> 28.5 ms, first
window 2.49 -> 2.50 ms, next windows 0.227 -> 0.227 ms: noise. Tests:
history.test.js "a javascript: URL given to location runs" (25, 26, 27,
29, 30) and "document.location = url navigates" (25, 26, 30).

Review (Copilot, CodeRabbit): jsdom queues the script on the host's timer
looked up when queued (setTimeout to 29, setImmediate in 30), so fake
timers installed after the window hold it back; warpdom used the window's
own timer, for links too. Both now go through hostTimeout on the top
window (queueJavascriptURL). In a removed iframe a link's script never runs
(every version), and one given to location runs in 25 to 29 but not in 30
(black box, 25.0.1, 26.1.0, 27.4.0, 29.1.1, 30.1.2, 30.1.3). Tests: "a
javascript: URL of a removed iframe" (25, 26, 29, 30), "a javascript: URL
waits for the timers installed after the window".

Second review (Copilot): the jsdom 30 profile queued the script on
setTimeout although jsdom 30 uses setImmediate. With only setTimeout faked
after the window, jsdom 30.1.2 and 30.1.3 run the script at once, and with
only setImmediate faked they hold it (links and location alike); 25.0.1,
26.1.0 and 29.1.1 the other way round. queueJavascriptURL now uses the
global's setImmediate, looked up when queued, on the jsdom 30 profile, and
setTimeout where there is none (an edge runtime). Test: "a javascript: URL
waits for the setTimeout / setImmediate installed after the window" (29.1.1
and 30.1.3, each also checking that the other queue does not hold it).

## 2026-11-08: an escaped CR LF in a string, jsdom 27 to 29 (branch fix/264-escaped-crlf-url, #264 item 69)

Black box, 27.4.0, 28.1.0 and 29.1.1 (the style attribute, cssText, a
style element): a backslash before CR LF in a string is one escaped
newline, so the string goes on after it. warpdom's declaration splitter
(splitDeclarations) and stringEnd skipped only the CR, so the LF ended
the string as a bad string and the closing quote opened a new one that
ran past the next `;`. `--x: url('a\` CR LF `b'); color: red` was one
declaration with the rest of the block in its value, and
`background-image: url('a\` CR LF `b'); color: red` dropped everything
from there on. jsdom reads `url("ab")` there and keeps `color: red`.
jsdom 30 turns CR LF into LF first (#282), so 30 already matched.

`content: 'a\` CR LF `b'` is `"ab"` in 28 and 29, #291's string rule; that
branch adds it to this test.

Bench (node 22.17.1, 5 interleaved runs, medians, ns per cssText write on
the jsdom 29 profile): plain 1,462 -> 1,455, with strings 3,650 -> 3,715
(noise).

## 2026-11-08: keywords, boxes and sizes in the background shorthand, jsdom 27 and later (branch fix/264-background-keywords, #264 item 47)

Black box, 27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3 (style.background,
setProperty and cssText; the accessor, getPropertyValue, the longhands and
cssText):
- A value of initial values only (`REPEAT`, `SCROLL`, `0% 0%`, `top left`,
  `10px 20px` in 27 to 29) sets them as the eight longhands; `none` and
  `transparent` stay as written.
- `text` and `border-area` are clip boxes only: alone, `padding-box text`;
  after another box, that box is the origin. One box is both; two equal
  boxes are written once; `padding-box border-box` is left out. 27 and 28
  write one box twice (`content-box content-box`) and reject two different
  ones.
- The boxes come before the attachment (`content-box fixed`).
- A size of `auto` is left out, and so is a second `auto` (`10px auto` is
  `10px`, in the longhand too).
- 27 and 28: the `background` accessor (not getPropertyValue or cssText)
  reads a layer without an image as its color alone (`red repeat-x` is
  `red`, `fixed` is `''`).

Fuzzed (1,500 values from keywords, boxes, positions, sizes, images and
colors, set and attribute, five profiles): 4,868 differences from jsdom on
main, 120 here, none new. Left (also on main), logged as #264 item 76:
jsdom 30's accessor writes `transparent` for the last layer's color in a
list; two clip-only boxes in one layer; 27 and 28 longhands after a lost
two-value position; `-0` and `00`; CSS-wide keywords (27 and 28 write
`initial initial ...`, 29 and later keep `INITIAL`).

Performance (Node 22.17.1, 5 alternating runs, medians, 200,000 set and
get pairs over six values): jsdom 30 28 -> 61 ms, 27.4.0 31 -> 70 ms.
Per value (50,000 pairs): unchanged on 30 except a value of initial values
only (7 -> 43 ms); on 27 other values 8-9 -> 10-13 ms. Reason: a value of
initial values is eight declarations instead of one, as jsdom stores it
(rare in tests); the 27 and 28 accessor reads the color from the written
value (the image is first and the color last), falling back to the
longhands only for parentheses that are not a url() or gradient first
and for CSS-wide keywords (checked against the longhand reading on 22,000
values: the 4 differences were a bug of the longhand reading, the fast
path matches jsdom).

Review (#288): the jsdom 27 and 28 accessor reads one layer with a
comma in a color function as its color too (`fixed #ff0000` is
`rgb(255, 0, 0)`; hasLayerComma, a scan without allocation: a read of
two layers 18 -> 42 ns, `fixed rgb(1, 2, 3)` 17 -> 325 ns, now through
the longhands, where it returned the wrong value before). A computed
style's background of initial values alone (`repeat`, `scroll`, `0% 0%`)
reads '' in the writable profiles (jsdom 27 and 28.0.0, as on el.style)
and throws NoModificationAllowedError from 28.1.0; the branch had dropped
the write. Still different there, on main too: the error's message, and
a computed style's longhands after a background write.

## 2026-11-07: jsdom 26's own value rules (branch fix/264-jsdom26-numbers, #264 items 56, 58, part of 46)

Surveyed black box on jsdom 26.1.0: every style property warpdom knows,
setProperty, with numbers (01, 00, 001.5, 01px, 1e39, 1e400, 1e400px,
-1, 2, 150%, 1e20, 1e21, 0.5e1, 01 1px) and ordinary values (1px, 2,
-1, bold, x, 10%, 1 2, auto, normal, AUTO, 0, 1.5em). Found:
- A number with a leading zero before a digit (01, 00, 00.5, 010) or an
  exponent with a plus (1e+1) is invalid in the properties jsdom 26
  parses, inside rgb() too, not inside calc(); a trailing dot is valid
  (1. is 1). The others keep it as written (z-index: 01).
- flex-grow, flex-shrink, flex-basis, font-weight, font-variant and
  border-spacing are checked with rules of their own: font-weight 0 to
  1000 and normal, bold, bolder, lighter (no calc()); font-variant
  normal, small-caps, none and font-weight's numbers; flex-grow and
  flex-shrink a number not negative, or calc(); flex-basis and
  border-spacing a length, negative too (flex-basis also auto, content,
  max-content, min-content, not fit-content); keywords in lowercase.
  warpdom checked none of them (an earlier decision left them out because
  jsdom 26 took values outside their ranges; the rules above model that).
- opacity is clamped to 0 to 1, a percentage to 0% to 100% (2 is 1,
  1e400 is 1, -1% is 0%).
- border, its sides, background and flex reject a number that serializes
  with e+ or as Infinity (1e39px, 1e400, 1e21); width keeps 1e+39px.
css.js jsdom26Value (from versionedValue, jsdom 26 profile only). Survey
differences, before -> after: numbers 173 -> 4, ordinary values 61 ->
16. Left: keywords in lowercase in the other properties (width: AUTO;
#264 item 46), a font of a size alone (font: 1px is valid in jsdom 26;
item 63), font-family: x (item 62).

Performance (Node 22.17.1, 5 alternating runs, medians, main 6f4a677 ->
this, 26.1.0 profile): writes of new width, opacity, flex-grow and margin
values (each a cache miss) 1,010 -> 989 ns (noise). Tests:
css-profiles.test.js "jsdom 26's own value rules" (121 values,
setProperty and the attribute); "numbers as written or canonical" runs
on jsdom 26 unfiltered.

Review (Copilot, CodeRabbit): the rules are cssstyle 4.4's and 4.6's
(jsdom 26 installs 4.6.0); cssstyle 4.3.1, measured on its own, has none
of them (border-spacing: 0 stays 0, font-weight: x is kept), so they apply
only when the profile's cssstyle is 4.4 or later (colorKeywords is not
'css2'). The reread check looks at numbers only, not strings or url()s
(url(sprite+hover.png) was invalid). The number scan skips an escaped
quote in a string and reads a number after a hyphen in a name as part of
the name (Font-01 Sans). Found: cssstyle 4.3.1 keeps numbers as written
where warpdom's 4.3.1 profile writes them canonically (font-weight: 01,
width: 1.px; #264 item 64); jsdom 26 rejects a family string with an
escaped quote ("A\\"1"; item 62).

Second review (Copilot): jsdom 26 writes a number as Number() does, so
an integer of 22 digits or more has an exponent (width:
1000000000000000000000px is 1e+21px; flex with one is invalid, as with
1e21); jsdom26Numbers writes it so before the rules. border and its
sides drop a width that overflows and keep the rest (1e21px solid red is
solid red; was invalid), invalid when nothing is left. The number scan
skips escapes and strings in url() and calc() (url("icon\\)01.png") was
invalid). Performance: 5 alternating runs, medians, 26.1.0, a write of a
new value each time: 930 -> 942 ns (about 1%, noise level); values
shorter than 22 characters skip the new step unless they are a border.
Third review (Copilot, CodeRabbit): the big-integer step runs only for
properties jsdom 26 parses, not with var(), and leaves strings, url()s
and numbers with a leading zero alone, as jsdom 26 does (z-index, --id,
content strings, url(a/1000000000000000000000), var(--Infinity) in a
border kept as written; 0000000000000000000001px invalid). A duplicate
flex-basis key in the test table had hidden 13 cases; merged (they pass).
Performance unchanged (934 -> 929 ns, noise).

Fourth review (CodeRabbit): the url() skip stopped at an escaped `)`, so
the digits after it were rewritten (`url(a\)/1000000000000000000000)`
became `url("a)/1e21")`); it now skips escapes, as jsdom 26 keeps them.
Only values of 22 characters with 22 digits reach it, so no benchmark.

Fifth review (Copilot, CodeRabbit): opacity is left to its own clamp (1
followed by 400 zeros is 1, as jsdom 26 has it; the step had made it
Infinity, invalid), and a border drops only a number with a unit that
overflows (`solid notInfinity`, `Infinitypx solid red` and `1e21 solid red`
are invalid, as in jsdom 26; they had become `solid`). Not changed: a
quoted url with a parenthesis in `background` (`url("a)1e+1.png")`,
`url(a\)Infinity.png)`) is invalid in jsdom 26 too, with or without a
number (rows added). jsdom 26 evaluates calc() in flex-grow and
flex-shrink (`calc(2 * 3)` is `calc(6)`, `calc(1) bold` is `calc(1 bold)`);
warpdom keeps them as written, as before this branch: #264 item 71. Both
changes are on paths only long values and borders reach; no benchmark.

Sixth review (Copilot): an integer past Number (1 and 400 zeros) had
become the word Infinity, which nothing reads as a number; it is written
1e400 now, so it reads as 1e400 does in jsdom 26 (flex-grow Infinity,
width Infinitypx, a border width dropped). A negative overflowing border
width is invalid in jsdom 26, as a negative width is (`-1e21px solid red`);
warpdom had dropped it.

Seventh review (Copilot): the exponent is at least 309, as 2 and 308
zeros is past Number while 1e308 is not (it had been 1e+308).

Copilot summary on the seventh round: the border filter split on spaces
only and dropped any overflowing number with letters. In jsdom 26 any
whitespace separates (`1e21px\tsolid red` is `solid red`), only a length
is dropped (`1e21deg solid`, `1e21zz solid red` invalid), and the dropped
width still takes the width's place (`1e21px 1px solid red`,
`1e21px thin solid`, `1e21px 1e21px solid red` invalid). Border writes
without a digit before an e skip the split now. Border writes, jsdom 26
profile, 5 runs interleaved, median ns per write: 429 before, 424 after
(noise).

Eighth review (Copilot): 21 nines is 1e+21 through Number(), and jsdom 26
rounds every integer past 2 ** 53 so (9007199254740993px is
9007199254740992px, 123456789012345678901px is 123456789012345680000px);
warpdom had kept integers below 22 digits as written. The step now takes
integers from 16 digits (decimals were already rounded). Values of 16
characters or more reach it; median ns per write, 5 runs interleaved:
border writes 422 before, 422 after; long values (background, font-family,
flex-grow, margin) 581 before, 553 after (noise).

Copilot summary on the eighth round (dropping a width skipped the number
checks): a dropped border width must be a number jsdom 26 reads
(`01e21px solid red`, `1e+21px solid red` invalid; `1.e21px solid red` is
`solid red`, which warpdom had made invalid). jsdom 26 also rejects a
leading zero in an exponent everywhere (`width: 1e01px`, `1e-021px`,
`flex-grow: 1e01`; `1e0` is read), which warpdom read as 10px: added to
JSDOM26_NUMBER. The changes are a regex and a check on a dropped width
only; no benchmark. jsdom 26 keeps `calc(1e01px)` as written where
warpdom writes `calc(10px)`: #264 item 72.

Copilot summary on the ninth round: the dropped width took only the
units LENGTH reads, not 1e21dvh, 1e21svw or 1e21lvh (`solid` in jsdom
26), and calc() did not count as the second width (`1e21px solid
calc(1px)` invalid in jsdom 26). Fixed. To end the rounds of single
cases, two probes compared every combination with jsdom 26.1.0: 13,454
border and border-left values (three parts from 31 widths, styles and
colors) and 5,040 number spellings (sign, mantissa, exponent) in 14
properties. Both show no difference. A smaller copy is a parity test
("number spellings and border parts in combination", 62 ms).

Copilot summary on the tenth round: the unit list lacked the viewport min
and max units (`1e21dvmin solid` is `solid` in jsdom 26), and a zero
spelled `0.0`, `.0`, `-0` or `0.` did not count as a second width
(`1e21px solid 0.0` invalid). Fixed; the border probe, with these added
(41 parts, 23,534 values), shows no difference. `border: 0e0 solid` is
`0px solid` in jsdom 26 and `0 solid` in warpdom, on main too: #264 item
73.

Copilot summary on the eleventh round: a decimal written out
(`1000000000000000000000.5px solid red`, `999999999999999999999.9px
solid`) missed the border step, whose fast check looked for an exponent
only; jsdom 26 drops it (`solid red`), warpdom had made it invalid. The
check takes 21 digits too (one more regex test on a border write; no
benchmark). Probes with written-out decimals added: 28,350 border values,
6,720 number spellings, no difference.

## 2026-11-07: a custom property in a style sheet, jsdom 29 and later (branch fix/264-custom-sheet, #264 item 59)

jsdom 29.1.1 to 30.1.3 re-serialize a custom property's value when they
read it with its sheet (a <style> element, insertRule, an @media rule's,
replaceSync), so computed values too, and reading that rule's
style.cssText shows it so; assigning style.cssText, setProperty and
inline styles keep it as written, as jsdom 26 to 28 do everywhere and
warpdom did. Measured black box, token by token:
whitespace and comments between two tokens are one space, or none for
the pairs in custom-value.js DROPS (a , b is a,b; 1px +2px is 1px+2px;
1% a is 1%a; a "s" is a"s"; a #h keeps its space), none at a block's
start or end (f( a ) is f(a), [ a ] is [a]; between tokens inside it the
same pairs apply: f( a b ) is f(a b)); + or - then + or - keeps two spaces;
strings are double-quoted with escapes decoded ('a' is "a", "\41" is
"A", a control character as \hex, a space after it only before a hex
digit or a space); urls unquoted (url( "a b" ) is url(a\ b)); idents,
numbers and hashes keep their spelling (\61 b, 1E3px); a {} block, a
bad url (a quoted url with more than its string too) or string, an
unclosed block, a colon or an at-keyword anywhere
(f(@k x), (a : b)) keeps the value as written. An escaped CR, CR LF or
form feed continues a string like LF; a backslash before CR or form feed
is no escape outside strings (a bad url). Nesting deeper than 1,000
blocks, or a stack too small for it, keeps the value as written (PR
review). The
DROPS table is the measured grid (30 token kinds each side, the same on
29 and 30), reduced to token kinds. css.js parseInto runs it for a
custom property read with its sheet (not a replay) in spec mode or under
compat.customReserialized (29; 30.1 and later have no style surface, so
spec mode stands for them). 29.0.x is not measured.

Not done, logged in #264: jsdom 29 and later read a ! then an ident as
!important (--x: a !b is a !important) and drop a declaration with
another ! (a !, a !b c), in sheets and inline; jsdom 26 to 28 read / *
in a sheet as a comment's start (/*), drop a custom property with a {}
block, and collapse \61  b to one space; jsdom 29 reports a sheet with
a bad url, a colon or an at-keyword in a custom property as not parsed
(a console error). Also logged: an unclosed block in a custom property
takes the rule's closing } into the value in jsdom ((a b } is the value
of .x { --v: (a b }), and on 27 to 29 warpdom's declaration splitter
takes the ; into url('a\ CR LF b').

Performance (Node 22.17.1, 5 alternating runs, medians, main e85cf4f ->
this, 30.1.2 profile): a <style> of 200 rules with three custom
properties each (a shadow with rgba(), a font list, 4px), parsed and
read in a new window, the same sheet every run (as a suite reads it)
1,392 -> 1,407 us (noise; results are cached by value, 2,000 entries);
every value new 1,521 -> 1,801 us (+18%, about 0.7 us a custom property
that is not plain): the price of tokenizing it, paid only for custom
properties in sheets on 29 and later. Plain values (4px, 0 auto, #fff)
skip the tokenizer (a regular expression). Cold load, this worktree with
and without the change: 25.97 -> 26.54 ms (the runs without it ranged
25.8 to 31.0). Tests: css-profiles.test.js "a custom property in a style
sheet" (parity 26 to 30.1.3: the sheet, its cssText, @media, computed,
insertRule, replaceSync but on 26, a rule's cssText, setProperty,
inline) and "kept as written (jsdom 29 and later)".

## 2026-11-07: a family list with a comma before var(), jsdom 27 and later (branch fix/264-family-var-comma, #264 item 57)

jsdom 27.0.1 to 30.1.3 read a `var()` right after a comma
(`x,var(--f)`, `x ,var(--f)`; not `x, var(--f)`, `x,(var(--f))` or a
list that starts with `var()`) as a family of its own: the list is
written as one without var(), with ", " between families, names of
several words quoted and a generic keyword first invalid
(`x,var(--f),Times  New Roman` is `x, var(--f), "Times New Roman"`,
`serif x,var(--f)` invalid, `x,var(--f) y` is `x, var(--f) y`), through
setProperty, the accessors and sheets. The style attribute, cssText and
`font` drop it. A comment in such a list is removed (`x/**/,var(--f)` is
`x, var(--f)`), as in a list without var(). warpdom dropped them all
(`var(--f)` is no family name). css.js isFamilyVarList: versionedValue
checks the list with each such var() as a name and serializes it as
quotedFamilies does; parseInto skips it outside sheets, except for a
setProperty or accessor value with a comment (asWritten, as in #282);
commentedDeclarations removes its comments. jsdom 26 has rules of its
own here (#264 item 62).

Performance (Node 22.17.1, 5 alternating runs, medians, main 7e59578 ->
this, 30.1.2 profile): style attribute writes 933 -> 944 ns (runs 913 to
986: noise); setProperty of width and color 307 -> 302 ns (noise). Test:
css-profiles.test.js "a family list with a comma before var()" (parity
27 to 30.1.3: setProperty, accessor, attribute, cssText, font, a sheet).

Review (Copilot): a comment in such a list (x/*(*/,var(--f),
x,var(--f)/**/, x,var(--f)/*a*/,y) is removed before the list is read
(withoutComments), as in jsdom; a var() right after a comment
(x,/**/var(--f)) still counts as var() there, kept as written.
`x,var(--f);color:red` keeps `;color:red` in the value, as jsdom 27 and
30 do (answered, no change). Four rows added to the test.
Second review: an escape outside a string (a\/*x*/b, a\"/**/b) starts
no comment or string in withoutComments, as in jsdom 27 to 30.1.3;
isFamilyVarList returns the list without comments, so it is scanned once
(CodeRabbit). Not covered in a sheet: warpdom's sheet parser reads a\"
as a string's start and loses the rest of the sheet (#264 item 70).

## 2026-11-07: CR, FF and NUL in a declaration, jsdom 30 (branch fix/264-newlines, #264 item 55)

CSS Syntax 3 input preprocessing: jsdom 30.1.2 and 30.1.3 read CR LF,
CR and FF in a value as LF, and NUL as U+FFFD, through setProperty, the
style attribute, cssText, insertRule and getComputedStyle, custom
properties too (`container-name: a` CR LF `b` is `a` LF `b`; `a\0b` is
`a\uFFFDb`, valid, where 26 to 29 drop it). The accessors
(`style.containerName = ...`, `style['container-name']`) keep the
characters as written. jsdom 26 to 29 keep them on every path (a
`<style>` element's CR is LF already: the HTML parser). warpdom kept
them everywhere. The preprocessing selectors.js did for selector text
moved to internal.js (preprocessCss); css.js runs it in spec mode in
parseInto (the declaration list, unless an accessor's value or a
replay) and in setPropertyOf. Found and logged in #264: a custom
property in a sheet has its whitespace collapsed and strings
re-serialized in 29 and later (`--x: a  b` is `a b`); NUL in a
`content` string is U+FFFD in 29; an accessor keeps a comment in the
properties jsdom 27 and later keep as written (`containerName =
'a/**/b'`), where warpdom writes a space.

Performance (Node 22.17.1, 5 or 7 alternating runs, medians, the branch
with and without this change, 30.1.2 profile): style attribute writes
(`width: Npx; color: red; margin: 0 auto`, then a read) 905 -> 897 ns
(noise); setProperty of width and color 286 -> 296 ns (+3.3%, about
5 ns a call): three `includes` checks of the value. A regular
expression test cost 7% on the attribute path, so preprocessCss checks
with `includes`. Tests: css-profiles.test.js "CR, FF and NUL in a value"
(parity 26 to 30.1.3: setProperty, attribute, cssText, accessor,
insertRule, computed); "a family name with whitespace after an escape"
no longer skips the attribute column on 30.

Review (Copilot): a rule's value an accessor wrote (rule.style.containerName
= 'a' CR 'b') stays as written in jsdom 30 but is LF in getComputedStyle
in 30.1.2, not in 30.1.3. cascade.js addDeclarations preprocesses a
rule's values under compat.rulesPreprocessed (30.x before 30.1.3); it
runs when the cascade index is built, not per read. Test: "CR in a
rule's value and the computed style" (parity 26, 29, 30, 30.1.3).

## 2026-11-07: a property named like an Object.prototype member (branch fix/css-prototype-names)

Found while surveying jsdom 26's numbers: warpdom's property tables
(css-data.js LONGHANDS, SHORTHANDS, ALIASES; css-grammar.js
PROPERTY_SYNTAX; css.js COMPOSED, RESETS, BORDER_READS) were plain
objects, so `constructor` and `__proto__` were properties.
`style.setProperty('constructor', '1')` threw (`RESETS[name] is not
iterable`) in jsdom 20 to 26 and declared `constructor: 1` in 27 and
later, the style attribute declared it in every profile, and
`getComputedStyle(el).getPropertyValue('constructor')` threw (`name.startsWith
is not a function`) in every profile. jsdom drops them (20 to 26 keep
them in a sheet, as any name; 27 and later drop them there too). The
tables now have no prototype (`__proto__: null` in the literal;
generate-css-data.mjs writes it), as do cascade.js LEGACY_INHERITED and
SHORTHAND_INITIALS. Not modeled: jsdom 20 to 25 give
getPropertyPriority null for these names (an artifact of their own
tables).

Performance (Node 22.17.1): style writes, reads, a style attribute and
a computed read per iteration, 5 alternating runs, medians, main 6f4a677
-> this: 3,767 -> 3,724 ns (26.1.0), 4,220 -> 4,158 ns (30.1.2), noise.
Importing css-data.js 0.68 -> 0.62 ms, css-grammar.js 0.97 -> 0.88 ms
(7 fresh processes each). Cold load: main against this worktree read
26.0 -> 26.8 ms, but an A/A run (the same source in both checkouts) was
as far apart, and this worktree with and without the change, 7
alternating runs, 27.7 -> 27.9 ms (noise). Test: css-profiles.test.js
"a property named like an Object.prototype member" (parity 20 to
30.1.3: setProperty, removeProperty, getPropertyPriority, the attribute,
cssText, a sheet, computed).

## 2026-11-07: numbers as written or canonical, jsdom 27 and later (branch fix/264-numbers-as-written, #264 item 54)

Surveyed black box on 27.0.1, 27.4.0, 28.0.0, 28.1.0, 29.1.1 and 30.1.2:
every style property warpdom knows (743), setProperty, with single
values (01, 1.50, +1, .50, 01px, 01s, 1e1, 1E1px ...) and values of
several parts (01px 1.50px, 01s, 1.50s, a 01s, 01px solid ...). jsdom 27
and later keep the numbers of a value with several parts (space or
comma) as written, except in the properties they parse whole: margin,
padding, border and its sides, border-width, border-spacing, background,
background-position, flex, font (30 also background-position-x and -y).
A single value is canonical (01px is 1px) in 28.1.0 and later; cssstyle
5 (27.0.1 to 28.0.0) writes it canonically only in the 38 properties it
parses (width, height, the box sides, border widths, flex-grow,
flex-shrink, flex-basis, font-size, font-weight, line-height, opacity,
background-size ...) and keeps it elsewhere (z-index: +1,
animation-duration: 01s). flex keeps its numbers as written (01 is
`01 1 0%`), background-size reads each layer on its own (`01px, 1.50px`
is `1px, 1.5px`, `01px 1.50px` stays), and jsdom 30's outline writes a
single number canonically. warpdom wrote every number canonically in 27
to 30. Formatting differences in the survey (both accept, different
text), single values and several parts, before -> after: 27.4.0 1,012
-> 0 and 0 after; 28.1.0 66 -> 30 and 388 -> 6; 29.1.1 36 -> 0 and 0
after; 30.1.2 40 -> 0 and 381 -> 0. Left: 28.1.0 writes the
timeline-trigger-* properties canonically (warpdom keeps them as
written; experimental, 28.1 only). Style sheets and computed values follow the
declared value (checked on 27.4.0, 29.1.1, 30.1.2). Found: jsdom 26
drops a number with a leading zero in the properties it parses
(flex-grow: 01, margin: 01px; #264 item 58).

Performance (Node 22.17.1, 5 alternating runs, medians, main 7e59578 ->
this): writes of new transition, border-radius, z-index, flex and width
values 1,498 -> 1,177 ns (27.4.0) and 1,427 -> 1,164 ns (30.1.2): values
of several parts no longer run canonicalNumbers; width, margin and color
writes (29.1.1) 781 -> 774 ns (noise). Tests: css-profiles.test.js
"numbers as written or canonical" (parity 26 to 30 and 30.1.3, the
accessor, the attribute and a sheet rule; 27.0.1 and 28.0.0 inline).

Review (Copilot): with flex numbers kept as written, `flex: 1e1` left
flex-grow, flex-shrink and flex-basis empty, because the flex expander in
shorthands.js took only plain numbers; jsdom 27 to 30 give `1e1`, `1`,
`0%`. The expander now accepts an exponent and keeps its spelling. Test:
"flex with exponent numbers sets its longhands" (parity 26 to 30.1.3,
inline longhands and getComputedStyle).

## 2026-11-06: a family name of several words in quotes, jsdom 27 and later (branch fix/264-family-quotes, #264 item 53)

CSS Fonts 4: a family name given as several identifiers is the string of
them joined by single spaces. jsdom 27.0.1 to 30.1.3 write it so, in
double quotes, on every path (accessor, attribute, `font` and its
`font-family`, sheets, computed): `Times New Roman` is
`"Times New Roman"`, `x, Open  Sans ,y` is `x, "Open Sans", y`. Every
backslash is removed (`a\62 c d` is `"a62 c d"`, `foo\ bar baz` is
`"foo bar baz"`) and a double quote escaped; a name that is one
identifier once its whitespace is one space keeps its form (`a\62 c`,
`\31  b` is `\31 b`). A name that starts with a generic family keyword
(`serif x`, `UI-ROUNDED x`; `<generic-font-complete>` and
`<generic-font-incomplete>`, not `emoji` or `fangsong`) is invalid there.
warpdom kept all of them as written. css.js quotedFamilies (spec modes)
does the quoting in the pass that puts ", " between families;
css-values.js matchType rejects a `<font-family-name>` starting with a
generic keyword. jsdom 26 has a rule of its own (each word a capital
ASCII letter and one more character of `[A-Za-z0-9-]`: `Times New Roman`
kept, `a b`, `Foo bar` dropped); not modeled, warpdom keeps them. jsdom
20 to 25 keep every one as written, as warpdom does.

Performance (Node 22.17.1, 5 alternating runs, medians, main -> this):
`style.fontFamily` writes in the 29.1.1 profile, a new value each time
(`FontN, Times New Roman, serif`) 3,491 -> 3,647 ns (+4.5%): the quoting
itself (whitespace collapsed, a one-identifier check, the string
written), only for a family list with whitespace and only on a cache
miss; repeated values 116 -> 119 ns (noise). An earlier version split the
list twice (+13.5%); quoting in familyCommas' pass removed that.
isValidValue on 100,000 distinct values 2,886.8 -> 2,866.0 ns (noise);
cold load 26.0 -> 26.2 ms (ranges overlap). Tests: css-profiles.test.js
"a family name of several words" (parity 26 to 30 and 30.1.3, more
values 27 to 30.1.3; 27.0.1 and 28.0.0; many escapes).

Review (Copilot, four findings, all reproduced on jsdom 27, 29, 30): an
escaped `(` stopped the quoting (`a\(b c` is `"a(b c"`); U+00A0 counted
as whitespace (`Foo<NBSP>Bar` stays as written; whitespace here is now
CSS whitespace only); the list was split at an escaped comma
(`Foo\, Bar Baz` is one name, `"Foo, Bar Baz"`); and the value
tokenizer ended a string at an escaped quote, so the serialized
`"a\"b c"` and `"a\"b", c d` were dropped when written again (strings
in every property now skip escaped characters; jsdom keeps `content:
"a\"b"` too). The parity values check each, and a write of each
serialized value reads back the same. Not modeled: jsdom's `font`
shorthand reads U+00A0 in its first family as a space and quotes it
(`12px "Foo Bar"`). The escape-aware split, the edge trim and the
parenthesis check run only when needed: `fontFamily` writes, a new
value each time, main 3,522 -> 3,684 ns (+4.6%, as above), repeated
119 -> 121 ns; cold load 25.8 -> 25.8 ms. Noticed, not changed: jsdom 20
to 25 keep a family list's commas as written (`x,y`); warpdom writes
`x, y` there.

Second review. Copilot: the generic-keyword rule sat in the shared
grammar, so jsdom 20 to 26 lost `Serif Extra`, `Fantasy Display` and
`Monospace Foo, Arial`, which they keep (26 needs capitals). The rule
moved to css.js and runs only for 27+: quoteFamily notes a name of
several words that starts with a generic keyword and serializeDeclared
turns the value invalid (only names of several words are checked, so
other lists cost nothing; a prefilter on every value cost +4.5%). The
grammar still drops a lone generic word as a one-word name, a redundant
second reading of `serif` (without that, validation was 2,780 -> 2,980
ns). CodeRabbit: the font shorthand's outer comma pass split
`12px Foo\,Bar` at the escaped comma (`Foo\, Bar`; jsdom 27+ keep it);
spec mode no longer runs it, and familyCommas skips escaped commas
(jsdom 20 to 25 keep `font-family: Foo\,Bar` too). `fontFamily` writes,
a new value each time, before -> after 3,594 -> 3,598 ns (noise);
validation 2,781 -> 2,799 ns.

Third review (Copilot): a value with var() went through the quoting and
the generic-keyword check, so `serif x, var(--face)` was dropped and
`Times New Roman, var(--f)` quoted. jsdom 27 to 30.1.3 keep `font-family`
and `font` with var() as written (no quotes, `A  B,  var(--f)` and
`1.50em Foo, var(--f)` unchanged; main wrote `1.5em`), and now so does
warpdom. `fontFamily` writes (29.1.1), before -> after: a new value each
time 3,588 -> 3,574 ns, repeated 112 -> 115 ns (noise). Not changed
(main too, #264 item 57): jsdom writes `x,var(--f)` as `x, var(--f)`
and keeps `var(--f),serif x`; warpdom drops the first and writes
`var(--f), serif x`.

Rebased on #278 (an escape's whitespace is part of its identifier): the
quoting turned every whitespace run into one space, so `a\31<TAB>b`
became `a\31 b`, which #278's parity test caught. jsdom 27.4.0 to
30.1.3 keep the whitespace that ends an escape or is escaped
(`a\31<TAB>b`, `a\31` CR LF `b`, `foo\<TAB>bar`) unless it is a space,
which joins the whitespace after it (`a\31  b` is `a\31 b`);
`a\31<TAB><TAB>b` is two identifiers, `"a31<TAB> b"`. quoteFamily now
collapses whitespace that way for a name with a backslash. `fontFamily`
writes (29.1.1), before -> after: a new value each time 3,557 -> 3,567
ns, repeated 116 -> 116 ns (noise); 40 escapes take under 3 ms.

## 2026-11-06: a hex escape and its whitespace in an identifier (branch fix/264-escape-space, #264 item 48)

CSS Syntax 3 (4.3.7) reads up to six hex digits after a backslash and then
one whitespace character, which belongs to the escape: `-\31 FOO` is one
identifier. The value tokenizer (css-values.js IDENT_CHARS) read a
backslash and one character, so the space ended the identifier and
`animation-name`, `list-style-type`, `grid-area` and other one-name
properties rejected `-\31 FOO`, `\66 oo` and `\41 \42 ` in every profile;
IDENT_START also missed `-` followed by an escape. jsdom 27 to 30.1.3
accept them (27.0.1 to 28.0.0 in lowercase, `-\31 foo`). Both regexes and
css.js ONE_IDENT (the 27 to 28.0 lowercasing) now read the escape as the
spec says. jsdom 26 drops any escape in `font-family`; not changed.

Found while measuring, not changed here (#264 item 53): jsdom 27 and later
write a `font-family` name of several unquoted words in quotes
(`Times New Roman` is `"Times New Roman"`, backslashes dropped:
`\31 a b` is `"31 a b"`); jsdom 26 drops `a b` but keeps
`Times New Roman`. warpdom keeps them as written.

Performance (Node 22.17.1, 5 alternating runs, medians, main -> this):
isValidValue on 100,000 distinct values without escapes 2,939.9 ->
2,952.5 ns per value, ranges overlapping (noise); cold load 26.0 ->
26.0 ms. Tests: css-validation.test.js "a hex escape and the whitespace
after it" (parity 26 to 30 and 30.1.3; 27.0.1 and 28.0.0 single
installs).

## 2026-11-06: a single-number aspect-ratio and a lone system color in scrollbar-color (branch fix/264-survey-values, #264 item 52)

Measured black box on 26.1.0, 27.0.1, 27.4.0, 28.0.0, 28.1.0, 29.1.1,
30.1.2 and 30.1.3, through setProperty, the style attribute, a sheet rule
and getComputedStyle (all four agree in each version). `aspect-ratio`
with one number: 26 to 28.0.0 keep it as written (`02`, `2.50`, `1e1`,
`+2`), 28.1.0 rejects it, 29 and later write it as a ratio with the
number canonical (`02` is `2 / 1`, `1e1` is `10 / 1`). warpdom wrote
the number canonically in 27 to 29 and missed the exponent in 30.
`scrollbar-color` with a system color alone (`Canvas`, `AccentColorText`,
the deprecated `ActiveBorder`; all 44 of colors.js's list) is valid in
27.0.1 to 28.0.0, in lowercase; `red`, `transparent` and `currentcolor`
are not, and 28.1.0 and later reject them all. Both live in
versionedValue, keyed by the style surface (cssstyle5 is 27.0.1 to
28.0.0, cssstyle6.1 is 28.1.0). Writes (width, margin, color; 29.1.1)
779 -> 778 ns, noise.

Review: Copilot found `scrollbar-color: constructor` accepted in 27.0.1 to
28.0.0 (the system color table is a plain object). Wider than that: on
main `color: constructor` and `background-color: __proto__` were kept in
every profile from 26 on, and every jsdom drops them. The named, system
and dark system color tables now have no prototype. Color writes and
computed reads (29.1.1) 1,893 -> 1,874 ns, noise. CodeRabbit asked about
`1e400`: jsdom 29 and later write it as `Infinity / 1` too, so it stays
(warpdom matches). Found while checking: `aspect-ratio: 1e400 / 1` is kept
as written by every jsdom; warpdom 27+ writes `Infinity / 1` (main too,
canonicalNumbers; #264 item 56).

## 2026-11-06: an accessor's write keeps !important, jsdom 27 to 29 (branch fix/264-accessor-important, #264 item 49)

Measured black box on 26.1.0, 27.0.1, 27.4.0, 28.0.0, 28.1.0, 29.1.1,
30.1.2 and 30.1.3. In jsdom 27 to 29 a style accessor's write keeps the
!important of the declaration it replaces: style.color = 'blue' after
setProperty('color', 'red', 'important') is color: blue !important, on an
element's style (set through setProperty, the attribute or cssText) and a
rule's. A value that loses its !important loses it here too (var(), and
in 27.0.0 to 28.0.0 most properties, #276); an invalid value changes
nothing; setProperty without a priority drops it. style.cssFloat drops it
in 27 and 28 while style.float keeps it; in 29 both keep it. jsdom 26 and
30 drop it, as warpdom did. warpdom kept it already for margin and
padding (setBox). compat.accessorKeepsImportant ('named' in 27 and 28,
'all' in 29), read by setDeclaration, which gets via 'cssFloat' from the
cssFloat accessor. Tests: css-profiles.test.js, parity 26 to 30.1.3 and
27.0.1 and 28.0.0. A survey through every property's accessor (camel
case and dashed, a keyword or sample value replacing another) matches on
27.4.0, 28.1.0, 29 and 30.1.3 but for two value differences without
priority (below).

Performance (200k writes, 5 alternating runs against main a59af9f,
medians, Node 22.17.1): an accessor's write 126.7 -> 126.5 ns (27.4.0)
and 128.4 -> 125.0 ns (30.1.3); an accessor's write over an !important
declaration 127.9 -> 143.5 ns in 27.4.0 (+12%: it now keeps the
!important, so the declaration is looked up and written with it; only
in the 27 to 29 profiles, only over an !important declaration), 133.4 ->
126.7 ns in 30.1.3; setProperty('width') 99.1 -> 101.9 ns (27.4.0,
ranges overlap) and 92.9 -> 90.0 ns (30.1.3).

Found on the way, added to #264: a longhand accessor's write under an
!important background or border shorthand (jsdom 27 to 30.1.3:
style.backgroundColor = 'blue' after background: red !important leaves
background: red !important; style.borderColor = 'blue' after border: 1px
solid red !important gives border: 1px blue !important); scrollbar-color:
accentcolortext is valid in jsdom 27 only; aspect-ratio: 2 is rejected in
28.1 and written 2 / 1 in 29.

Review (Copilot, three findings, all reproduced): ONE_IDENT could split
a run of hex digits between the escape and the name characters, so
`a` and nine `\AAAAAA` escapes and `!` backtracked exponentially (8
escapes 52 ms, each one more ~6x); its hex digits are now matched once
(a lookahead capture taken whole) and a CR LF after them is one
whitespace (27.0.1 and 28.0.0 lowercase `-\31` CR LF `FOO`). A value with
a backslash skips isValidValue's shape cache: `a\31 2e1` (one
identifier) and `a\31 2.1` (an identifier and a number) have one shape,
so the first checked decided both. Validation benchmark, main (2728062)
-> this fix: 2,933.9 -> 2,941.4 ns per value (noise).

Second Copilot review: canonicalNumbers wrote the digits after an
escape's whitespace as a number (`container-name: b\31 2e1` became
`b\31 20`, and `b\31 001` became `b\31 1`); jsdom 27 to 30.1.3 keep them. A part
after one whitespace character (or CR LF) that follows a hex escape is
now left as written; the check runs only for a value with a backslash
(margin and transition writes 3,238 -> 3,222 ns, noise; checking every
part cost +1.1%).

Third review (CodeRabbit): the validation benchmark had no escapes, so
it did not run the new escape branches. On values with hex escapes
(`\31 slide-N`, `a\41 \42 \43 xN`, `c\31 2e1 dN`, `\66 ooN, Arial`;
Node 22.17.1, 5 alternating runs, medians), main (867a45a) -> this:
1,000.5 -> 791.0 ns per value. A value with a backslash skips the
shape cache, and main rejected some of these. The test with many
escapes allows 2 s instead of 500 ms: it takes a few milliseconds now,
and with backtracking 12 escapes would take minutes.

Third Copilot review: segments() does not split at CR, so after CR LF
the CR stayed on the escape's part and `b\31` CR LF `001` became `1`; the
check now accepts a trailing CR. Copilot also asked to rewrite separate
numbers after an escape (`animation: a\31,01s`, `counter-reset: a\31
+001`); jsdom 26 to 30.1.3 keep both as written, so they stay (tests
added). Found while checking: jsdom 27+ keeps numbers as written in
animation, counter-reset and grid-area with no escape at all
(`animation: 01s b`, `counter-reset: a 001`, `grid-area: a / 01`), where
warpdom writes `1s`, `1`; and jsdom 30 turns CR LF, CR and FF into LF in
any value. Both predate this branch; new #264 items.

## 2026-11-06: !important dropped from most properties, jsdom 27.0.0 to 28.0.0 (branch fix/264-important-dropped, #264 items 43 and 44)

Item 44 said jsdom 27 drops !important from content written through
setProperty. Measured black box on 27.0.1, 27.4.0, 28.0.0 and 28.1.0, with
every property in the grammar and its keywords plus a dozen sample values
(about 12,500 pairs per version and path), it is far wider. jsdom 27.0.0
to 28.0.0 keep !important for 77 properties only (color, display, width,
height, top/right/bottom/left, margin, padding, font and its longhands,
flex and its longhands, float, clear, clip, opacity, background and the
longhands its shorthand sets, border and its sides, colors, widths and
styles, border-spacing, border-collapse, outline-color, flood-color,
lighting-color, stop-color and the -webkit- color aliases), and drop it
from every other property, custom properties aside: position, z-index,
visibility, overflow, transform, transition, content, outline, ... It
drops in a style attribute, cssText and setProperty, and from 27.1.0 in
style sheets too (27.0.1's sheets keep it), the same split as var()
(compat.varDropsImportant). In the attribute the dropped one still keeps
a later normal declaration of the property out (position: absolute
!important; position: static is absolute); in a sheet the last one wins.
28.1.0 keeps it everywhere. compat.mostDropImportant ('declarations' for
27.0.x, 'all' for 27.1.0 to 28.0.x) and css.js KEEPS_IMPORTANT, read by
dropsImportant. The cascade is unchanged: !important counts there only
from 28.1.0. After the change every pair matches on all three paths in
the three versions. Tests: css-profiles.test.js, parity 27 to 30 and the
version boundaries (27.0.1, 28.0.0, 28.1.0).

Item 43 (a comment after a color function declares nothing, jsdom 27 and
later) is left and listed in docs/differences.md: measured, it is not a
rule about color functions but depends on the property and on where the
comment is (border-top: 1px solid red /**/ declares nothing, 1px /**/
solid rgb(1, 2, 3) does; outline and column-rule keep the comment as
written; border-top: calc(1px) solid red /**/ is calc(1px solid red in
30.1.3). Matching it would take a table per property, version and comment
position for a jsdom bug that test code is unlikely to meet.

Performance (27.4.0 profile, 200k operations, 5 alternating runs against
main 7bfadbb, medians, Node 22.17.1): setProperty('width', ...) 91.6 ->
89.0 ns, setProperty('width', ..., 'important') 103.5 -> 107.5 ns (+3.9%:
the set lookup, only for an !important declaration in the 27.0 to 28.0
profiles; other profiles skip it), setProperty('position', ...,
'important') 133.9 -> 131.3 ns, setAttribute('style', ...) with two
!important declarations 46.2 -> 45.4 ns. Cold load 25.70 -> 25.74 ms
(the same directory before and after; the main clone against the
worktree reads 0.7 ms apart either way).

Found on the way, added to #264: in jsdom 27 to 29 a style accessor
(style.color = 'blue') after setProperty(..., 'important') keeps the
!important (warpdom drops it but for shorthands); in 28.1.0 and later the
style attribute reads border-image: stretch !important as none and
border-image: none !important as nothing.

## 2026-11-06: a value of one identifier in lowercase (branch fix/264-none-comment, #187, #264 item 42)

#264 item 42 (`background-image: NONE /**/` is `none` in jsdom 27 and
later) is one case of #187's keyword case. Measured black box: every
keyword reachable through each property's grammar (@webref/css, about
13,000 property and keyword pairs), written in uppercase, on jsdom 27.0.1,
27.4.0, 28.0.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3:
- jsdom lowercases a value only when it is one identifier
  (`overflow: HIDDEN` is `hidden`, `overflow: HIDDEN AUTO` stays).
- 27.0.1 to 28.0.0 (cssstyle 5): in every property but font-family, names
  too (`animation-name: FOO` is `foo`), ASCII letters only (`FÖO` is
  `fÖo`, `F\4FO` is `f\4fo`, `--FOO` is `--foo`).
- From 28.1.0: only in a property whose grammar reaches no
  `<custom-ident>`, `<dashed-ident>` or `<string>` (`display`, `width`,
  `overflow`; not `animation-name`, `grid-area`, `text-align`, `content`).
  This rule matches all 645 to 666 properties measured in each version.

warpdom: `identValue` in css.js, before the property's own serializer
(border and outline get it too; background reads the case itself, NONE
being its initial values), with `takesNamesOrStrings` in css-values.js
walking the grammar once per property. The style attribute, setProperty,
style sheets and computed values all follow. Uppercase keyword
differences per version went from 519 to 567 properties to none, except
two older ones: text-emphasis system colors (28+) and `background` with
one keyword.

Left (docs/differences.md, #264): jsdom 26 lowercases some keywords in
`el.style` but not in sheets; `background` with a single keyword.

Performance (node 22.17.1, 5 interleaved runs, medians; jsdom 30
profile): cold load 26.6 -> 26.4 ms; setProperty('width') with cached
values 127.9 -> 129.9 ns (noise); a value not yet cached (a new
animation-name each time) 1168 -> 1224 ns, the identifier test, once per
distinct value.

## 2026-11-06: clip in every profile (branch fix/264-clip-rect, #264 item 41)

Measured black box on 20.0.3 (cssstyle 2.3.0), 22.1.0 (3.0.0), 25.0.1
(4.1.0), 26.1.0 (4.6.0), 27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3.
Before this change warpdom rejected the space-separated rect() in jsdom 27
to 29 (jsdom 27 to 30 keep its first component: rect(0 0 0 0) is
rect(0px), the visually hidden style in snapshots), and a value clipValue
did not take went to the generic grammar, which accepted anything
(rect(1px,2px,3px,4px)junk, rect(1, ...), percentages from jsdom 27, a
value with !important through setProperty). clipValue now reads every
rect(): four components with commas (20 to 26 keep an empty one) or, from
jsdom 27, spaces; per version the units (20 to 25: cssstyle 2's list, no
exponent, kept as written but the unit in lowercase; 26 and later: every
length unit, numbers in their shortest form), zeros (0 is 0px; 00, 0.0
and -0 by version), auto (27 and later), percentages and calc() (kept in
20 to 26, invalid later), auto in any case written auto, and from 27 the
function name as written (RECT(0 0 0 0) is RECT(0px)). jsdom 27 to 30.1.2
read a rect() of one component again and find it invalid: the
declaration takes no part in the cascade, from a style attribute,
setProperty or a rule, so a rule's clip wins over it, else '' (27, 28) or
auto (29, 30.1.2) (compat.clipReparsed, cascade.js cascadeExpand). 30.1.3
computes it, after setProperty too (inlineDeclarations keeps the written
value that reading the serialized attribute again rejects; #274 review).
Sheet and computed style with clip in 200 rules (jsdom 29 profile, 5
interleaved runs, medians): 831.4 -> 831.3 us. With spaces, a component
after the first may be a math function in any case (calc, min, clamp,
abs, ...) whose insides jsdom leaves unchecked but for a var( not in
lowercase and, from jsdom 30, a percentage; other functions are invalid
(#274 review). The function must be the whole component (calc(1px)junk is
invalid), and a parenthesis in a string inside it does not count
(calc(")") is valid), nor does a var( or % in a string (calc("VAR(")
is valid). A unitless zero may have an exponent (0e0, 0E1, 0e-1: jsdom 26
and later read it as other unitless zeros). A math function with an
unbalanced bracket or any curly brace outside a string is invalid (jsdom
30.1.3; 27 to 30.1.2 throw, docs/differences.md); the check runs only for
a component that is a function, so the measured paths are unchanged.
setProperty('clip') after that change, 30.1.2
profile, 5 interleaved runs, medians: commas 72.2 -> 73.9 ns, spaces
73.4 -> 75.2 ns (noise).
Left (docs/differences.md): the SyntaxError jsdom throws for a comment
after a space-separated rect(), clip: initial with cssstyle 4.1.

Performance (node 22.17.1, 5 interleaved runs, medians; jsdom 29 and
30.1.2 profiles): setProperty('clip') with values both accept 82.2 -> 82.6
ns (29, commas), 74.0 -> 74.1 ns (30.1.2, commas), 74.7 -> 76.2 ns (30.1.2,
spaces), within noise; setProperty('width') and a computed width
unchanged. A space-separated rect() in the 29 profile is now stored
(rejected before), 40 -> 81 ns, the cost of any accepted write. Cold load
25.2 -> 25.8 ms (noise). Tests: css-profiles.test.js "clip through
setProperty, the attribute and getComputedStyle" (parity 20 to 30.1.3) and
"visually hidden" for 27 to 29.

## 2026-11-05: comments in values set through setProperty, jsdom 27 and later (branch fix/264-setproperty-comments, #264 item 34)

warpdom rejected any value with a comment written through setProperty() or
a style accessor (style.color = 'red /* c */'), for every property. jsdom
27.4.0 to 30.1.3 read such a value exactly as the style attribute reads the
declaration (black box: every case measured gave the attribute's value):
red /* c */ is red, 1px/**/2px is 1px 2px, url(a.png) /* c */ red is
url("a.png") red; a comment that leaves nothing (/**/), one inside a
keyword (blo/**/ck) and an !important in the value declare nothing.
css.js writtenValue (setDeclaration and setBox) reads such a value again
when the grammar rejects it: parseInto on name: value, as an element's
style attribute, keeping what that declares as it serializes it (NONE /**/
in background sets the initial values, url(a.png) /**/, none is
url("a.png"), as in jsdom); a semicolon outside strings, comments and
parentheses declares nothing (red/**/; color: blue; #273 review). A custom
property's value stays as written, and jsdom 26 and earlier are left as
they were (cssstyle differs there, see #264).
The attribute's own differences (font-family: a/*x*/b, transition:
opacity/*x*/1s) now apply to setProperty too (differences.md). Test:
style.test.js, parity 27 to 30, on an element's style and a rule's, with
and without important, and through an accessor.

Performance: only a value the grammar rejects is looked at again. A first
version checked every write for /* before validating it: setProperty
80.7 -> 85.3 ns (+5.7%), confirmed by disabling the line. Now (200k
writes, 7 alternating runs against main 98d758c, medians, Node 22.17.1):
setProperty('width') 81.8 -> 80.3 ns, style.color = ... 148.4 -> 151.2 ns,
within noise (overlapping ranges).

## 2026-11-05: gradient defaults left out, jsdom 27 and later (branch fix/264-gradient-defaults, #264 item 32)

Measured black box on 20.0.3, 22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.1.0,
27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3. jsdom 27 and later write a
gradient without its default direction, shape, size and position: to
bottom (linear), ellipse and farthest-corner (radial), at center (radial
and conic), as whole tokens wherever they are (to bottom right is right,
in oklab to bottom is in oklab, at center top is top); a first argument
left empty goes. The rest of the gradient is written in lowercase (TO
RIGHT, 90DEG, 0PX), numbers as written. Where: background and
background-image from 27; from 28.1 (cssstyle 6 and later) also any other
property's value that is one gradient (list-style-image, mask-image,
border-image-source, content, shape-outside, ...), while a list there
(mask-image: url(a.png), linear-gradient(...)) and, in 27, every other
property's gradient stays as written, commas too. A value with var() stays
as written everywhere. css.js gradientArguments (with functionArguments'
new gradients flag and oneFunction). Tests: css-validation.test.js, parity
20 to 30.1.3.

Not fixed, listed in differences.md: jsdom 27 to 30.1.2 compute none from
a gradient whose defaults came out of the middle (linear-gradient(right,
red, blue) is no gradient), 30.1.3 computes it. Found on the way and
added to #264: setProperty rejects any value with a comment in warpdom
from 27 (jsdom drops the comment), and with cssstyle 4 (jsdom 23 to 26)
such values differ too; jsdom 26 drops a gradient with an uppercase direction
(TO BOTTOM); border-image with a gradient is none in 27 and later;
cursor takes no gradient from 27; jsdom 29 and 30.1.2 lowercase a
background gradient with var() in the computed shorthand.

Performance: declared values are cached per value, so style writes do the
work once (cssText of a gradient, 40k writes, 5 alternating runs against
main 98d758c, medians, Node 22.17.1): to bottom 600.6 -> 601.3 ns, radial
598.7 -> 595.0 ns, nothing to leave out 585.8 -> 574.7 ns, no gradient
511.4 -> 520.3 ns (noise: the code does not run there). Cold load 26 to
27 ms before and after.

## 2026-11-05: legacy names compared without whitespace and comments (branch fix/legacy-spaced-names, #262 review)

A Copilot comment on #262 posted seconds before it merged, confirmed
black box on 20.0.3, 22.1.0, 25.0.1 and 26.1.0: jsdom 20 to 26 remove a
name's whitespace and comments before a name given again replaces the
earlier one, keeping its case. col or: red; color: foo and color: red; col
or: foo declare nothing (warpdom kept color: red), --f o o: red; --foo:
blue; --f o o: green is --foo: green (warpdom: blue); COL OR: red; color:
foo stays color: red. coalescedLegacy keys names by legacyNameKey (the
regular expressions only for a name with whitespace or /*), and coalesces
leaves such a name to it. Test: css-validation.test.js REPEATED (parity
20, 22, 25, 26).

Slower on a hot path, kept for correctness (legacy profiles only; cssText
on 26.1.0, 50k writes, 7 alternating runs against origin/main 86c0dba,
medians, Node 22.17.1): four declarations 1289 -> 1313 ns (+1.9%, the
name scan in coalesces), a repeated name 1118 -> 1168 ns (+4.5%, the
SPACED_NAME test per name), a spaced name 686 -> 862 ns (wrong before).
Profiles from 27 do not reach this code.

## 2026-11-04: seven differences found preparing 1.0 (branch fix/259-new-differences, #259)

Measured again black box on every installed jsdom (20.0.3, 21.1.2, 22.1.0,
23.2.0, 24.1.3, 25.0.1, 26.1.0, 27.4.0, 28.1.0, 29.1.1, 30.1.2, 30.1.3) and
on 23.1.0, 25.0.1 and 26.0.0 with cssstyle 4.6.0, 27.0.1, 27.1.0, 27.2.0,
27.3.0, 28.0.0, 29.0.0, 29.0.1, 29.0.2, 30.0.0, 30.0.1, 30.1.0 and 30.1.1
installed apart.

Fixed:

1. Inheritance before 22.1.0. jsdom's getComputedStyle() resolves only the
   properties of its propertiesWithResolvedValueImplemented list: visibility
   before 21.1.0, pointer-events too from 21.1.0, color, caret-color and the
   colors it computes from 22.1.0 (the list read in 21.0.0, 21.1.0, 22.0.0).
   A span in `<div style="color: red">` computes color '' in 20.0.3 and
   21.1.2, and pointer-events '' in 20.0.3 (compat.legacyInherited;
   legacyDefault now takes the caller's compat). The parity harness has a
   jsdom 21 profile (21.1.2, cssstyle 3.0.0).
2. The style attribute of an element that is neither HTML nor SVG declares
   nothing (cascade.js inlineDeclarations), as in 30.1.2 and later; 20.0.3
   to 30.1.1 throw a TypeError from inside jsdom for such an element or a
   descendant (differences.md).
5. A declaration name with whitespace or a comment inside it (css.js
   parseInto): removed by jsdom 20 to 26, invalid from 27 outside style
   sheets and in sheets from 29, comments removed and whitespace kept in 27
   and 28's sheets.

Listed in differences.md, with tests of warpdom's values: 3 (30.0.0 to
30.1.2 throw for an element of a document without a document element), 4
(not the computed-style cache: jsdom 27.1 and later store `background:
red; background-color: blue` in a sheet as `background: red`; part of the
shorthand-then-longhand entry), 6 (27.0.1 to 29.0.0 throw for `border:
initial` or `inherit` in a sheet, `unset` from 28.1.0), 7 (an !important
`font` in a sheet keeps its longhands against later normal ones with
cssstyle 4.6 and in 27.0 to 28.0: a font-only exception to the document
order, its semantics different per cssstyle, 4.2 to 4.5 unmeasured).

Side findings, not changed: with cssstyle before 4.4, an explicit
lowercase `border-top-color: currentcolor` computes `currentcolor` in
jsdom 20 to 22 (warpdom '': its border expansion uses the same keyword
for an omitted color), and `background: url(a.png)` leaves
background-color '' in 20 and 21 (warpdom `transparent`); 30.1.3 inherits
text-align (warpdom `start`); 29.0.0 computes `border: initial` in the
style attribute to '' (warpdom `initial`); in 26.x with cssstyle 4.6 the
computed border-top accessor gives `canvastext` for `border-width: unset`
(warpdom `unset canvastext`).

Benchmarks (Node 22.17.1, alternating runs against origin/main 66f228b,
medians): style-bench 105.1 -> 106.0 ns; style-miss repeated 139.9 ->
137.2, unique 585.5 -> 586.0 ns; cascade-bench (11 runs) read pass 0.47 ->
0.46 ms, mutate+read 1.68 -> 1.66 ms; box-cascade-bench all/miss
µs/element: 28.1.0 9.8/62.1 -> 9.7/64.6, 26.1.0 2.9/40.9 -> 2.9/41.7,
30.1.3 5.2/119.3 -> 5.1/122.8, 20.0.3 3.9/41.5 -> 3.1/41.1 (color and
caret-color no longer walk up the tree there). Ad hoc (9 runs): computed
color, visibility, pointer-events and caret-color of 500 nested elements
1.02 -> 0.89 µs/element (20.0.3), 1.53 -> 1.50 (26.1.0); a style
attribute of four declarations parsed 1246 -> 1233 ns, cssText 1109 ->
1098 ns; six declarations 1574 -> 1589 ns (30.1.3), 2097 -> 2102 ns
(26.1.0). The name check runs only for custom properties outside the
legacy profiles and style sheets, where a regular expression test on
every name cost 3 to 5% of a style attribute's parse.

2026-11-05, review and merge of main (#261): parseInto picks the parts
(commentedParts when the text has /*, else as before), then main's
coalesces scan reads them; in the legacy profiles commentedParts has
removed the comments by then, so its colon and name bounds hold.
Copilot's review of css.js:2046 (a /* in an unquoted url() hiding a bad
string after it) led to a real difference, not the one it named: from
#144 (#220) warpdom dropped a custom property with a bad string in a
url() (--x: url("a\nb.png")), which jsdom 27.4.0 to 30.1.3 keep as
written, with or without a comment or an unquoted url() before it (black
box). The bad-string check now skips custom properties; properties still
drop (background-image: url("a\nb.png") empties the block, as in jsdom).
The differences.md bullet "!important in style sheets before jsdom 29" was
wrong and is removed: jsdom 26 and 27 ignore it (document order), 28.1.0
and later honor it, and warpdom matches all five (black box).
Benchmarks (Node 22.17.1, 7 alternating runs against origin/main ba76841,
medians): style-bench 109.1 -> 106.4 ns; style-miss repeated 152.0 ->
146.3, unique 594.1 -> 598.3 ns; style attribute writes (ad hoc, 100k):
four declarations 58 -> 60 ns, with a comment 67 -> 68 ns, legacy 26.1.0
107 -> 107 ns. All within noise.

## 2026-11-04: declaration parsing for 1.0 (branch fix/declaration-parsing-1-0, #239, #224 item 4, #257)

#239, black box (jsdom 20.0.3 to 30.1.3; cssstyle 2.3.0 to 4.6.0 on
their own): in a style attribute or an element's cssText, jsdom 20 to 26
remove a property's earlier declaration when a later one for the same
name has a value cssstyle rejects or none (parseInto `clears`); an
invalid value under another case (`Color: foo`) keeps it. Fallbacks
(`height: 100vh; height: 100dvh`, `width: 100px; width: fit-content`)
lost the first one on 20 to 22 and 25 because cssstyle before 4.2 reads
only px, cm, mm, in, pt, pc, em, ex, ch, rem, vh and vw in its length
properties, before 4.4 no min-content, max-content or fit-content in
width, height, flex-basis and flex, and before 4.3 no gradients in
background (legacyMeasureRejects). A grid of 30 properties x 33 values x
3 forms x 11 versions: 6265 differences on main, 2385 after, none new.
Left: cssstyle 4.4 to 4.6 rejecting cqw and lowercasing Q, uppercase
units lowercased by jsdom 23 to 30, cssstyle before 4.4 keeping any
line-height, cssText ending in a bare name (`color: blue; color:`) not
setting the attribute, gradients with cssstyle 4.2.

Cost: legacyMeasureRejects runs on declared-value cache misses in the
jsdom 20 to 26 profiles only; one whole-value regular expression when the
value has no function. setProperty with a unique value each time
(Node 22.17.1, 5 alternating runs, medians): jsdom 20 profile 516 -> 575
ns per width + margin pair; repeated values (style-bench) and the other
benches within noise. Kept: the alternative is the wrong value.

#261 review, black box (jsdom 20.0.3 to 26.1.0, cssstyle 4.2.0, 4.2.1,
4.3.0 forced on jsdom 25.0.1 and 26.1.0): the removal above is cssom's
block read first, a name given again as written (trimmed) replacing the
earlier value in its place, then set declaration by declaration
(`color: blue; Color: red; color: foo` is `color: red`, `color: foo;
width: 1px; color: blue` keeps color first; a bare name at the end
empties the block). A scan of the names before anything is set
(coalesces, no slicing) sends a block with a name twice, a part without
a value or more than 16 parts through coalescedLegacy (a first version
read the block again from there at the first repeated name, meeting an
escaped url() before it twice with jsdom 26: `background-image:
url("a\ b.png"); color: red; color: blue` lost its image). 1,500 random
blocks of up to five declarations (and 400 of 10 to 40): mismatches with
jsdom 20, 22, 25 and 26 259/259/259/257 -> 172/172/172/167, none new;
27 and 30 unchanged. Cost, element cssText with five unique declarations
(100,000 per run, 5 alternating runs, medians): jsdom 20 profile 1720 ->
1779 ns, 26 profile 2258 -> 2304 ns, latest unchanged. cssstyle 4.2 and
4.3 take a number without a unit with an exponent in flex (`flex: 1e1`,
`flex: 1 1e-1 10px`), with no leading zero anywhere (`flex: 01`, `width:
00` invalid). The scan, same benchmark against the first version: jsdom
20 profile 1036 -> 1046 ns, 26 1026 -> 1035, latest 867 -> 882 / 874 ->
884 (noise; a scan slicing the names cost 45 to 60 ns more). Left:
shorthand and longhand merging in that sequence
(`margin: 3px; margin-left: 2px` is `margin: 3px 3px 3px 2px` there), an
invalid value's priority replacing the property's (`color: red
!important; Color: foo` is `color: red`), cssstyle 4.2 and 4.3's flex
serialization (`flex: 10`, not `10 1 0%`) and unitless zeros other than 0
(`0.0`, `-0`, `0e1` in lengths, `background-position: 0`), and, in
jsdom 27.4 (also on main), a style attribute or cssText with an escaped
url() in background and another declaration
(`background: red url("q\'b.png"); color: blue` declares nothing there).

#224 item 4: the !important check (/\s*!\s*important\s*$/i) took
quadratic time on a whitespace run (5,000 / 10,000 / 20,000 / 40,000
spaces: 15 / 51 / 200 / 790 ms in cssText, the attribute and a sheet).
priorityStart reads from the end instead (same index as the regular
expression on 500,000 random values): under 2 ms for all of them. Test:
css-validation.test.js, 50,000 characters under 200 ms.

#257 (found in the 1.0 triage), black box 20.0.3 to 30.1.3: jsdom 27 and
later keep css-tree's non-standard display keywords (-webkit-box,
-webkit-inline-box, -webkit-flex, -webkit-inline-flex, -moz-box,
-moz-inline-box, -moz-inline-stack, -ms-inline-flexbox, -ms-grid,
-ms-inline-grid), lowercased, inline and computed, and drop -ms-flexbox,
-webkit-grid, -webkit-inline-grid and -moz-flex; 20 to 26 keep any value.
The generator appends them to display's grammar. innerText lays them out
as their standard counterparts.

#264 item 4 (mixed-case gradient names), black box 20.0.3 to 30.1.3 and
cssstyle 2.3.0 to 4.6.0 on their own: cssstyle 4.2 to 4.6 (jsdom 23, 24,
26) reject LINEAR-GRADIENT(), Linear-Gradient() and the other gradient
names not in lowercase in background and background-image, and a
-webkit- gradient in background (20 to 22 and 25 were fixed in #261).
jsdom 27 and later reject them in background-image and read them in
background as none, as NONE and the -webkit-, -moz- and -o- gradients:
red LINEAR-GRADIENT(...) is background: red, a layer with nothing else
is empty (url(a.png), LINEAR-GRADIENT(...) is url("a.png"), , computed
url("a.png"), none), and a value with nothing else sets the longhands to
their initial values (setInitials; jsdom 30 also lists
background-position-x and -y from setProperty and sheets; in a style
attribute or cssText a later declaration of another property empties
the block in 27 and 28 and drops it from 29). Several background layers
in 27 and later are now each written as one alone (backgroundLayer):
210 pairs of 15 layers differed in 180 to 190 cases per version, now 26
to 28 (all also single-layer differences: position lost before 29 when
recomputed, box order in 30). jsdom 30.1.3's composed computed
background split gradients at their commas (topLevelCommaSplit now).
Probes: 250 differences (17 values x 2 properties x 10 reads x 11
versions) -> 0; standalone cssstyle 126 -> 11 (cssstyle 4.2 rejecting
every gradient, and 4.3's linear-gradient(...), url(...) in
background-image, both documented).

Cost (Node 22.17.1, 5 alternating runs, medians; bg-bench: 4 background
values with unique numbers per element): background 30.0 -> 22.1 us per
write in the jsdom 27 profile and 29.7 -> 22.0 in 30 (two-layer values
no longer go through the general rules), 1.24 us unchanged in 26 and
0.87 in 20; background-image +0.4% (26) to +1.3% (27); decl-bench,
style-bench and style-miss-bench within noise.

Copilot review on #267, round 2: the internal marker of a background of
initial values was a string ('\0initials'), so a custom property with
that value (setProperty, cssText, a style attribute, a computed style's
setProperty before jsdom 28.1) removed the background and set the
initial longhands instead of being stored. INITIALS and IMAGE_DROPPED are
Symbols now (setProperty keeps !important for them). Math functions in
the arguments of a dropped gradient (LINEAR-GRADIENT(red 0%, blue
calc(100% - 1px)), -webkit-linear-gradient(top, red, blue calc(...)))
no longer send the value to the general rules (mathFunctions): it is
dropped, its arguments checked by the grammar, and jsdom 27 to 29 reject
it beside a url(). Probes (15 values x 4 writes x 4 versions, 27.4.0 to
30.1.3): 40 -> 216 of 240 the same; the rest are math functions outside
dropped images and lowercase gradients with them in 27 to 29, unchanged
(docs/differences.md).

## 2026-11-04: margin and padding declarations as jsdom keeps them (branch fix/104-shorthand-longhand, #104, #147 item 2)

React's `style={{ margin: 0, marginTop: 4 }}` serialized `margin: 0px;
margin-top: 4px;` in every profile; jsdom merges the longhand into the
shorthand (`margin: 4px 0px 0px 0px;` before 27, `margin: 4px 0px 0px;`
from 27), which shows in `outerHTML`, `getAttribute('style')` and
snapshots. From jsdom 27 `padding: 2px` also has `length` 5 (#147 item 2).

Black box (inline styles, 20.0.3, 22.1.0, 25.0.1, 26.1.0, 27.4.0, 28.1.0,
29.1.1, 30.1.2, 30.1.3) and cssstyle's sources give five models:
cssstyle 2 and 3 (one item; the longhands' values kept unlisted; a
longhand listed until all four are set, then merged as written), 4.1 and
4.6 (the same, merged only when the four and the shorthand have one
priority, else the four listed with the shorthand's priority; 4.6 also
takes var() and gives '' to the accessor on setProperty), jsdom 27 to 29
and 30 (every longhand an item and the shorthand after them; a longhand
set moves to the end; cssText leaves out the longhands a later shorthand
covers; 30 keeps the given priority, 27 to 29 drop it under an !important
shorthand and their accessors keep the existing one). A parsed list
(cssText, the attribute) is setProperty in order; from 27 it is prepared
first (normalize.js prepareProperties, with its bugs: a shorthand gives
each longhand its first component, four longhands merge in the order
written, a longhand after the shorthand is lost in cssText but not in a
sheet).

Now (box-declarations.js) an inline style's declarations for these ten
names follow the profile's model: writeBox for writes (accessor,
setProperty, removeProperty), replayBox after a parse of the attribute or
cssText, boxValue/boxAccessorValue for reads, and serialize leaves out the
covered longhands and no longer merges margin and padding for inline
styles. The cascade still parses the attribute text, so computed values
are unchanged (they already matched). Checked with a differential fuzz
against each jsdom (random sequences of accessor writes, setProperty with
priorities, removeProperty, cssText and setAttribute; several thousand
sequences, margin and padding, var() from 26): no differences but the two
listed in differences.md (a rejected value's priority, 20 to 29; the
attribute written before the priority, 20 to 26).

Performance (hot path, recorded per the rules; Node 22.17.1, medians of 7
alternating runs against origin/main): style-bench 103.3 -> 107.4 ns
(within noise; 5 earlier runs 107.5 -> 107.4), style-miss-bench repeated
140.3 -> 140.7 and unique 576.9 -> 576.7, cascade-bench 0.46 -> 0.45 and
1.68 -> 1.69 ms, box-cascade-bench unchanged (9.7, 44.1 -> 45.3, 62.8 ->
63.7, 5.8 -> 5.9 µs). Writes of these names cost more, as there are more
items (jsdom 30, per element per pass with changed values): margin then
marginTop 430 -> 732 ns, padding 241 -> 454, a style attribute with
padding parsed 428 -> 850; jsdom 26 925, 402, 825; jsdom 20 905, 388,
793. Reason: the declaration model jsdom has (five items, unlisted values)
is what the serialization needs; records and side lists are cached, the
indices are rebuilt only when the names change, and the old text is the
one last written.

Left: style rules' `style` from jsdom 27.1 (the same model there; a sheet
applies declarations in order, which meets #113 in the cascade), and the
border, background, font and flex families from 27 (each its own cssstyle
algorithm: `border` then `borderTopColor` is 19 items in jsdom 27, `flex`
then `flexGrow` merges to `flex: 2 1 0px`); 20 to 26 already match for
those. Tests: box-declarations.test.js (parity 20 to 30).

## 2026-11-04: no style sheets in a document without a window (branch fix/203-windowless-styles, #203)

Black box, jsdom 20.0.3, 21.1.2, 22.1.0, 23.2.0, 24.1.3, 25.0.1, 26.1.0,
27.4.0, 28.1.0, 29.1.1, 30.1.2 and 30.1.3, each in a fresh process: a
`<style>` in a document without a browsing context (createHTMLDocument,
DOMParser text/html and application/xhtml+xml, createDocument with the
XHTML namespace) has no sheet (`sheet` null, `styleSheets.length` 0), so
the main window's getComputedStyle() gives that document's elements the
user agent sheet and their style attribute only (`div { display: inline }`
there computes `block`). The window's own sheets don't apply to them
either, also for an element moved there from the window's document; moved
into the window's document, an element gets its rules, and a `<style>` a
sheet (moved out, it loses it). warpdom made a sheet in every document.
cssom.js styleElementSheet now makes none in a document with noView, so
the cascade sees no sheets there; getComputedStyle itself is unchanged.

Not windowless-specific, seen while measuring, not changed here: jsdom 20
and 21 don't inherit `color` (a span in `<div style="color: red">`
computes `''`; warpdom `red`), in every document; an element in no
namespace (`createElementNS(null, 'div')`) with a style attribute throws
a TypeError in jsdom 20 to 29 and ignores the attribute in 30 (warpdom
applies it); a template's content element throws in jsdom 30.1.x.

getComputedStyle (Node 22.17.1, 5 alternating runs, medians, origin/main ->
this): cascade-bench read pass 0.49 -> 0.46 ms, mutate+read 1.72 -> 1.73;
box-cascade-bench (28.1.0) all 9.8 -> 10.1, distinct 44.6 -> 46.0, miss
63.3 -> 62.5, small 6.1 -> 6.0 µs/element: within noise. Test:
computed-style.test.js "a document without a window has no style sheets"
(parity 20, 22, 25 to 30).

## 2026-11-13: flex with the basis before its numbers, from cssstyle 4.4 (branch fix/317-flex-basis-first, #317)

Found while checking a #315 review finding. Black box, jsdom 23.2.0,
24.1.3, 26.1.0 and 27.4.0 to 30.1.3: in every profile from cssstyle 4.4,
warpdom read `flex: 10px 1 2` as `1 1 2`, as its serializer took a
number after the basis for the basis. jsdom 23 to 26 take the first two
numbers as the grow and shrink wherever the basis is (`10px 1 2` and
`1 10px 2` are `1 2 10px`); a third `0` is the basis `0px`, and another
third number makes the value invalid (`0 1 2`, which warpdom kept, and
`1 0 2`). jsdom 27 to 30 reject a number after the basis (`10px 1`,
`content 1`). flexOrder() writes the numbers first for jsdom 23 to 26 and
rejects the rest, on a cache miss only. The usual order (`1 1 0%`,
`2 10px`) skips its scan through one pattern (FLEX_IN_ORDER).

Test: "flex with the basis before its numbers" (jsdom 23, 24, 26 to 30;
setProperty, the style attribute, cssText and computed values). Cost
(node 22.17.1, 5 interleaved runs, medians): bench-fx.mjs level (jsdom 26
81.9 to 79.3 ms, 30 70.6 to 70.4 ms); 20,000 distinct flex values, all
cache misses (bench317.mjs), 73.8 to 75.8 ms in 26 and 39.4 to 40.2 ms in
30 (+2 to 3%; +11% before the FLEX_IN_ORDER fast path).

Not modeled, for docs/differences.md once #312 lands: jsdom 23 to 26
accept a negative basis in flex (`1 -1px` is `1 1 -1px`) and read a math
function as the grow (`calc(1px)` is `calc(1px) 1 0%`). Before cssstyle
4.4 (#315), `10px 1` stores the 1 as the shrink; warpdom reads it as the
grow.

#318 review (Copilot, black box, 26.1.0 and 30.1.3): the fast path took
`0 1 2e0` for two numbers and a basis (`2` with the unit `e0`), which jsdom
rejects; its basis part is now any word that is not a whole number. A
comma made a separator in the reordering (`10px 1,2` read `1 2 10px`;
jsdom 26 rejects it), so a value with one is left to the grammar. The
cssstyle 4.3.1 profile (also the jsdom 26 mode) is left as on main
(legacyFont; #315 models it). Cache misses after this: 78.5 to 80.0 ms
in 26, 39.3 to 39.0 ms in 30.

Found while writing the docs (2026-11-14, black box, 23.2.0 to 30.1.3):
a comma inside a function skipped the reordering too, so `min(1px, 2px)
1` read `1 1 1` in every profile (on main as well); jsdom 27 to 30 reject
it. Only a comma between the parts is left to the grammar now. The docs
list the negative basis jsdom 23 to 26 accept (`1 -1px`), and jsdom 23
and later writing `min(1px, 2px)` in the flex basis as `calc(1px)`.

#318 review, second round (2026-11-14; black box, 23.2.0 to 30.1.3):
Copilot found that a carriage return and a form feed did not separate
flex's parts (`10px\f1 2`, `1\f1\f10px`; on main too, where they read
`1 1 2` and `1 1 1\f1\f10px`). jsdom 23 to 30 treat them as spaces on
every path. flexOrder turns them into line feeds first, as CSS's input
preprocessing does. CodeRabbit: the parity test has a setProperty()
column now, and the reordering builds two strings instead of three
arrays. Cache misses (bench317.mjs, jsdom 26, 5 interleaved runs,
medians, node 22): 83.1 ms before, 83.3 ms after.
CodeRabbit, third round: a value with var() kept its carriage returns
and form feeds on main, and jsdom 23 to 30 keep them too (`1\fvar(--a)`;
jsdom 30's setProperty() and attribute turn them into line feeds before,
as warpdom does), so flexOrder checks for var() before it normalizes.

## 2026-11-15: the last of the 1.0 parity triage: #157, #159 and #162 (branch fix/1-0-last-triage)

#312's triage covered 18 issues, but #157, #159 and #162 were missed. An
audit of every item (black box, on main at 034fc8c) found 19 matching
jsdom now, 2 already listed, and 16 gaps. Two gaps, not in the issues,
are things real suites can hit, and both are fixed here:
- jsdom 27 and 28 empty a style attribute, cssText or a rule's cssText
  when a normal `background` is followed by most other properties
  (`background: red; display: none` declares nothing). The properties
  that may follow it come from a sweep of every property with `initial`
  and with `1px solid red` (27.4.0 and 28.1.0). The check runs once after
  the loop, on the merged declarations.
- From 28.1 a name not in lowercase declares nothing there (`COLOR:
  blue`); jsdom 27 lowercased it. This replaces most of the listed "name
  repeated in another case" entry.
The other gaps are narrow and now listed in differences.md: priority
tokens in sheets, `!important` with `var(` in a string (27.4), jsdom 20
to 26's sheet objects (#159), two computed values, and the order jsdom
27 to 30 write `border` declarations in from parsed text (a serializer
difference, of a piece with the listed shorthand rewrite).
Attribute parsing (bench157.mjs, 100,000 setAttribute calls, 5
interleaved runs, medians, node 22.17.1): jsdom 30 profile 149.8 ms on
main, 150.7 ms here; jsdom 27 160.3 to 151.4 ms (blocks emptied).

## 2026-11-15: jsdom 31, part 1: the profile and what is not CSS (branch feat/269-jsdom31, #269)

jsdom 31.0.1 against main's newest profile: 188 of the default (jsdom 30)
parity tests differ. jsdom 31 drops cssstyle and has its own CSS engine,
so most are style tests. This part models everything else; each is a
compat flag (window-features.js), measured black box on 30.1.3 and
31.0.1:
- WebIDL conversion errors in 31's words (idl-messages.js), and the
  canvas package `@napi-rs/canvas` in "Not implemented".
- ariaBrailleLabel and ariaBrailleRoleDescription from 31 only (warpdom
  had them on Element in every profile; jsdom 23 to 30 do not).
- The selector engine: an attribute selector without a namespace takes
  only an attribute in no namespace, :empty skips empty text, an SVG
  link with xlink:href is :link. Compiled selectors are shared, so the
  matchers read the profile when matching, only where the answer can
  differ (namespaced attributes, text children, SVG a). :empty is now
  text-dependent in every profile (computed styles with :empty rules
  follow text changes; before 31 the answer cannot change, so it only
  costs a recheck).
- document.hasFocus() of the top-level document; an iframe's load kept
  after its removal; parsed scripts already started (but a template's)
  and createContextualFragment's scripts run; event paths without the
  last assigned slot.
- CSSMarginRule and CSSPageDescriptors become globals from 31.
- jsdom 31 joins the parity table (`{ jsdom: 31 }`), and the jsdom31
  alias is a dev dependency.
Against jsdom 31.0.1: 169 of the default parity tests differ now, all CSS
(computed values with var() substituted, the inline declaration model,
backgrounds, CSSOM, media list serialization, inheritance through the
flat tree: a slotted element inherits from its slot). Those are the next
parts. One to keep in mind there: jsdom 31 lowercases a property name in
a style attribute again (`COLOR: blue` is `color: blue`), where 28.1 to
30 drop it (#319); the 31 profile drops it until css.js models 31. Found on the way and filed: focus inside iframes differs in every
version (#320).
Load (bench/load.js, 5 interleaved runs of its 7-process median, node
22.17.1): cold load 28.7 ms on main, 29.1 ms here (idl-messages.js and
the flags); first window 2.48 to 2.51 ms; later windows unchanged
(0.23 ms).

## 2026-11-15: jsdom 31, the CSS parts: plan (#269)

After part 1 (#321), 170 of the default parity tests differ against jsdom
31.0.1, all CSS; the 31 profile's styles still behave as jsdom 30. Grouped
by cause (black box probes on 31.0.1; counts overlap):
- A. The declaration block holds longhands only, as CSSOM has it: a
  shorthand expands into its longhands, `length`/`item()` list longhands,
  `cssText` writes a shorthand only when all its longhands are there with
  one priority; longhands keep their first position; the last !important
  wins. About 40 tests.
- B. Declared values serialize canonically: numbers (`.5` is `0.5`), zeros
  with units in lists, lowercase keywords, `, ` and quoted `url("")`,
  canonical component order, defaults dropped, aliases under the standard
  name, family names unquoted, normalized media and selector text. About
  45.
- C. Parse errors: a bad-url or bad-string token empties the whole block
  and reports "Could not parse CSS stylesheet"; custom property edge
  cases. About 19.
- D. Computed values: lengths always with units (`0px`), var()
  substituted (invalid at computed-value time: initial or inherited),
  every color property as rgb() with channels rounded once and alpha
  quantized to 8 bits, computed shorthands in short form, initial
  font-family `monospace`. About 50.
- E. Cascade context: the UA sheet is a lower origin again (no
  specificity mixing as in 28.1 to 30), the default color resolved at the
  root from its color-scheme, shadow trees' sheets scoped, media and
  @supports evaluated (1024x768), computed styles live and empty for a
  disconnected element, pseudo-elements, writes throw. About 25.
- F. CSSOM: CSSPropertyRule, CSSStartingStyleRule,
  CSSFontFeatureValuesRule; @counter-style descriptor order; webkit
  aliases; small rule and sheet details. About 12.
Decision (2026-11-15): model jsdom 31 as it is, quirks included where a
test can observe them (initial font-family `monospace`, `outline: none`
read as `medium`, a bad url() emptying its block), as for every earlier
version; list the ones that differ from browsers in docs/differences.md.
Order (one PR each, foundational first): A; D1/D2 (units, var()); D3 and
the root color-scheme; B (B1 components, then B2 gradients and the
rest, 2026-11-16); C; E1, E4, E5/E6 (three PRs, 2026-11-18); D3b (colors in values of more
components, 2026-11-16), D4/D5 and shadow scoping; F.
`NEWEST_MODELED_JSDOM` moves to 31 only when all parts are in.

## 2026-11-15: jsdom 31, CSS part A: the CSSOM block model (branch feat/269-jsdom31-css, #269)

The 31 profile gets its own style surface ('jsdom31', flagged cssom31),
and its declaration blocks follow css31.js, written from CSSOM and
checked black box against 31.0.1:
- A block holds longhands only. A shorthand sets its longhands (jsdom 31's
  lists, measured by scripts/gen-css31.mjs into src/css31-data.js: 156
  shorthands, some unlike @webref's, as background with
  background-repeat-x and -y, or vertical-align); a CSS-wide keyword sets
  it in each; var() or a system font leaves them pending ('' each, the
  shorthand read as written while all are).
- Parsing, a declaration given again replaces the earlier one and moves to
  the end, unless the earlier is !important and it is not. setProperty()
  and the accessors change a declaration in place; a write that changes
  nothing leaves the style attribute alone.
- cssText writes a run of longhands as the first shorthand, in CSSOM's
  preferred order (more longhands first), whose longhands are all there
  with one importance and that has a value. Composed: the box shorthands,
  pairs (overflow, gap, place-*), flex, outline, border and its sides,
  border-image, border-radius, background (per layer), background-position
  and -repeat, font and font-variant. A shorthand not composed yet reads as
  written while its longhands are the ones that write set.
- Names jsdom 31 drops (50, keeping their accessors) are dropped; names
  not in lowercase are lowercased again (28.1 to 30 drop them).
Values themselves still serialize as jsdom 30 declared them (part B):
`50% auto` is `50%`, an upper-case or -webkit- gradient is none.
Against jsdom 31.0.1: 148 of the default parity tests differ now (170
before).
Load (bench/load.js, 5 interleaved runs of its 7-process median, node
22.17.1): cold load 26.1 ms on main, 26.9 ms here; first window 2.29 to
2.32 ms. The cost is css31.js and its data, kept as one JSON string parsed
when a jsdom 31 window first needs it (as object literals it was 1.1 ms);
taken for the jsdom 31 profile, within the 30 to 40 ms budget.
Merged as #322 (2026-11-16), after four review rounds: font keywords,
calc() corners, the corner and two-corner radius shorthands, logical
groups by mapping, commented shorthand writes, font-variant none alone.

## 2026-11-16: jsdom 31, CSS part D1/D2: computed lengths and var() (branch feat/269-jsdom31-computed, #269)

With compat.computed31 (jsdom 31), black box against 31.0.1:
- var() is substituted at computed-value time (src/var-substitution.js,
  from CSS Custom Properties 1): a custom property's computed value
  replaces var(--x), else the fallback; a cycle or a var() with neither
  makes the value invalid at computed-value time: unset, a custom
  property ''. The result is parsed as the property's declared value
  (invalid: unset). A shorthand with var() leaves its longhands pending in
  the block (part A); the cascade carries them as PENDING31 values with
  the shorthand and its text, and a longhand computes from the
  substituted shorthand.
- An initial 0 length is 0px; the small, large and dynamic viewport units
  and the container units resolve (1024 x 768, a container unit as the
  small viewport's); a line-height number computes to px from the
  element's font size and inherits as the number; lh and rlh read the
  line-height (normal 1.15 times the font size), cap is 0.905 em;
  font-size: math is the parent's; the initial font-family is monospace.
- css31.js: no shorthand is written over a longhand with var() of its own
  (margin: 1px; margin-top: var(--m) stays four longhands).
Against jsdom 31.0.1: 137 of the default parity tests differ (148 on
main). Found on the way, for later parts: jsdom 31 maps the user agent
sheet's logical properties to physical ones (p's margin-block-start 1em
gives margin-top 16px; ul padding-left 40px): part E. An upper-case
VAR() is a var() to jsdom 31 (warpdom drops the declaration): part B.
Computed gap and vertical-align (a shorthand in 31): D4/D5.
Review rounds: var( in a string, a comment, a quoted url() or after an
escape is text, not a reference (also for jsdom 31's shorthand expansion:
font: 16px "var(--a)" expands; shorthands.js expand takes tokenVars);
comments in var() arguments and at a substituted value's ends go, CSS
whitespace only (U+00A0 stays); a cycle invalidates all its members
whatever their fallbacks; a name that is no custom property's takes the
fallback; a custom property substituted to nothing is a space, so no
fallback is taken for it. Left for part C: jsdom 31 keeps a declared
empty custom property (--b: ;) as a space and a name with U+00A0 as
written, and drops url(a\)var(--b)) when parsing. Found, not changed
(1.0 range): jsdom 20 to 30 differ from warpdom on quoted var( text (font:
16px "var(--a)" in 23 to 26, font-family read through font in all,
border-image: url("var(--x)") after border in 27 to 30). Later rounds: a
custom property with var() is substituted once per element (kept with
the cascaded values; a chain using each one twice was exponential), and
substituted pieces keep token boundaries (1 then px is 1/**/px, jsdom
31's pair table). Found for part B: jsdom 31 drops a malformed calc()
(calc(10 px), calc(1px 2px)) when parsing; warpdom keeps it. Names are read
with their escapes decoded (\76 ar( is var(), var(--\62) reads --b; an
escaped space continues a name), hashes and at-keywords are no var().
Also for part B/C: jsdom 31 decodes escapes in family names (\61 b is
ab) and drops var\( and an escaped url( holding var() when parsing. A custom
property's computed value of more than 65536 tokens (comments not
counted) is invalid, as in jsdom 31; that also bounds a doubling chain.
For part C: jsdom 31 drops comments at a custom property's ends when
parsing (--b: x/**/ is x).
Load (bench/load.js from the same directory, 5 interleaved runs, node
22.17.1): cold load 26.9 ms on main, 27.0 ms here.

## 2026-11-16: jsdom 31, CSS part D3: colors and the root's color-scheme (branch feat/269-jsdom31-colors, #269)

With compat.computed31 (jsdom 31), black box against 31.0.1:
- Colors resolve with channels rounded once (hsl(102, 53%, 61%) is
  rgb(134, 208, 103), rgb(113.45, 0, 0) rgb(113, 0, 0)) and the alpha in
  8 bits, written with the fewest decimals that keep its byte as a hex
  alpha is (rgba(0, 0, 0, .1234) is 0.12, 0.002 is 0.004), declared and
  computed alike (colors.js resolveColor 'jsdom31'; css.js legacyColors and
  compat.legacyColors carry it).
- The default color is CanvasText under the root's color-scheme, and an
  element inherits its parent's color as computed (the 29.0.2 to 30 rule,
  an undeclared color as CanvasText under the element's own color-scheme,
  is gone); a system color, or color: initial, takes the element's own
  color-scheme, which is dark when it names dark and not light, in any
  case and order (only dark, dark foo, DARK; not light dark). ButtonText
  under dark is white (27 to 30: rgb(255, 255, 155)).
- Initial values: outline-color and caret-color currentcolor (their auto
  is currentcolor too, inherited as the keyword), accent-color and
  scrollbar-color auto, stroke and text-shadow none, stop-color black;
  other keywords compute to themselves (context-fill, none), not 30's
  transparent. accent-color, box-shadow-color, fill and stroke keep
  currentcolor, and a mix of it, as declared (also when inherited).
- color-mix() in srgb as CSS Color 5 mixes (colors.js mix31): one color or
  more, the missing percentages sharing what the given ones leave, an
  even mix at alpha 0 when they add up to 0; the colors as given (hsl()
  and alpha not rounded first), system colors under the element's
  color-scheme; channels and alpha to 6 digits, the alpha left out when 1.
Not modeled: a currentcolor in a mix is the computed color (rounded, alpha
in 8 bits), where jsdom 31 mixes the color as declared (hsl(0 50% 50% /
.1234) gives 0.972539 and 0.5617 there, 0.972511 and 0.5615 here); other
interpolation spaces (oklab) stay as declared.
Against jsdom 31.0.1: 132 of the default parity tests differ (137 on
main). Found on the way, for later parts:
- D3b (next with D4/D5): colors inside values of more components as
  jsdom 31 computes them: shadows color first with currentcolor left out
  (text-shadow: 1px 1px red is rgb(255, 0, 0) 1px 1px; 1px 1px
  currentcolor is 1px 1px; box-shadow inset last), scrollbar-color both
  colors (currentcolor kept), fill and stroke url("#x") then the color,
  gradients' colors, a color-mix() followed by other components.
- Shadow scoping: jsdom 31 inherits through the flat tree (a shadow
  tree's top from its host, a slotted element from its slot), for every
  inherited property; warpdom's shadow top has no parent.
- Part E: display: initial, unset, revert and revert-layer (and inherit
  through var()) compute to the element's default display (block for a
  div; warpdom inline or the keyword); form controls' user agent colors
  (button rgb(51, 51, 51) on rgb(204, 204, 204), input, select and
  textarea white backgrounds); a logical border color and its physical
  one cascade together (border-top-color: green; border-block-start-color:
  lime gives lime).
- Part B: declared color-mix() written with every percentage (blue 25%,
  red 75%), color-scheme in canonical order (dark only), keywords in
  lowercase (Transparent).
Speed (scratchpad benchcol.mjs: 200 elements, color, background-color,
border-top-color, outline-color and caret-color read through a fresh
getComputedStyle, 300 passes; 5 interleaved runs, node 22.17.1, medians):
the 31 profile 167.5 ms on main, 194.1 ms here, as outline-color and
caret-color now resolve currentcolor (the element's color, as jsdom 31
computes them) where 30's constant transparent was; the first three alone
126.2 ms on main, 104.8 ms here (no color-declared walk). The 30 profile
164.0 and 168.6 ms (noise). Cold load 31.0 ms on main, 31.3 ms here.
Review round (#324): an alpha whose byte is 255 is opaque (rgba(1, 2, 3,
0.999) is rgb(1, 2, 3), declared too); an inherited auto or currentcolor
given by var() (--a: auto; caret-color: var(--a)) is the keyword, read
after substitution; darkScheme31 and mix31 read without temporary arrays.
Merged as #324 (2026-11-16).

## 2026-11-16: jsdom 31, CSS part B1: declared values in canonical form (branch feat/269-jsdom31-declared, #269)

With the jsdom 31 surface, black box against 31.0.1, a declared value is
written as jsdom 31 writes it (declared31.js), read against the
property's grammar (css-values.js traceValue: each token labeled with
what the grammar reads it as; a 0 that could be a number or a length is a
number, each part as long as it can be):
- numbers to 6 significant digits (.5 is 0.5, 1234567 1234570), units in
  lowercase, a 0 read as a length 0px and as an angle 0deg; keywords,
  predefined counter styles and function names in lowercase (translateX
  as specified), other identifiers with escapes read (F\4FO is FOO);
  strings in double quotes (the end closes one; a line break in one makes
  the declaration invalid), url() quoted; a comma and one space, a /
  between spaces;
- family names as identifiers when each word is one and the first is no
  generic family ("Helvetica Neue" is Helvetica Neue; serif x is invalid,
  emoji x and fangsong x are names); font keeps a family given twice;
- per property: shadows color first without currentcolor and trailing
  0 blur and spread, inset last; transition and animation in canonical
  order without initial values (all, none when every one is);
  background-size of one value with auto; translate, scale, transform-
  origin and object-position (horizontal keyword first, one value with
  center), counters with their integers, grid lines with omitted ends,
  clip's rect(), aspect-ratio with auto first and / 1;
- math functions simplified as CSS Values 4 says (calc31.js): canonical
  units, terms added up and sorted, products by numbers, min(), max() and
  clamp() of comparable values (px, deg, s, hz, dppx, numbers; not % or
  em) resolved or reduced, round(), mod(), rem(), abs(), sign(); a math
  function of another type or malformed is invalid (width: calc(0)).
Against jsdom 31.0.1: 114 of the default parity tests differ (132 on
main). Left for B2: gradients (default direction, shape and position
left out; to bottom right is to right bottom), declared color-mix() with
every percentage, color-scheme in canonical order, other color functions
(lab(50% 20 30) is lab(50 20 30)), x default as a family name (warpdom's
grammar rejects default there), an empty string as animation-name.
Speed (scratchpad benchdecl, node 22.17.1, 5 interleaved runs, medians):
a value first seen in the 31 profile is now read against its grammar
(labels cached by the value's shape, matches remembered within a trace):
20,000 new box-shadow values 132 ms on main, 164 ms here; transform 26 and
53 ms; repeated values (cache hits, six properties, 120,000 sets) 28.3
and 29.4 ms (the stored values are the longer canonical ones). The 30
profile is unchanged. Cold load 28.4 ms on main, 29.2 ms here (two
modules, declared31.js and calc31.js).
Review round (#325): scale and an iteration count with a math function
(scale: calc(2) threw), min() and max() of two types invalid also inside
a sum (min(1px, 1s)), number functions with their argument counts
(sqrt(4, 9) invalid), an easing keyword as the animation name or the
transition property kept readable (1s ease ease; the property last),
clip's CSS-wide keywords, family names not passed through 30's string
rules again (a backslash stayed), a trace that does not match not cached
by shape (font-weight: 1001.1 then 123.4567); declared31.js fails open.
Against jsdom 31.0.1 now 112 (132 on main); 20,000 new box-shadow
values 153 ms, transform 49 ms. Second round: clamp() of two types
invalid and kept typed, counters with a math function as their integer,
each animation and transition keyword filling its part once, the part
kept at its initial value when the name or property is that keyword
(1s infinite infinite, 1s 1 infinite, 1s normal normal). Third round:
auto as an animation duration (spin auto is spin), an escaped CR LF in
a string as one continuation, the trace cache by shape off where the
trace checks a numeric bound (font-weight; bounds inside colors do not
count): box-shadow 150 ms, transform 48 ms. Fourth round: auto after the
duration and the name is the timeline (spin 1s auto is 1s spin), a
default fill mode or auto duration kept when the name is that keyword
(1s none forwards, auto auto). Not modeled: jsdom 31 reads the parts by
its grammar, so spin 1s auto auto is auto 1s spin (1s the delay); here
the first time is the duration. Fifth round: a clip that does not read is
invalid (it replaced the valid one before it), the end closes a function
or string left open (rect(1px, 2px, 3px, 4px is valid), products and
quotients of typed values resolved for one comparable unit (10px / 2px
is 5, 1px * 1px / 1px is 1px); others stay as written, where jsdom 31
reorders them (calc(100% / 2px * 1px) is calc(100% * 1px / 2px) there). Sixth round: percentages
in a calculation go with lengths only (calc(10% + 1deg) is invalid), and
clip's edges are lengths only (no 1deg, no calc(10%)). Seventh round: a unit
CSS does not have makes a calculation invalid (calc(1foo)), NaN wins in
min() and max() in any order, a clip with var() or env() anywhere is
kept as written.
Merged as #325 (2026-11-17), after seven review rounds.

## 2026-11-17: jsdom 31, CSS part B2: gradients, color functions, background boxes (branch feat/269-jsdom31-declared-b2, #269)

With the jsdom 31 surface, black box against 31.0.1:
- Gradients (declared31.js): the first argument without its initial
  values (to bottom, ellipse, farthest-corner, a center position, from
  0deg, in srgb, shorter hue) and in canonical order (direction or shape
  and size, position, color space); a corner and a position with the
  horizontal side first, a position of one value with center (at top is
  at center top), circle left out before one length; a stop of two
  positions as two stops (red 10% 20% is red 10%, red 20%). jsdom 30's
  gradient rules no longer run for jsdom 31.
- Color functions (color31.js): lab(), lch(), oklab() and oklch() with
  percentages as numbers, L clamped, hues in [0, 360), an alpha of 1
  left out; color() with its space in lowercase (xyz is xyz-d65);
  rgb() with none as color(srgb ...); inside color-mix() rgb() and hsl()
  in their modern form; color-mix() without in oklab and shorter hue,
  missing percentages filled in, two of 50% left out; light-dark() and
  contrast-color() with canonical colors; device-cmyk() invalid.
- color-scheme with only last; a background of initial values written
  in any case is none (background: REPEAT).
- The background shorthand: a size of one value gets auto (/ 20px is
  20px auto); text or border-area as a layer's only box, or before the
  other box, is the clip with a border-box origin, written alone;
  padding-box padding-box is written once; a color function warpdom does
  not resolve alone (color-mix(), lab(), light-dark(), ...) is the layer's
  color (it was dropped, background: none; also on main). The shorthand
  reading is shared, so this also brings warpdom's 27 to 30 profiles to
  jsdom's result there (background: color-mix(...), light-dark(),
  oklch(), color() set background-color; 15 cases that differed on main). Found, not
  changed (1.0 range, also on main): jsdom 27 to 29 write lab(50% 20 30)
  in background as lab(50 20 30), and jsdom 30 drops it from background
  (url("a.png") alone; background: lab(50% 20 30) declares nothing,
  only with a percentage L); warpdom's 27 to 30 profiles keep it as
  written, and with this change also as background-color.
Not modeled: warpdom computes color-mix() from the declared text, and
jsdom 31 declares #0000ff80 in a mix as rgba(0, 0, 255, 0.5), so the
computed mix uses alpha 0.5 where jsdom 31 uses 128/255 (0.75 against
0.75098; dropped from the colors31 parity list). Left for later: -webkit-
and -moz- gradients (jsdom 31 keeps them in background-image), x default
as a family name, an empty string as animation-name; computed gradients
and the computed background shorthand (D3b, D4).
Against jsdom 31.0.1: 109 of the default parity tests differ (112 on
main). Cold load (bench/load.js, 5 interleaved runs, node 22.17.1): 30.3
ms on main, 31.1 ms here (color31.js); declared box-shadow values
unchanged (scratchpad benchone, 164-181 ms both).
Review round (#326): color-mix() percentages written out of [0, 100]
invalid, all equal and adding up to 100 or more left out (red 80%, blue
80% is red, blue), a negative filled-in remainder mixing in nothing when
computed (colors.js mix31); a rejected color inside light-dark() or
color-mix() rejects the value; a gradient's color space takes only its
name and hue method (in oklab circle at top is circle at center top in
oklab); a position of four values reorders its side and offset pairs. Second
round: the negative remainder is invalid when read again (cssText =
cssText drops it, as in jsdom 31), and a jsdom 31 style attribute that
the style object wrote is computed from the declarations it holds, not
its text parsed again (cascade.js inlineDeclarations); rgb() with an
alpha of none is color(srgb ...), its channels clamped. Third round: a
remainder declared31.js generated stays when css.js writes the value
again (canonical31's reread; background: ... repeat); a percentage given
by any math function (abs(-25%) is calc(25%)), which mix31 reads too;
filled-in percentages are held at full precision in the declaration and
written to 6 digits when read (present31: getPropertyValue, cssText, a
mix kept as declared when computed), so a computed value mixes the exact
ones, as jsdom 31 does, while the same 6-digit text written by hand keeps
the alpha multiplier (0.999999); a nested mix gives its enclosing one its
exact channels (colors.js lastMix31); calc() percentages are read by the
jsdom 31 mix only. Found, not changed here (1.0 range): jsdom 29 and 30
declare color-mix(in srgb, red calc(25%), blue) as red 25% and compute
25/75; warpdom's 29 and 30 profiles keep calc(25%) and leave the mix
uncomputed (also on main). Later round: rounding when read is per
declaration, never for custom properties, and only for percentages inside
color-mix() (strings and url() skipped, a quoted URL's ")" and escapes
included), and never in a value with var(), kept as written; the explicit weights are a Set
(a mix of 4,000 weighted colors is declared in about 20 ms). A color
function's channels and alpha must be numbers, percentages, none or math
functions, a hue may be an angle (lab(50 20 30 / 0.5px) and lab(50px 20
30) are invalid, as in jsdom 31), and its structure is checked: three
channels, a known color() space, one alpha after a /, color-mix() with a
known space (a hue method only for a polar one) and one or more colors
each with at most one percentage, light-dark() of two colors and
contrast-color() of one; commas only in rgb()'s and hsl()'s legacy
syntax, between every component, with hsl()'s saturation and lightness
percentages there (a math function giving one counts); rgb(), hsl() and
hwb() with math functions resolve (hsl(120, calc(50%), 50%) is rgb(64,
191, 64)), percentages in a channel comparing in min() and max(). A value with env() or attr() (outside strings
and url()) is not rounded when read either. Left for later: VAR() in capitals is var() to jsdom 31 (kept
as written there; warpdom drops the declaration).

## 2026-11-17: jsdom 31, CSS part C: declaration lists as CSS Syntax 3 reads them (branch feat/269-jsdom31-parse, #269)

With the jsdom 31 surface, a style attribute, cssText, a rule's block and
a value given to setProperty() or an accessor are read by parse31.js
(CSS Syntax 3's tokenizer and "parse a list of declarations", written
from the spec, black box against 31.0.1); each declaration then goes
through declaredValue and set31 as before (css.js parseInto31). The 26
to 30 profiles keep the old splitter.
- A string ending at a line break is a bad string, so the next quote
  starts one that runs to the end; an unquoted url() with whitespace, a
  quote or a parenthesis inside is a bad url. A value with either is
  invalid (--x: url(a b.png) too), as is a ), ] or } that closes nothing
  (var(--a)) ) and a ! outside blocks or right in var()'s arguments not
  followed by important (red !b, var(--c, a !b)); a ! in a block is kept
  (--x: [a !b]).
- A ; inside (), [] or {} belongs to the value; blocks, a string and a
  comment left open at the end are closed there (var(--a is var(--a),
  "a b is "a b", setProperty('--x', '(a') is (a)); an !important inside
  a block left open is no priority (--v: [a; !important]).
- !important in any case at the end, read again while it ends so
  (red !important!important is important).
- Comments: a custom property's value without those at its ends; in
  other values a comment between two components is a space (1px/**/2px).
  A custom property read as nothing (--x:;) holds one space and is
  written --x: ; ; one set to whitespace by a script is written --x:  ;
  (decl.parsedEmpty).
- Names with their escapes read (--\61 b is --ab), and in a normal
  property's value identifiers, hashes and units too (\72 ed is red,
  1p\78 is 1px, #\66 ff is #fff), when the text still reads the same
  (\31 0px stays); an escape takes CRLF after it as one whitespace.
- var() in any case (VAR(--a)) is var(), kept as written.
Found, not modeled: jsdom 31 logs "Could not parse CSS stylesheet" for a
sheet with a bad string, a bad url, a closer of nothing or a block left
open in a rule (the rules come out the same); warpdom logs nothing, in
any profile.
Performance: tokens go into typed arrays reused from call to call
(type, start, end, closed), no object per token; names are decoded only
where needed. A style attribute read under the jsdom 31 profile costs
1.41 us against 1.26 us on main (scratchpad e-bparse, 5 interleaved
runs, node 22.17.1; a first version with token objects was 1.74 us):
the price of tokenizing whitespace and comments the old splitter skipped,
for the parse errors jsdom 31 has; other profiles do not run it, and
bench:hot has no style members. Cold load 29.6 ms on main, 30.1 ms here
(parse31.js).
Against jsdom 31.0.1: 98 of the default parity tests differ (108 on
main; 96 after the review rounds).
Review round (#327): VAR() is var() only for a property jsdom 31 knows
(not-a-property: VAR(--x) is dropped); an empty custom property marks
the declaration only when it is held (--x: red !important; --x:; keeps
red); an at-rule ends at a ; or at the } of its block (@media x { ... }
left: 1px keeps left); a run of comments is one separator
(1px/**//**/2px); backslash searches bounded to their span (a search to
the end of the text per name was quadratic), and skipped for a text
with no backslash (style attribute parse 1.48 us here, 1.34 us on main,
7 interleaved runs at a load average of 17). Found, not modeled: jsdom
31 keeps a nested rule (CSS Nesting) in a style rule's block (.a {
@media x { color: red } left: 1px }); warpdom drops it, keeping the
declarations after it (main drops those too).
Second review round (#327): a custom property's name is written as an
identifier (--a\3a b is --a\:b, CSSOM's serialize an identifier); an
unquoted url() left open is closed at the end, and a string left open
loses a backslash left at its end before its quote ("a\ is "a");
non-printable characters make an unquoted url() a bad url; an escaped
CRLF in a string is one line break (the accessor path is not
preprocessed); \- in a value stays escaped (font-family: \- is "-").
Third round: a unit decoded from escapes may start with e (1\65 m is
1em; letters alone cannot be read as an exponent). A unit decoded to e alone before a + stays escaped (1\65+3px is not
1e+3px).
Fourth round: in a block, string or comment left open at the end,
whitespace and comments at the end are its own (--x: (a /* b is (a /*
b*/), setProperty('--x', '(a ') is (a ), trimmed31); a backslash at the
very end is an escape for U+FFFD (a\ is a\uFFFD), and escapes that
decode to non-ASCII letters are read in a value (\e9 t\e9).
Fifth round: a normal property's value with var() keeps its comments
as written, as a custom property's (var(--a /*b*/ c); comments at its
ends go from a declaration list, stay from setProperty(), as on main),
and a comment left open at the end is closed only where comments are
kept (calc(1px /*b is calc(1px), var(--a /*b is var(--a /*b*/)). Found,
not modeled: jsdom 31 drops a comment left open right after a name in
var() (var(--a/*b is var(--a); warpdom gives var(--a/*b*/), main
var(--a/*b).
Merged as #327 (2026-11-17).

## 2026-11-18: jsdom 31, CSS part E1: the cascade's origins, logical properties, the user agent sheet (branch feat/269-jsdom31-cascade, #269)

Decision (2026-11-18): part E in three PRs, as E1 alone grew to the
cascade's core: E1 (this); E4 (@media and @supports evaluated, media text
normalized); E5/E6 (computed styles live and empty for a disconnected
element or one outside the flat tree, pseudo-elements, writes throw).
jsdom 31's cascade, black box on 31.0.1 (cascade.js cascade31):
- The user agent sheet is a lower origin again: CSS Cascade 5's order,
  its !important declarations first (they win over the page's and the
  style attribute's !important ones: input[type=hidden] stays hidden),
  then the attribute's !important, the rules' !important, the
  attribute's, the rules', the user agent sheet's. * { display: inline }
  makes a div inline, .x { display: block } shows an element with hidden.
  !important rules meet by specificity again (28.1 to 30 by order).
- Logical properties (logical.js): each shares its cascade with the
  physical property it maps to in the element's writing mode and
  direction (margins, paddings, inset, border widths, styles and colors,
  sizes, overflow, corner radii, scroll margins and paddings,
  overflow-clip-margin, contain-intrinsic sizes; all five writing modes,
  225 mappings checked): the winner of the two sets both. A pending
  partner computes from its shorthand by its own name. The flow is
  inherited, kept with the cascaded values.
- Its user agent sheet (ua-sheet.js HTML31): the rendering section as it
  now reads (margin-block and margin-inline on headings, paragraphs,
  lists, figure, blockquote, hr, fieldset and dd; [hidden] and
  until-found, which is content-visibility: hidden; :link LinkText; no
  sectioned h1 sizes), with jsdom's form control rules: Field and
  FieldText on text inputs, select and textarea, ButtonFace, ButtonText
  and ButtonBorder on buttons and color inputs, align-content (unsafe)
  center, select inline-block, option and optgroup block, the image
  input's overflow: clip and overflow-clip-margin: content-box
  !important.
- display is blockified (CSS Display 3, 2.7): of the root, of an
  absolutely positioned or floated element, of a flex or grid item
  (through display: contents; -webkit-box is no container); inline-flex
  is flex, a table part block, ruby block ruby.
- Logical border widths compute to 0px without a border style.
ua-sheet.js also indexes a rule whose subject is an :is() of type
selectors by those tags, and skips attribute-bound rules ([popover],
:link) for an element without the attributes (lookup, as uaRuleOver).
Found, for D4/D5: warpdom's jsdom 31 blocks set every longhand of
text-decoration, text-align, white-space, list-style,
overflow-clip-margin and the logical border shorthands
(border-block-start, border-inline-color, ...) to its initial value
(text-decoration: underline reads text-decoration-line none; main too),
and the computed style reads text-align, white-space, vertical-align and
overflow as longhands; jsdom 31 writes display math, flow and
inline-list-item as inline, block and inline-list-item (part B). Not
modeled: writing-mode: tb-rl makes jsdom 31's getComputedStyle() throw
a TypeError on read.
Speed (scratchpad e-bcas.mjs: 320 elements, display, visibility, color,
margin-top, padding-left and font-weight through a fresh
getComputedStyle, an attribute set each pass, 300 passes; 5 interleaved
runs, node 22.17.1, medians): the 31 profile 250.9 ms on main, 325.3 ms
here; the 30 profile 250.5 and 247.4 ms (unchanged). Reason: jsdom 31
computes more. About 28 ms of the 75 are the user agent sheet's em
margins now computed (headings, p, ul); the rest the logical partner of
each margin and padding read and the blockification reads (position,
float, the parent's display), as jsdom 31 does them. Tried and dropped
(no gain): testing a group's other properties for any declaration
before finding the flow, and a tag-level test before the partner's
cascade. Cold load 31.4 ms on main, 31.2 ms here.
Against jsdom 31.0.1: 83 of the default parity tests differ (94 on main).
Review round (#328), each reproduced on 31.0.1: the user agent sheet
applies to HTML elements only (an SVG title or hidden g is inline, a
foreign div inline), SVG ones have two rules (svg:not(:root) overflow:
hidden, a:link cursor: pointer, xlink:href too); unicode-bidi: plaintext
for pre, textarea and the text inputs with dir=auto; revert and
revert-layer in the page's declarations roll back to the user agent
sheet's value, of the logical pair too (p { margin-top: revert } is
16px); a logical property reads its physical one's computed value
(margin-block-start: inherit takes the parent's margin-top, not its
margin-block-start); the flow reads text-orientation (upright makes
vertical-rl and vertical-lr ltr) and all, is kept until text changes when
a dir=auto or bdi direction decides it, and is found in a loop over the
ancestors (jsdom 31 overflows its stack at a depth of 3000; not
modeled); the root's display: contents is block; a flex item's box
parent is its assigned slot, a shadow root's child's its host;
overscroll-behavior is a logical group; partner names are kept per flow.
Speed after the round, same benchmark (load average 4): main 258.0 ms,
before the round 342.3 ms, after 346.9 ms (noise).
Second round: the flow is found before a pair's first winner (finding it
cascades writing-mode and the others, which overwrote that winner's
level: margin-right: 9px !important lost to margin-block-start: 5px when
read first).
Third round: a dir=auto input's or textarea's value decides its
direction as text does: value writes, resets and type changes advance
the document's textRev (forms.js valueChanged). Checked, not changed:
display: inline flow-root list-item blockified is list-item in jsdom 31
(not flow-root list-item).
Merged as #328 (2026-11-18).

## 2026-11-18: jsdom 31, CSS part E4a: media queries and @supports (branch feat/269-jsdom31-media, #269)

Decision (2026-11-18): E4 in two PRs: E4a (this: media queries and
@supports evaluated, written as jsdom 31 writes them, applied at any
depth; a style element's media) and E4b (@layer, with Cascade 5's layer
order and revert-layer, and @scope with its proximity: both applied by
jsdom 31, black box).
conditions31.js, black box on 31.0.1 (179 queries, 47 conditions):
- Media queries as Media Queries 4 and 5 read them, at jsdom's 1024 x 768
  screen: 1dppx, 8 bits per color, a fine pointer that hovers, scripting,
  no preferences, the browser display mode; the device 0 x 0
  (device-aspect-ratio alone true, matching 0 / 0 only); em, rem, ch and
  ic 16px (ch is half an em in computed values, as jsdom 31 has it), ex
  8px, lh 18.4px, cap 14.48px. Unknown (an unknown feature, a value of
  the wrong type, % in calc()) is false, and stays unknown under not. A
  query is evaluated as written, its text kept to 6 digits ((width:
  1024.0000001px) is written (width: 1024px) and does not match).
- Written: known features lowercase as name: value (ranges a < name <=
  b), canonical values (0 is 0px, .5em 0.5em, ratios a / b, math
  simplified: calc(101px)), all and a condition as the condition; other
  text as written, trimmed and collapsed ((hover:BOGUS)); a query that
  does not parse "not all".
- @supports as CSS Conditional Rules 5: declarations checked with the
  profile's rules (!important allowed; a custom property's value fine but
  for a ;), selector() of one complex selector, font-tech(), font-format()
  and at-rule() by their lists, anything else false. A prelude that does
  not parse drops the rule; conditionText with lowercase keywords.
  CSS.supports alike.
- The cascade applies @media and @supports rules where they match, at any
  depth, and skips a style sheet whose media do not match; a style
  element's media attribute set later changes its sheet's media in place.
Not modeled: selector(:-webkit-autofill) is true in jsdom 31 (warpdom's
engine does not know it).
Load (bench/load.js, 7 interleaved runs, node 22.17.1, medians): cold
load 30.0 ms on main, 31.3 ms here. Reason: the module (one, merged from
two: each module costs the loader about 0.5 ms; 0.3 ms is its own).
Against jsdom 31.0.1: 77 of the default parity tests differ (83 on main).
Review round (#329), each reproduced on 31.0.1: prefers-color-scheme
reads the document's first meta color-scheme (dark when it lists dark
and not light; live: an index whose media read it is made again with the
tree); a math value must be the whole value ((width: calc(1024px) junk)
is general enclosed) and a calculation is compared unrounded; only CSS
whitespace is trimmed (U+00A0 is text); a ] or } closing nothing makes a
media query not all and drops a @supports rule; a parenthesized
condition may start with a function ((selector(div))); env() of the
names jsdom 31 knows; selector() with known pseudo-elements only, an
escaped comma is no list; a custom property's ; inside a string is
fine; a name the profile drops is unsupported (cue-before); a style
element's media attribute sets its sheet's media in place when written
(an attribute step); MediaList: queries compared as written, two queries
deleted as none, a value converted before the list is cleared; a style
sheet nested more than 128 deep has no rules (jsdom 31 also reports
"Could not parse CSS stylesheet", not modeled); CSSStyleProperties is
read on the first declaration check, not at window creation.
Cold load after the round (7 interleaved runs, load average 4): 35.7 ms
on main, 37.1 ms here (the module, as above); window creation 3.17 and
3.15 ms.
Second round: comments separate components (screen /* x */ and (color)
is screen and (color); CSS.supports reads them so), an escaped quote
stays in its string, a function's ] or } closing nothing invalidates too,
::x inside a string is no pseudo-element, deleteMedium converts its
argument once.
Third round (Copilot's previously missed items, each probed): a [ or {
left open in a condition makes it fail (not ([) is false); comments in a
two-argument CSS.supports() value are not the value's (--x, /* ; */ is
supported); pseudo-element names are checked with their escapes decoded
(::b\65 fore is ::before). Checked, not changed: 6000 parentheses make
CSS.supports() throw a RangeError in jsdom 31 too.
Closer look after the third round: identifiers are read with their
escapes decoded in media queries (\73 creen is screen, (m\in-width: ...)
min-width) and in @supports keywords, function and property names
(n\6f t, sel\65 ctor(), (\64 isplay: grid)).
Fourth round: a hex escape in an identifier reads its digits one way only
(the identifier patterns backtracked exponentially on a long run of
escapes: 221 ms for nine); -- alone is no property name in
CSS.supports.
Closer look after the fourth round (custom properties): a custom
property's value given alone to CSS.supports has no ! and no closer of
nothing at its top level (--x, a !important and --x, a)b are
unsupported); in a condition only a final !important is allowed ((--x:
a!b) is not); CSS.supports(condition) closes what is left open at the
end ((display: grid is supported).
Closer look after the fifth round: the depth limit skips an unquoted
url()'s parentheses (one token; a sheet with url(((( was dropped).
Found, not this part (main too): a string broken by a newline in a
sheet (a { content: "x NEWLINE } b {} c {}) leaves jsdom 31 three rules,
warpdom one (part C's recovery).
Sixth round: the depth limit finds a url() token with urlTokenEnd (css-
values.js): url not part of a longer name (myurl( and #url( nest), any
case, escapes skipped.
Closer look after the sixth round: a unit's escapes are decoded in media
features (100\70 x is 100px). Not modeled: a comment inside a feature's
value token (1/**/00px) splits it in jsdom 31, whose text joins the
pieces re-serialized ((min-width: 10px)) and does not match; warpdom
reads it as two components (only through the CSSOM: a sheet drops its
comments first).
Merged as #329 (2026-11-18).

## 2026-11-18: jsdom 31, CSS part E4b: @layer and @scope (branch feat/269-jsdom31-layers, #269)

jsdom 31's cascade, black box on 31.0.1 (46 cases; cascade.js):
- @layer (CSS Cascade 5): layers ordered by first appearance across the
  sheets (blocks and statements, dotted names, anonymous layers apart; a
  layer named only in a @media or @supports that does not apply is not
  ordered); normal declarations: a layer's sublayers before its own
  rules, the unlayered ones last; !important ones the other way round,
  the style attribute's over them all. revert-layer rolls back to the
  layers below (from the attribute: to the rules), then to the user agent
  sheet.
- @scope (CSS Cascade 6): a scoped selector without :scope or & has
  :where(:scope) before it (& is :scope); it matches from a root (an
  ancestor or the element matching the start; no start: the sheet's
  element's parent), not at or past the limit; proximity (hops from the
  nearest root) decides after specificity, an unscoped rule's being the
  farthest.
- Precedence everywhere, the logical pairs too: level, layer, specificity,
  proximity, order (win31, beats31; the first winner is kept in an object
  made once).
Speed (e-bcas.mjs, 5 interleaved runs): the 31 profile 348.7 ms on main,
351.0 ms here; the 30 profile 257.4 and 251.9 ms (noise).
Against jsdom 31.0.1: 77 of the default parity tests differ (none of
them uses layers or scopes; layers31.test.js does).
Review round (#330), each reproduced on 31.0.1: & and :scope are found as
tokens, outside strings and attribute selectors ([data-v="&"] stays, &
is replaced where :scope is there too); a nested @scope's roots and
elements are in the enclosing scope, within its limit; a scope whose
start or end reads text (:empty) makes the index text-dependent;
revert-layer rolls a logical pair back together (margin-top:
revert-layer with margin-block-start in the same layer gives the layer
below's margin-top), the winner of both names among the layers below
found each round (pair31). Speed after the round: 340.4 ms on main,
343.9 ms here (noise).
Second round: the style attribute's revert-layer is a candidate of the
pair like its other declarations (the attribute's later one wins first),
then rolls both names back to the rules (to the !important rules from an
!important one); layer names are read with their escapes decoded (\61 is
a; an escaped dot is part of a name); an escaped :scope (:sc\6f pe) is
:scope.
Third round: rolled back from the style attribute, the rule found keeps
its own level (2 or 4), so its own revert-layer rolls back below its
layer (the read looped: div { color: revert-layer } with style="color:
revert-layer").
Fourth round: an !important revert-layer with no !important declaration
below rolls back to the normal declarations of the layers below it (in
normal order: @layer a { color: red } @layer b { color: revert-layer
!important } is red), then to the user agent sheet; a layer name's parts
are split at dots outside escapes (a\\.b is a\ and b); the enclosing
scopes' checks are kept for one match (nested @scope rules took
exponential time: 15 ms at 20 levels, now 0.5 ms).
Closer look after the fourth round: a nested @scope's start is matched
with :scope the enclosing scope's root, and & in a prelude is :scope
(@scope (.outer) { @scope (:scope > .inner) { ... } } applies to the
outer's child .inner only).
Closer look after the fifth round: jsdom 31's @scope prelude takes
selectors with parentheses of their own ((:is(.a, .b)), (div:has(> p)));
a start or end the selector engine does not know drops the rule ((.a)),
and to( is a function, not to and a ( (cssom.js scopePrelude31; older
profiles keep the earlier parse).
Merged as #330 (2026-11-18).

## 2026-11-18: jsdom 31, CSS part E5: computed style objects (branch feat/269-jsdom31-live, #269)

Decision (2026-11-18): pseudo-elements are part E6 of their own (jsdom
31 cascades pseudo-element rules: #t::before { color: blue } gives the
::before style blue; unknown ones, ::part() and ::slotted() are empty).
jsdom 31's computed style objects, black box on 31.0.1:
- Empty outside the rendered tree: a disconnected element, one in a
  document without a window, a shadow host's child not assigned to a slot
  ('' for every property, no items; cascade.js rendered31, kept with the
  element's cascaded values). Live: the object follows the element (empty
  once removed, its rule edits read at once).
- Its items: every longhand jsdom 31 computes (544: warpdom's longhands
  but jsdom 31's shorthands, aliases and dropped names; unprefixed first,
  each group in code unit order), then the custom properties the element
  has, its own and inherited, in code unit order (names31). The indexed
  properties are defined when length is read (iteration reads it first).
- Read-only: every write throws NoModificationAllowedError, the accessors'
  too (28.1 to 30 let a setter change the value).
Found, for the shadow scoping part: a shadow tree's own sheets and the
document's (kept after rule edits, a kept element moved).
Speed (e-bcas.mjs, 7 interleaved runs): the 31 profile 340.7 ms on main,
351.7 ms here (the rendered tree check, kept per element; it was 7% read
before the cascaded values); the 30 profile 253.1 and 255.4 ms (noise).
Against jsdom 31.0.1: 68 of the default parity tests differ (77 on main).
Review round (#331): the indexed items are getters on the jsdom 31
window's style prototype (made at its first computed style), reading the
element's current names, so cs[0] works before the length is read and
is gone once the element is removed; the names are kept with the
element's cascaded values (iteration reads the length at each step: it
rebuilt them each time). Element styles' own indexed properties are
defined over the getters. Not modeled: the items are not own properties
(Object.keys() of a computed style is empty in warpdom), and past 1024.
Speed after the round: 344.1 ms on main, 353.7 ms here.
Second round: a host's child is in the rendered tree through the slot it
is assigned to, whose own place decides (a slot among a nested host's
unassigned children is not rendered, nor what is assigned to it).
Third round: a slot's own children are its fallback, not in the rendered
tree while nodes (text too) are assigned to it.
Closer look after the third round: a computed style's indexed items are
read-only (the prototype getters have no setter: cs[0] = 'x' throws in
strict code, as in jsdom 31); element styles' own indexed properties stay
writable, as decided for speed above defineIndex (jsdom 31's are
read-only too: tried and measured, style writes 22.4 ms to 38.7 ms, not
modeled), a new one defined over the getters. attachShadow() takes the
host's children out of the rendered tree (treeRev, jsdom 31 only).
Merged as #331 (2026-11-19).

## 2026-11-19: jsdom 31, CSS part E6: pseudo-elements (branch feat/269-jsdom31-pseudo, #269)

jsdom 31's getComputedStyle(element, pseudo), black box on 31.0.1 (28
cases; cascade.js pseudoName31, pseudoNode31):
- The argument: '', no colon (before) or null is the element's own style;
  ::name of the pseudo-elements jsdom 31 knows (case-insensitive; the
  legacy :before, :after, :first-line and :first-letter too) its style;
  any other (::foo, ::part(x), ::slotted(a), ::-webkit-scrollbar, a space
  after it) an empty one.
- A pseudo-element is computed as a child of its element: a node of no
  namespace, never in the tree, whose parent is the element (inherited
  values and inherit take the element's; a flex or grid element's
  pseudo-elements are blockified), with its own rules: selectors ending
  in a pseudo-element (single-colon legacy ones too) match its
  originating element, a pseudo-element's specificity added
  (index.pseudo); :hover and the others match as for the element.
- content: normal is none for ::before and ::after, and for ::marker but
  a list item's; attr() is a string of the attribute's value (the
  originating element's; "" when missing, or the string fallback;
  another fallback, or more than a name, makes it normal), the element's
  own content too.
- User agent rules: ::marker unicode-bidi isolate, tabular-nums, white-
  space pre; dialog::backdrop rgba(0, 0, 0, 0.1); a file input's
  ::file-selector-button align-content center.
Not modeled: text-align (the computed shorthand, D4/D5).
Review round (#332): a selector's pseudo-element is its last colon outside
strings, brackets, parentheses and escapes (.x\:before is a class), any
CSS whitespace or a combinator before it gives a descendant (p\n::before
is p *::before); a pseudo-element follows its element into another
document (its values cascaded again there: none in a document without a
view); ruleIndex gives a pseudo-element its own index (with the
document's metadata), so its flow (direction), custom property names
and color-scheme read its own rules; content with attr() is written
again token by token (strings double-quoted, one space between tokens;
attr( in a string is text, a ")" fallback a string). Found, not changed
(also on main): light-dark() in a computed color stays unresolved in the
jsdom 31 profile, for any element (part D3b).
Speed after that round (node 22.17.1, scratchpad e-bcas, 7 interleaved
runs, medians): computed reads 359.7 ms on main, 367.4 ms on the branch
in the jsdom 31 profile (+2%, near noise: ruleIndex's pseudo-element
check and the adoption check in cascadeCache, one property read per
cascade lookup each), jsdom 30 unchanged (265.5 vs 267.2 ms).
Second round (#332, Copilot's previously missed items): a pseudo-element
name's escapes are decoded (p::b\65 fore is ::before, in a rule and in
getComputedStyle's argument; the rule's validity is checked with each
pseudo-element written as its name, which replaces the legacy-colon
rewrite); attr()'s text is written with css.js cssString (control
characters as \a and the like); @scope's root and limits are checked
against the originating element (the scope wrapper inside originating).
Third round (#332): the whitespace ending a hex escape belongs to the
name (#\78 ::before is #x::before; one more space is a descendant);
:before(x) and the other legacy names with arguments are no
pseudo-element (an empty style); a slash in content is a token of its
own (attr(id)/attr(title) is "p" / "alt").
Fourth round (#332): a pseudo-element's node is made with the window's
own factory (window state createElementNS, raw), not
document.createElementNS, which a test may replace (jsdom 31 computes
the style with it replaced); the base selector is trimmed of CSS
whitespace only (CodeRabbit). Found, not changed (also on main, part F):
jsdom 31 keeps a leading U+00A0 in a rule's selectorText (" .t", a type
selector that matches nothing) where warpdom's CSSOM trims it with
String.trim, so  .t { color: blue } applies here in the jsdom 31
profile (jsdom 30 applies it too).
Fifth round (#332, Copilot's closer-look areas): a backslash before a
newline in a string of content with attr() continues it (nothing);
attr()'s name is any CSS identifier (non-ASCII, escapes decoded, a
leading - or --), only ASCII letters lowercased on an HTML element, a
namespace prefix (a|b) reading as missing and *|id making the value
normal. Pseudo-elements of SVG, MathML and other namespaces already
matched (a parity test now).
Sixth round (#332): attr()'s identifier pattern read a hex escape's
digits several ways, so a name of many \aaaaaa escapes that fails to
match took exponential time (5x per escape); an escape is now six
digits, or fewer with no digit after them (as in conditions31.js), and
200 escapes take 0.2 ms. Found, not changed (also on main, value
validation): jsdom 31 rejects a ! inside attr() when the value is set
(content: attr(a!) keeps the previous value); warpdom accepts it.
Seventh round (#332, Copilot's closer-look areas): an escape of zero, a
surrogate or a code point past U+10FFFF is U+FFFD (conditions31.js
decodeEscapes, shared with media queries and layer names; it capped at
U+10FFFF and kept surrogates); ::file-selector-button's user agent rule
holds for an HTML input only. Found, not changed (also on main, set-time
serialization): jsdom 31 keeps attr(\110000) as written, warpdom writes
attr(�).
Eighth round (#332, Copilot's closer look: quadratic parsing): attr()'s
fallback was matched by a lazy group before trailing whitespace, so a
long string fallback took quadratic time (13, 52, 190 ms for 5, 10, 20
thousand spaces); the regex now reads the name only and the fallback is
found and trimmed by hand (0.2 ms for 100 thousand).
Ninth round (#332): a CR LF after a hex escape is one newline (both end
the escape; #\78 CR LF ::before is #x::before, not a descendant's).
Found, not changed (CSSOM, part F): jsdom 31 writes that rule's
selectorText as #x::before; warpdom keeps it as written.
Tenth round (#332, Copilot's closer-look areas, 51 cases probed): a
functional pseudo-element's argument is one CSS identifier, escapes
decoded, its case kept (::highlight(X) is not ::highlight(x)); anything
else (empty, two words, a number, a string, *) is none.
::before::marker and ::after::marker are the marker of that
pseudo-element (a node whose parent is the ::before or ::after node, so
it inherits from it, with the element as its origin for selectors,
attr() and the user agent rules); a rule with any other pseudo-element
right after another (::marker::before) is dropped whole. Not modeled:
jsdom 31's ::view-transition-group(*) rules apply to every name
(warpdom's pseudo-element indexes are per name; merging wildcard rules
would need their in-order records merged too, and tests rarely style
view transitions). Found, not changed (CSSOM, part F): jsdom 31 drops
those rules from cssRules when parsing; warpdom keeps them (its cascade
ignores them).
Eleventh round (#332): a rule's validity is checked with a placeholder
for a pseudo-element's decoded argument (::highlight(\28) decodes to a
parenthesis, which dropped the rule, its other selectors too); the
decoded argument stays the index key.
Twelfth round (#332): only before::marker and after::marker are chains
(a set, CHAINS); a functional pseudo-element whose decoded argument
holds :: (::highlight(a\:\:b)) inherits from its element, not from a
made-up parent pseudo-element.
Thirteenth round (#332, Copilot's closer-look areas): :before::marker
and :after::marker (a legacy first part) are chains too; a CR LF after
a hex escape is one whitespace in decodeEscapes (conditions31.js, shared
with media queries and layer names) and in the identifier pattern for
attr() names and pseudo-element arguments.
Fourteenth round (#332, Copilot's closer look: escaped punctuation): a
pseudo-element's name is read as identifiers first and their escapes
decoded after (it decoded first, then parsed), so an escaped colon or
parenthesis is part of the name (::before\::marker, ::highlight\28 x\29,
::bef\:ore, ::\3a before are none, as in jsdom 31); a function left
open at the end of getComputedStyle()'s argument is closed there
(::highlight(x\29 is ::highlight(x\29), whose argument is x)). Found,
not changed (also on main, jsdom 30 too: selector validation, 1.0
range): warpdom accepts unknown pseudo-elements in selectors, so
.a, #x::foo { } keeps .a and querySelectorAll('.a, #x::foo') matches;
jsdom drops the rule and throws a SyntaxError.
Fifteenth round (#332, Copilot's closer look: attr() fallbacks and
adjacent strings): a missing attribute's fallback is content tokens in
its place (several strings, adjacent ones too, a slash, counter() and
other functions, nested attr(), quote keywords; an identifier or a
length makes the value normal; an empty fallback after the comma is
normal too). The content tokenizer is one pass over the value with an
index (contentAt31, attrAt31): nested fallbacks are not sliced and
read again (that was quadratic: 85 ms for 3000 deep), and a present
attribute's fallback is skipped in one scan. Past 256 nested fallbacks
the value is normal (not modeled: jsdom 31 overflows its stack from
about a thousand). Found, not changed (also on main, set-time strings):
jsdom 31 accepts a CR LF ending an escape inside a string
("\61 CR LF b" is "ab"); warpdom rejects the declaration.
Merged as #332 (2026-11-19). Found there, filed as #333 (2026-11-19):
unknown pseudo-elements in selectors are accepted where jsdom throws a
SyntaxError (querySelectorAll, matches; all versions) and drops the
rule (jsdom 27 and later): selector validation for 1.0.

## 2026-11-19: jsdom 31, CSS part D3b: colors inside values (branch feat/269-jsdom31-colors, #269)

jsdom 31's computed colors in values of more components, and
light-dark(), black box on 31.0.1 (cascade.js, colorValue31,
componentsValue31, textShadow31, gradientColors31; light and dark
color-schemes):
- light-dark(a, b) in any color property: a, or b where the element's
  color-scheme is dark, computed as that color (a system color by the
  scheme, a mix computed, currentcolor the color); where it picks
  currentcolor in a property that keeps it (accent-color, fill, stroke,
  and a color among other components) the function stays as declared.
- A color among other components: currentcolor kept, a color-mix() of it
  or a light-dark() that picks it kept as declared, others computed.
- text-shadow: each shadow its color first (none for currentcolor), then
  its lengths in px (em, rem, calc()), a 0px blur left out.
- scrollbar-color: both colors; fill and stroke with url(): the url()
  and its fallback's color (none and other keywords kept).
- Gradients in any property (background-image, mask-image,
  border-image-source, list-style-image): each color stop's color as
  above (transparent rgba(0, 0, 0, 0)); strings and url()s skipped.
Results: of 51 detailed and 55 broad cases, all match but box-shadow,
the text-decoration shorthand's color and image-set(). Against jsdom
31.0.1, 61 default parity tests differ (66 on main).
Speed (node 22.17.1, scratchpad e-bcas, 7 interleaved runs, medians):
computed reads 375.4 ms on main, 373.7 ms on the branch in the jsdom 31
profile; the gradient check runs only for values with a function.
Not here, for D4/D5: box-shadow is a shorthand in jsdom 31 (box-shadow-
color, -offset, -blur, -spread, -position, lists), its computed value
from them (rgb(255, 0, 0) 1px 2px 3px 4px inset); warpdom declares it
whole and computes none. Found, for later parts: image-set() computes as
image-set(url("a.png") 1dppx); a relative url() in a computed value is
resolved against the document's URL (url("a.png") in a document at
http://localhost:3000/ computes as url("http://localhost:3000/a.png")).
Review round (#334): light-dark() picking a color colorValue31 does not
compute (color(), lab(), oklch()) gives that color as declared, not the
function; in a property that keeps currentcolor, a picked mix of
currentcolor keeps the function too (fill, accent-color, and a color
among other components).
Second round (#334, Copilot's previously missed item): a color function
colorValue31 does not compute (lab(), color(), oklch()) is a color among
a value's components, kept as declared (it was counted as a length, so
text-shadow kept a blur computing to 0px).
Third round (#334, Copilot's previously missed item: contrast-color() in
text-shadow): jsdom 31 computes contrast-color() (black box, 31.0.1):
black or white, whichever has the greater WCAG 2 contrast with the color
(black at #767676, white at #757575), alpha left out, the color computed
first (currentcolor, light-dark(), system colors, mixes); a property
that keeps currentcolor keeps contrast-color(currentcolor) as declared.
Luminance (cascade.js luminance31): sRGB colors from their channels,
lab() and lch() from L, oklab() and oklch() through linear sRGB, color()
spaces through their transfer function and the Y row of their matrix
(srgb, srgb-linear, display-p3, a98-rgb, prophoto-rgb, rec2020, xyz);
54 cases match, near the threshold in every space too. It also counts
as a color among other components (text-shadow drops a 0px blur after
it).
Fourth round (#334): contrast-color() reads exact channels
(colorValue31 rounds rgb(), hsl() and hwb(): only currentcolor, mixes,
system and named colors go through it, light-dark() picked first), so
rgb(46.05% 46.05% 46.05%) is black as in jsdom 31; channels may be math
functions (lengths.js absoluteNumber; of percentages only as a
percentage), and arguments are split at the top level (calc() in an
oklab() channel threw); lab(), lch(), xyz-d50 and prophoto-rgb (D50)
go through XYZ adapted to D65 (Bradford) before their Y is read, as
jsdom 31 does (CodeRabbit). 31 more cases match.
Fifth round (#334): contrast-color() reads hues as angles (deg, turn,
rad, grad, a number, none, or math of them: calc(1turn / 3)) in hsl(),
hwb(), lch() and oklch(), and rgb(), hsl() and hwb() from their exact
arguments with math in them (they went through the color parsers, which
do not evaluate math), the legacy comma syntax too (commas outside
parentheses only: min(0.6, 0.7) is one channel). 26 more cases match.
Sixth round (#334): Copilot suggested clamping hwb() whiteness and
blackness before contrast-color() reads them; jsdom 31.0.1 does not
(contrast-color(hwb(200 -100% 0%)) is white there, the clamped
hwb(200 0% 0%) black), so they stay as declared, now a parity test
with out-of-range hsl() and rgb() channels too.
Seventh round (#334, Copilot's closer-look areas): light-dark() and
contrast-color() inside color-mix() are resolved before mixing
(resolveNested31: a light-dark() by its pick, so that currentcolor stays
for the mix; a property that keeps currentcolor keeps the mix as
declared when one is left); percentage math in channels already matched
(now in the parity test). Not modeled, as before: a mix in another
interpolation space (in oklab) stays as declared.
Merged as #334 (2026-11-23). Not modeled there (math functions
warpdom's evaluator, lengths.js, does not have yet): round(), atan2()
and trigonometry in a contrast-color() channel leave the value as
declared (jsdom 31 computes them). Still open from D3b: image-set()
computes as image-set(url("a.png") 1dppx), and a relative url() in a
computed value resolves against the document's URL. Filed from part E6
(2026-11-19): #333, unknown pseudo-elements in selectors (all versions).

## 2026-11-23: jsdom 31, CSS part D4a: shorthands jsdom 30's expansion does not know (branch feat/269-jsdom31-expansion, #269)

warpdom's jsdom 31 blocks set every longhand of these shorthands to its
initial value (jsdom 30's expansion, shorthands.js, does not know them:
text-decoration: underline read text-decoration-line none). New
shorthands31.js: an expander per shorthand (a declared value to its
longhands, in css31-data.js order) and a composer (the longhands written
back as the shorthand, jsdom 31's canonical form), black box on 31.0.1:
- text-decoration (line, thickness, style, color), text-align (all,
  last; justify-all, match-parent), white-space (collapse, wrap mode,
  trim; pre, pre-wrap, ... as keywords), text-wrap, caret,
  text-emphasis, list-style (none fills the type, then the image;
  written position, image, type without initials), overflow-clip-margin
  and its axes (the box first), the logical borders (border-block,
  border-inline-start, border-block-color, ...), box-shadow (its five
  list longhands; none is transparent, none, 0px, 0px, outset), columns,
  grid-area, grid-row and grid-column (a line left out repeats a custom
  ident before it, else auto);
- transition and animation, read token by token: each token fills the
  first empty slot that takes it (two times: duration then delay; auto
  is animation's duration, then its name, then its timeline; calc(2) an
  iteration count), a keyword whose slot is taken is the name or
  property (1s ease ease); written in jsdom 31's order without defaults,
  but a name or property that is another slot's keyword keeps that slot
  written (1s 1 infinite) and goes last; steps(n, end) is steps(n);
- vertical-align: top, center, bottom, sub and super are baseline
  shifts (vertical-align: top reads baseline-shift top), middle,
  text-top and text-bottom alignments; first or last alone reads first.
- flex-flow written without its initial parts (row wrap is wrap).
Results: 132 reference values (longhands, shorthand and cssText), 58
broad cases and 51 transition/animation edge cases match, but one: not
modeled, animation: none none spin is invalid in jsdom 31 (warpdom
accepts it: validity is decided before expansion). Speed: style writes
(scratchpad e-bwrite, 5 interleaved runs, medians) 20.7 ms on main,
20.9 ms here in the jsdom 31 profile, jsdom 30 15.3 and 15.2.
The jsdom 31 parity measurement (scratchpad e-m31.sh, parity()'s default
version switched to 31) was rebuilt: its patch file was gone.
Review round (#335): spelling-error and grammar-error are
text-decoration lines; columns reads its height after a slash (100px 2
/ 300px) and a math function of numbers as the count (calc(2)), and
writes a height after the slash; grid lines take any custom ident
(--hero, non-ASCII) as a name that repeats; box-shadow's none is
written with a color set after it, other than transparent (box-shadow:
none then box-shadow-color: red is red none, as jsdom 31 writes it; the
review suggested writing the longhands instead).
Second round (#335, Copilot's previously missed items): the shorthands'
values are split into words, layers and grid lines outside strings,
parentheses and escapes (a\,b is one animation name, a\/b one grid
line, the whitespace ending \31 part of the name), and a custom ident
may start with an escape (\31 foo repeats into the omitted grid lines;
a transition property \31 x). Found on the way: animation-range set
both longhands to normal (another shorthand jsdom 30's expansion does
not know); now expanded (a range name and an offset each, the start's
0% and the end's 100% left out, an end left out the start's name) and
composed (the end left out when it is the start's range name, or
normal after an unnamed start).
Third round (#335): animation-range is expanded and composed layer by
layer; an offset attaches to a range name but never to normal (normal
80% is normal and 80%); 20% 20% keeps both offsets (the end is left out
only after a start with a range name); transition-property keeps the
case of every name as written (--Accent, OPACITY: jsdom 31 does, also
for property names). Not modeled: start and end lists of different
lengths are left as longhands, where jsdom 31 writes a combined value
(animation-range: normal normal, normal).
Fourth round (#335): a transition property that clashes with a keyword
does so in any case (NORMAL, ALLOW-DISCRETE: the behavior is written
before it); and a token that ends up as a transition property or an
animation name keeps its spelling as written (expand31 passes the value
as given to the expanders: canonical31 lowercases keywords, so 1s normal
NORMAL read the property normal; written tokens are matched to the
canonical ones by text, as canonical31 may reorder them).

## 2026-11-23: jsdom 31, CSS part D4b: computed shorthands (branch feat/269-jsdom31-computed-shorthands, #269)

jsdom 31 reads getComputedStyle(element).getPropertyValue(shorthand)
composed from the shorthand's computed longhands (margin: 1px 2px,
font: 700 12px / 18px serif, box-shadow: rgb(255, 0, 0) 1px 2px 3px,
background with its color last); warpdom's jsdom 31 profile used jsdom
30's rules (declared value, keyword values or ''). Decision: in the
jsdom 31 profile a shorthand is composed from its computed longhands
(css31-data.js order) by the declared side's composers (css31.js
composed31, the same COMPOSERS as the CSSOM serialization), as jsdom 31
does; a shorthand without a composer keeps the jsdom 30 rules, which
give jsdom 31's keyword values for grid, size and the others.
Composer inputs (cascade.js shorthandInput31, black box 31.0.1): font
weight 400 is normal and font-width a keyword (75% condensed);
text-decoration-color, when specified (or inherited as specified) as
currentcolor, initial or not at all, is currentcolor, which the
composer leaves out (underline currentcolor is underline, underline
rgb(1, 2, 3) keeps it).
Computed longhands fixed on the way (cascade.js computed31):
- outline, column-rule and row-rule widths: thin, medium, thick in px
  whatever the style (outline: none is 3px rgb(1, 2, 3));
- font-width: keywords as percentages; column-width: initial auto;
- outline-color: auto stays auto while outline-style is auto, else the
  current color; inherited as auto (then resolved the same way);
- box-shadow-color: per layer, currentcolor and transparent kept as
  keywords (box-shadow with nothing declared is currentcolor none);
- background-position-x/-y and offset-position: keywords as
  percentages, an edge offset from right or bottom as calc(100% - 10px)
  (90% for 10%, calc(100% + 0px) for 0), lengths in px, center left
  read as 0% 50%.
Declared side fixed on the way: box-shadow's none is the offset (CSS
Backgrounds 4), a layer keeps its color (none red is red none;
currentcolor none too), inset, and a blur and spread after it (none 1px
1px), per layer (none, 1px 1px); -webkit-text-stroke is expanded (it
set its initial longhands) and, with column-rule, composed without its
initial values (column-rule: currentcolor is medium).
Results: the broad probe (scratchpad d4b-all.mjs: every jsdom 31
shorthand undeclared, initial, inherit and 0 to 7 values) 127/649 on
main, 502/649 here, none worse; the full suite with parity against
jsdom 31 (e-m31.sh) 12 failures to 5, none new. Speed (scratchpad
bench-cs.mjs: 30000 rounds of a style change and five computed reads,
6 interleaved runs, medians, node 22.17.1): jsdom 30 profile 92.6 ms on
main, 94.4 ms here (+1.9%, within noise: one more branch per shorthand
read); jsdom 31 profile 199.7 and 199.8 ms.
Not modeled: -webkit-text-stroke rejects the width keywords in jsdom 31
(thin red is invalid; warpdom accepts it); font with a system font
(menu: jsdom 31 computes 16px monospace); box-shadow: none transparent
computes its color to rgba(0, 0, 0, 0) where none alone keeps
transparent (the declared values are the same); relative url() in
computed values (as before).
Review round (#336): text-decoration's color is checked as specified
after var() substitution (--td: underline; text-decoration: var(--td)
is underline; a var() giving currentcolor too, inherited as well);
background-repeat, a legacy longhand and a shorthand in jsdom 31, is
read as the shorthand (repeat-x, not repeat; text-box too, which D5
expands); the composer is looked up before any longhand is computed
(all reads none) and composers get the values only (no entries
objects). Not reproduced: an inherited outline-color with the parent's
style solid gives the child's color in jsdom 31 as here (a test pins
it); the parent's computed value is cached, not recomputed per child.
Second round (#336, Copilot's previously missed item): text-decoration:
inherit at the root (no parent) composes from the initial color, none.
Third round (#336, previously missed): a position calc() with a
percentage (calc(50% + 10px)) stays as declared, and the other layers
are still converted (center, calc(50% + 10px) is 50%, calc(50% +
10px)); from the right or bottom it is calc(100% - (10% + 5px)).
Fourth round (#336, Copilot's closer look): min(), max() and clamp()
too (calc(100% - min(10%, 5px)) from the right). Not modeled, found on
the way and not specific to positions: jsdom 31 resolves the lengths
inside a math function with a percentage (width: calc(10% + 1em) is
calc(10% + 20px), max(10%, 1em) is max(10%, 20px)); warpdom keeps them
as declared, for every property (a computed-values item for later).
Fifth round (#336, closer look): outline-color's initial value (not
declared, initial, unset) is auto with outline-style auto, as a
declared auto (outline-style: auto reads outline 3px auto); the
CSS-wide keywords (revert, revert-layer) checked, as jsdom 31.
Speed after the round (same benchmark): jsdom 30 profile 90.6 ms on
main, 90.9 ms here; jsdom 31 193.5 and 193.9 ms.
Next, D5: the shorthands warpdom's jsdom 31 profile neither expands
nor composes, whose longhands stay initial (container, grid and
grid-template, mask, offset, font-synthesis, line-clamp, the rule
families, the timelines, all; offset-position's declared canonical
form, center top for top), then shadow scoping, then F.

## 2026-11-23: jsdom 31, CSS part D5a: container, text-box, font-synthesis, line-clamp, offset (branch feat/269-jsdom31-more-shorthands, #269)

Shorthands warpdom's jsdom 31 profile neither expanded nor composed: a
declared value left their longhands at their initial values (container:
a / size read container-name none), and getComputedStyle read jsdom
30's keyword values. Expanders and composers in shorthands31.js, black
box on 31.0.1 (the composed computed value follows from D4b):
- container: names, then / and the type (normal left out; scroll-state
  after size: a / scroll-state size is a / size scroll-state);
- text-box: normal and none are none auto (written normal); an edge
  alone trims both sides (cap alphabetic), a trim alone has the auto
  edge;
- font-synthesis: the keywords given are auto, the others none (none
  when all are);
- line-clamp: none is auto, no-ellipsis, normal; a count clamps
  (collapse) with an ellipsis, or the string or no-ellipsis after it;
- offset: a position, a path (none, a shape or url()) with a distance
  and rotation after it, / and the anchor; written without the initial
  values, normal when nothing is left, none kept before a distance or
  rotation (none 10px); offset-rotate auto or reverse first.
Initial values in the jsdom 31 profile (cascade.js INITIALS31):
max-lines auto, continue normal (with column-width auto from D4b);
offset-anchor computes its keywords to percentages as offset-position.
Results: the broad probe (scratchpad d4b-all.mjs) 502/649 to 523/649,
none worse; the full suite with parity against jsdom 31 (e-m31.sh)
unchanged at 5 failures (none about these shorthands).
Not modeled: path() and ray() in their canonical form (path("M0,0
L10,10") is path("M 0 0 L 10 10"), ray(closest-side 45deg) is
ray(45deg); offset-path and clip-path too); a math function computed in
max-lines (calc(2) is 2); a basic shape's position in its canonical
form (circle(10px at left top) is circle(10px at 0% 0%)).
Review round (#337): line-clamp takes the count and the ellipsis in
either order ("more" 3 is 3 "more"); offset takes a shape or url() and
a coordinate box in either order, the box written after the shape and
border-box left out with one (border-box circle(50%) 10px is
circle(50%) 10px); the font-synthesis and offset composers build their
string without temporary arrays. Found on the way, two places where
@webref/css's grammar is narrower than what jsdom 31 follows, now
overridden in css-values.js (TYPE_FIXES, PROPERTY_FIXES; the generated
css-grammar.js stays as generated): circle() takes one length or
percentage as its radius (CSS Shapes 1 <shape-radius>: clip-path,
shape-outside and offset-path rejected circle(50%)), and block-ellipsis
is no-ellipsis | ellipsis | <string> (the Overflow 4 draft jsdom 31
follows: line-clamp: 2 ellipsis is valid, auto and auto 2 are not).
Second round (#337): those overrides are the jsdom 31 profile's only.
css-values.js keeps two compiled grammars with their caches (useGrammar31
switches them; css.js's declaredValue reads a jsdom 31 value under jsdom
31's and restores the previous one): jsdom 30 keeps webref's
(block-ellipsis: auto valid, ellipsis not, shape-outside: circle(50%)
invalid, as jsdom 30.1.3). Not modeled, as on main: jsdom 30 accepts
circle(50%) in clip-path and offset-path (warpdom's jsdom 30 profile
rejects it).
Third round (#337, previously missed): text-box: none keeps an edge
given with it (none cap alphabetic, written so; normal only for none
auto).
Next: grid and grid-template, mask (D5b), then the rule and timeline
families and all (D5c), shadow scoping, F.

## 2026-11-24: jsdom 31, CSS part D5b: grid, grid-template and mask (branch feat/269-jsdom31-grid-mask, #269)

Shorthands the jsdom 31 profile neither expanded nor composed (their
longhands stayed initial); expanders and composers in shorthands31.js
(CSS Grid 2, Masking 1), black box on 31.0.1:
- grid-template: none; rows / columns; or rows of an area string each,
  with a size (auto left out) and line names around it, then / and the
  columns (areas: the strings; rows: the sizes with their names, names
  next to each other one set: [b] [c] is [b c]). Composed back the same
  way; '' when the rows are not one size per string (repeat()).
- grid: a template (auto flow row, auto, auto) or auto-flow on one side:
  auto-flow [dense] [rows] / columns (grid-auto-flow row, dense for row
  dense), rows / auto-flow [dense] [columns] (column, column dense);
  composed as a template when the auto flow is initial (auto-flow / 1fr
  is none / 1fr).
- mask: layers of image, position / size (one keyword or length paired
  with center; one length a width and an auto height), repeat, origin,
  clip (one box both; no-clip a clip only), composite and mode, written
  without their initial values; mask-border reset to its initial values
  (the shorthand is written only while they are).
Found on the way: the grammar matcher never matched line names, '['
<custom-ident>* ']' (the value's tokens hold [x] as one block): parsed
now as a [] block (css-values.js), for every profile (jsdom 30.1.3 and
26 accept grid-template-rows: [x] 10px [y]; warpdom rejected it).
mask-position computes keywords to percentages per layer.
Results: the broad probe 523/649 to 536/649, none worse; the full suite
with parity against jsdom 31 unchanged at 5 failures.
Review round (#338): no-clip before an origin box (no-clip padding-box
is padding-box no-clip); areas over rows none are not written
(grid-template: none then grid-template-areas: "a" leaves '', as in
jsdom 31, not "a" none), nor over columns with repeat() or subgrid
(the area form takes an explicit track list only). Positions are
written horizontal side first in mask, mask-position, offset-position
and offset-anchor (top left is left top, top 5px left 10px is left 10px
top 5px, top is center top), as warpdom's object-position already was.
Not modeled: an empty line-name set ([] 10px is 10px in jsdom 31) and
span as a line name (invalid in jsdom 31).
Next: the rule and timeline families and all (D5c), shadow scoping, F.

## 2026-11-24: jsdom 31, CSS part D5c: the gap rules, timelines and the other remaining shorthands (branch feat/269-jsdom31-rules-timelines, #269)

The last shorthands the jsdom 31 profile neither expanded nor composed
(their longhands stayed initial; the computed shorthand read ''), black
box on 31.0.1, in shorthands31.js:
- the gap rules (CSS Gaps 1): rule (row and column alike, as
  border-block's start and end), row-rule (as column-rule), rule-width,
  -style, -color, -break and -visibility-items (one value for both,
  written while equal), the insets: -cap and -junction (a start and an
  end, the end the start), *-rule-inset (caps / junctions, the
  junctions the caps; one value when all four are equal, else in full:
  5px / 10px is 5px 5px / 10px 10px), rule-inset (rows and columns
  alike), *-inset-start and -end (one value for cap and junction);
- contain-intrinsic-size (a width and a height, auto with one, the
  height the width), interest-delay (start and end), animation-delay
  (per layer a start and an end, 0s left out), marker (start, mid and
  end alike), border-block-clip and border-inline-clip;
- scroll-timeline and view-timeline (per layer a name, an axis, block
  left out, view-timeline's inset, auto left out), position-try (an
  order, normal left out, then the fallbacks);
- mask-border (as border-image with a mode: slice 0, width auto and
  outset 0 when left out; 30 / / 5px for an outset alone);
- text-spacing (normal, none as space-all no-autospace, auto; else the
  trim and autospace keywords), text-decoration-skip (none and auto);
- timeline-trigger-activation-range and -active-range (a start and an
  end range, the end the start).
Results: the broad probe 536/649 to 641/649, none worse; the full suite
with parity against jsdom 31 unchanged at 5 failures.
Review round (#339): view-timeline's axis before or after the inset
(--a 10px x is --a x 10px); the trigger ranges are animation-range's
expander and composer (layer by layer; the end left out the start's
name: entry, exit 10% ends entry, exit), with normal and auto whole
ranges no offset attaches to (normal 10% is normal then 10%) and the
end auto left out after an unnamed start in the active range (20%
auto is 20%). Second round: text-spacing is written with auto only as
both longhands (normal / auto, trim-start / auto: '', as jsdom 31).
Third round: the active range's end after an offset alone is auto
(20% is 20% auto there; normal in animation-range and the activation
range), in the expander as in the composer.
Not modeled: timeline-trigger and all (their computed values), with
path() normalization (offset) and system fonts (font) the probe's 8
remaining cases.
Next: shadow scoping, then F.

## 2026-11-24: jsdom 31, shadow scoping S1: each tree's sheets, inheritance through the flat tree (branch feat/269-jsdom31-shadow, #269)

jsdom 31 scopes style sheets by tree and inherits through the flat tree
(black box, 31.0.1); jsdom 20 to 30 apply every sheet to every element
and inherit through the DOM tree (a shadow root's children inherit
nothing). Shadow scoping is split in three PRs: S1 (this one), S2
:host, :host() and ::slotted() (the selector engine has none of them),
S3 adoptedStyleSheets (Document and ShadowRoot, constructed sheets in
the cascade).
S1, in the jsdom 31 profile (compat.treeScopedSheets):
- document.styleSheets lists the document tree's <style> sheets only, in
  tree order; ShadowRoot.styleSheets (new, jsdom 31 only) its own tree's
  (cssom.js shadowStyleSheets), cached as the document's list;
- each element's rules are its tree's: the document's index, or its
  shadow root's (cascade.js ruleIndex, treeIndex; the index cached on
  the root as the document's is, rebuilt on the same revisions; a
  pseudo-element's from its element's tree). A document without shadow
  roots (shadowHosts, set by attachShadow) skips the root lookup;
- inheritance through the flat tree (inheritParent): a shadow root's
  children from the host, a host's child from the slot it is assigned to,
  none when it is not (it is not rendered: its computed style is empty).
Results: tests/shadow31.test.js (sheets by tree, after sheet, text, rule
and slot changes, nested trees; on jsdom 30 and 31); the full suite with
parity against jsdom 31 from 5 failures to 4 (the shadow sheets after
removals one fixed). Speed (bench-cs.mjs, 6 interleaved runs, medians):
jsdom 30 profile 94.0 ms on main, 93.4 here; jsdom 31 205.7 and 207.1
(a first version, the document's index reached through the per-tree
lookup, was 4% slower in the jsdom 31 profile; the document's fast path
is kept as it was).
Review round (#340): a host's pseudo-elements inherit from the host,
not a slot; a host moved into another document (an iframe's) marks that
document as having shadow roots (internal.js adoptTree), and a shadow
root's sheet list and rule index are kept per document (the one it is in
when read).
Second review round: in a document with shadow trees (jsdom 31
profile), cascade caches also drop on any style text, CSSOM or text
change in the document: values inherit across trees (a shadow tree's top
from its host, a slotted element from its slot), and an element's own
index says nothing about the rules that style the other trees; documents
without shadow roots are checked as before (a third round extended it
from shadow-tree elements to slotted ones: 6 interleaved runs, medians,
jsdom 30 profile 96.9 ms before and 97.6 after, jsdom 31 215.5 and
213.9) (one summed
revision field; bench-cs.mjs, 7 interleaved runs, medians: jsdom 30
profile 99.4 ms before, 97.1 after; jsdom 31 218.7 and 217.5; a first
version with three fields was 2-3% slower); @scope roots and limits walk DOM
ancestors (scopeParent), not the flat tree, as in jsdom 31 (a slot is
not a slotted element's limit).
An element's connected cascade cache also compares its document (as
the detached one did): a host moved into a document whose counters
match keeps no values from the old one.
Next: S2 (:host, ::slotted()), S3 (adoptedStyleSheets), then F.

2026-11-24, jsdom 31 shadow scoping S2: :host, :host(), :host-context()
and ::slotted() (#269). Black box, 31.0.1 (scratchpad probes, now
test/host-slotted31.test.js):
- A shadow tree's rules whose subject is outside it apply there: a
  compound of :host, :host() and :host-context() alone to the host (any
  other selector in it, b:host, :host.a, :host:not(.z), :host:first-child,
  matches nothing: the host is featureless), ...::slotted(<compound>) to
  an element assigned to one of its slots, directly or through slots of
  other shadow trees (the selector before it, with its combinators, for
  the slot: :host ::slotted(i), div ::slotted(i)). :host() and
  ::slotted() take one compound (:host(.a, .b), ::slotted(i, b),
  ::slotted(.a .x) match nothing); :host-context() matches the host or a
  shadow-including ancestor. :host::before and ::slotted(x)::before style
  those pseudo-elements. Specificity: the argument's too.
- Cascade by context (CSS Cascade 5), before the style attribute and
  layers: the outer tree's normal declarations win over the inner tree's
  (the document's div { margin-top } over :host, even layered over
  unlayered), the inner tree's !important ones over the outer tree's, the
  style attribute's !important ones too. Nested slots: the outer tree
  first for normal ones.
- jsdom 31's cascade only (compat.treeScopedSheets): selectors.js
  compileRuleSelector(text, scoping) turns these on (hostScoping:
  :host-context(), featureless host compounds, the argument's
  specificity); the DOM API and the cascade of jsdom 30 and before are as
  they were (the jsdom 30 profile gives the same values as main on every
  case; jsdom 30 matches some compounds of :host and other selectors, as
  it applies the shadow tree's sheet to the document, which warpdom does
  not model, before or now; element.matches('div:host') is true in
  warpdom and false in jsdom 30 and 31, as before).
- Design: a shadow root's index keeps these rules apart (hostRules,
  slottedRules, a pseudo-element's index too; selectors.js shadowRule
  classifies them); an element outside reads its contexts' (its slots'
  trees, then its own shadow tree's: innerIndexes31, kept with its
  cascaded values) in winner31 at levels 5.5 (!important, above the style
  attribute's) and 1.5 (normal, below the page's rules). revert and
  revert-layer there roll back to the user agent sheet.
- Speed (6 interleaved runs, medians): bench-cs.mjs, no shadow trees:
  jsdom 30 profile 103.1 ms on main, 104.1 here; jsdom 31 229.0 and
  231.9. bench-sh.mjs (a host, a slotted element and a shadow child read
  after a style write each round, jsdom 31 profile): 178.0 and 192.6, 8%
  slower: the rules that now apply are matched and their values computed
  (main gives none of them); the slot index is rebuilt as often as on
  main (101 times in 100 rounds, both), two more lookups per round.
Review round (#342): the code that reads an element's index for one
property besides winner31 reads these rules too: color-scheme's fast
path (darkScheme: a :host { color-scheme: dark } host's light-dark()),
the custom property names a computed style lists (namesNow31), whether
the element has a flow of its own (ownFlow: :host { direction: rtl }
maps margin-inline-start to the right); each context has a level of its
own (1.5 - i/1000, 5.5 + i/1000), so that a logical property and its
physical one meet by context first (pair31).
Second round (2026-11-24, jsdom 31.0.1 black box): ::slotted(:host),
::slotted(:host-context(body)) and ::slotted(:host(i)) style nothing
(none of the slotted elements is featureless); ::slotted() in :is() is a
pseudo-element like ::before there, dropped from the forgiving list with
no specificity. The parser reads ::slotted() as its own kind only in
jsdom 31's cascade and at a list's top level, so jsdom 30 and the DOM API
read selectors as on main. (jsdom 30 counts ::slotted(#x) in :is() in
specificity; not modeled, as before.) Not changed: @scope (#w) {
::slotted(i) { ... } } styles nothing in jsdom 31, which warpdom gives
already (the rule goes to the ordinary index, where ::slotted() matches
no element).
Third round (2026-11-24): a computed style's custom property names read
each ancestor's shadow-tree rules through its values as they now are
(cascadeCache first): a shadow child listed a host's old :host names
after its sheet changed, until the host was read again. Found, not
changed (also on main): jsdom 30.1.3 resolves light-dark() in a computed
color to its first color; warpdom's jsdom 30 profile leaves it as
written.
Fourth round (2026-11-24): in jsdom 31, @supports selector() and
CSS.supports() read a selector as its cascade does (compileRuleSelector
with host scoping), so selector(:host-context(.a)) holds and a shadow
tree's guarded rules apply. Found, not changed (also on main):
selector(:is(::slotted(i))) is true in warpdom, false in jsdom 31; jsdom
30's CSS.supports() rejects :host, :host() and ::slotted(), warpdom's
jsdom 30 profile takes them.
Next: S3 (adoptedStyleSheets), then F.

## 2026-11-24: jsdom 31, shadow scoping S3: adoptedStyleSheets (branch feat/269-jsdom31-adopted, #269)

jsdom 31 (black box, 31.0.1) has Document and ShadowRoot
adoptedStyleSheets (accessors on each prototype, after styleSheets);
jsdom 30 has neither. In the jsdom 31 profile (compat.adoptedSheets):
- The list is a WebIDL observable array: an Array behind a proxy, the
  same object for the node's life (assigning copies into it). An index
  up to the length takes a constructed sheet made by the node's
  document's window (TypeError for a value that is no sheet,
  NotAllowedError "Only constructed stylesheets from the same document
  can be adopted." for a <style> sheet, another window's, or any sheet
  in a document without a window, a template's or createHTMLDocument's);
  past the length, a longer length or deleting an index but the last
  is refused (TypeError in strict code). The setter takes an iterable
  ("tmp is not iterable" for an object without one, jsdom's message):
  every value is checked for its type first, then each is set in turn,
  so a sheet that cannot be adopted leaves the ones before it.
  Duplicates are kept. (cssom.js adoptedStyleSheets,
  setAdoptedStyleSheets; a constructed sheet keeps its constructorDoc.)
- The cascade reads a tree's adopted sheets after its <style> sheets
  (cascade.js sheetIndex): later in order, their layers after the
  document's (the layer order runs on across the sheets), their media
  and disabled flag as any sheet's; a shadow root's in its tree, its
  :host and ::slotted() rules too (S2); the document's not in shadow
  trees. Each change to a list bumps cssomChanges.rev, which every
  index compares; changes to the sheets themselves already did.
- @scope with no prelude in a constructed sheet: the document element
  when the document adopts it, nothing in a shadow tree (an owner of
  its own, DOCUMENT_ELEMENT, matched against whichever element is the
  document element when the index is read).
- A host moved to another document (adoptNode, or append into it):
  its shadow root's list empties, the same array (internal.js
  adoptTree); moved in and out of its own document, it stays.
- Not modeled (warpdom has the one realm, the test's, as for its other
  arrays): jsdom's array is its window realm's, so in a script-running
  jsdom the test's `instanceof Array` is false; warpdom's is true.
  Cloning a host does not clone its shadow root in either.
Speed (node 22.17.1, 5 or 6 interleaved runs, medians): bench-cs.mjs,
jsdom 30 profile 94.5 ms on main and 94.5 here, jsdom 31 213.0 and
212.5; bench-sh.mjs (shadow trees) 192.0 and 184.1; bench/load.js from
the same location (copies of both src trees with one node_modules): cold
load 30.9 ms and 31.0, a new window 0.213 and 0.211 ms. (Run from the
checkout and the scratchpad worktree, the cold load differed by 1 ms,
main faster, for the location alone.)
Review round 1 (2026-11-24, Copilot and CodeRabbit on c1cfc7b; each
reproduced, then matched to jsdom 31.0.1): a host moved to another
document and back with no style read between kept its old index (the
emptied list now bumps cssomChanges.rev); Symbol.isConcatSpreadable on
the array broke the cascade (sheetIndex copies the adopted sheets by
index); the setter looked up the iterator twice (for...of alone does
it now, through a local named tmp for jsdom's message);
Reflect.preventExtensions, freeze and seal made the list
non-extensible (the proxy refuses, as jsdom's: freeze and seal throw);
a length descriptor with configurable, enumerable or writable: false
removed sheets before it was refused (refused first now). Test: the
edge-case parity scenario in test/adopted31.test.js. Round 2 (c499b68):
an accessor defined on the array ran with the raw array as this, so
its push skipped the checks (the set trap forwards the receiver; test:
the accessor scenario); the cache keeps the merged list itself, not a
second copy, when there are adopted sheets (buildIndex never changes it).
Round 3 (792cbd2, Copilot, previously missed): a setter for an index on
Array.prototype took setAdopted's write (setAdopted now defines its own
data property). Not matched on purpose: jsdom 31.0.1 stores a hole
there and its getComputedStyle then throws; warpdom keeps the sheet
(a warpdom-only test).
Round 4 (e6ee496, Copilot's "closer look" on length handling): probed
31 length cases (conversions, descriptors, array methods) against
31.0.1; the one difference was length = 1n, which jsdom refuses
("Value is a BigInt which cannot be converted to a number.") and an
object wrapping one it converts; matched, with a parity test.
Next: F (CSSOM leftovers), then NEWEST_MODELED_JSDOM to 31. Found for
F: replace() and replaceSync() messages on a sheet that is not
constructed (jsdom 30: "Cannot call replaceSync on non-constructed
CSSStyleSheet.", jsdom 31: "Cannot replace rules in a stylesheet that
was not constructed."; warpdom's "Can't call replaceSync on
non-constructed CSSStyleSheets."), insertRule('@import ...') on a
constructed sheet (SyntaxError in both), and replace()'s pending state
(replaceSync and insertRule throw NotAllowedError until it settles).

## 2026-11-25: jsdom 31, CSS part F1: the newer CSSOM rules (branch feat/269-jsdom31-cssom, #269)

Measured first (the default parity tests run against jsdom 31.0.1): three
still differ, (1) a computed url() is absolute in jsdom 31
(url("http://localhost:3000/a.png")), (2) selectorText = ':is(a' is taken
and written ':is(a)', (3) @property, @starting-style and
@font-feature-values are rules of their own. jsdom 31 also has
@font-palette-values, @position-try and @view-transition rules, and
@property registers the property for the cascade (its initial value,
inherits, typed computed values such as 1em as 10px, the name in the
computed style's list; CSS.registerProperty too), which warpdom has
none of.
Decision (2026-11-25): part F in three PRs. F1 (this one): the five
rules that need no registered properties. F2: @property and
CSS.registerProperty, the rule and the cascade (the syntax descriptor
and the initial value's check against it are the same work). F3: the
smaller sheet and rule details (below).
Behavior (jsdom 31 profile only; black box, 31.0.1; rules31.js):
- @starting-style: a grouping rule (no prelude, else dropped; type 0),
  its rules a list as @media's (@import and @namespace dropped); the
  cascade does not apply them (it applies the rule kinds it knows).
- @font-feature-values (type 14): a font family list (strings, or runs
  of identifiers: a generic family's name first, or a CSS-wide keyword
  or default alone, is none; a comment separates two names), written as
  identifiers where each word is one and the name is no such keyword
  (A, B C), as a string otherwise ("1a", "a  b", "serif"). Its block:
  font-display (auto, block, swap, fallback, optional), then the feature
  blocks in alphabetical order, names to non-negative integers:
  @styleset one or more up to 20, @character-variant two (the first up
  to 99), the others one. A block given twice adds to the first, a name
  given again moves to the end; empty blocks are not written.
  fontFamily's setter takes a valid list only.
- @font-palette-values: a dashed name; font-family required (no generic
  family), base-palette (light, dark, or an integer clamped to
  2147483647), override-colors (integer and color pairs, colors as a
  jsdom 31 declaration writes them; currentcolor, a system color or
  light-dark() makes the list invalid); written in alphabetical order.
- @position-try: a dashed name; its style a CSSPositionTryDescriptors
  (css-anchor-position.idl's names, and -webkit-align-self as jsdom 31
  has it), which drops other properties and !important ones, parsed or
  set (the profile's style surface with those names dropped:
  css.js setPositionTryMode).
- @view-transition: no prelude; navigation (auto, none), types (none,
  or identifiers other than the CSS-wide keywords, default and none);
  types a frozen array, the same one each time.
- A descriptor that is !important or invalid is dropped; the last valid
  one wins. The new interfaces are globals from jsdom 31
  (window-features.js LATER_GLOBALS).
Not modeled: the order of the interfaces' members (jsdom's are
alphabetical; warpdom's follow their definitions, as for the other
rules); a math function as a feature value (jsdom writes
"[object Object]"). Nesting: these rules inside a style rule are part of
CSS nesting, which warpdom's sheets do not parse yet.
Found for F3 (also on main): insertRule's messages in jsdom 31 ("Cannot
parse invalid rule", "Cannot parse more than a single rule", "Cannot
insert this rule inside the parent grouping rule.", "Cannot insert this
rule at index 0 because it would violate the stylesheet's rule
order.", "Invalid @font-palette-values"); CSSPageDescriptors in jsdom 31
has the CSS 2 properties (background, border, font, ...) as accessors.
Speed (node 22.17.1, 6 interleaved runs, medians; copies of both src
trees in one location with one node_modules): bench/load.js cold load
31.1 ms on main and 31.3 here, a new window 0.212 and 0.209 ms;
style sheet parsing in the jsdom 31 profile (60 rule groups, 400
parses) 182.7 and 184.4 ms (within noise: an at-rule record keeps the
prelude slice it already made); bench-cs.mjs jsdom 30 profile 92.6 and
90.5, jsdom 31 204.9 and 200.5.
Review (2026-11-25, CodeRabbit and Copilot on 68e0fc1, all six
reproduced on jsdom 31.0.1 and fixed): the @font-feature-values block
is read with parse31's tokenizer (parseDeclarationList31 with an
atRules list), as a list of rules and declarations: comments and
strings hold no blocks, a feature block counts only with no prelude
(comments are none), and anything with a {} block before its ; is a
rule and dropped (foo: 1 { a: 1 } @swash {...} keeps @swash; style
attributes still run to the ;, as jsdom's). In one block the last value
of a name wins in its place, a later block sets a name already there
where it is. Feature names and view-transition types are written with
their escapes (\31 a), and an escaped feature name is kept; dashed
names (@position-try, @font-palette-values) are one identifier with
escapes read (--\70 is --p), written back with escapes; override-colors
refuses the CSS-wide keywords; only CSS whitespace separates words
(U+00A0 is a name character). Sheet parsing 180.4 ms before and 181.3
after (6 interleaved runs, medians; noise). Copilot's second pass
(c7703af, a "previously missed" item, reproduced): in the jsdom 31
profile the newer rules take their name and prelude from the text as
written (the record's raw), read as tokens, not from parseRules'
comment-stripped and String#trim'd prelude (shared by every profile, so
left as it was): @font-feature-values/**/A is the family A,
--a/**/b is two tokens (dropped), --a followed by U+00A0 or an escaped
space keeps it, and a U+00A0 prelude is not empty for @view-transition
and @starting-style. The at-keyword is read whole (a name character or
escape after it makes an unknown rule: @font-feature-valuesé,
@font-feature-values\41). Found there and left for F3 (every profile,
not the newer rules alone): an escaped ; or { in a selector or an
at-rule prelude ends it in warpdom (.a\;b {} becomes b {}), while
jsdom 20 to 31 keep \; in it; jsdom 20 to 26 end at \{ (.a\ {b...)
and 27 on keep it, and @media then writes the escape back (@media
a\;b), so the fix is the prelude scan per version plus media query
serialization. Probing Copilot's "closer look" note on 76581a8:
override-colors refuses var() and attr() anywhere in a color (jsdom 31
drops the descriptor; env() is kept), escapes read (v\61 r(--x)). The values' tokenizer (rules31.js
tokens(), fontFamily's setter included) preprocesses its text (CR, CR
LF, FF are LF; NUL is U+FFFD) and closes what the end leaves open: an
open string is a string, a \ at the end is nothing in a string and
U+FFFD in a name. (jsdom 31 also logs "Could not parse CSS stylesheet"
for a sheet left open at the end; not modeled.)
Next: F2 (@property and registered custom properties), F3 (the smaller
details), then NEWEST_MODELED_JSDOM to 31.

## 2026-11-25: jsdom 31, CSS part F2: registered custom properties (branch feat/269-jsdom31-property, #269)

jsdom 31 has @property rules (CSSPropertyRule) and CSS.registerProperty,
and computes a registered custom property by its syntax; jsdom 20 to 30
have neither (the rule is dropped, the property is a plain custom one).
Behavior (jsdom 31 profile only; black box, 31.0.1; property31.js, the
rule in rules31.js, registerProperty in css.js, the cascade in
cascade.js; test/property31.test.js):
- CSSPropertyRule (type 0): name, names (jsdom's own: the same array each
  time), syntax, inherits, initialValue. Its prelude is one dashed name
  or a comma list of them (name is then '', every name registers). Its
  block reads as a list of declarations and rules (a declaration whose
  value is a {} block alone is one: initial-value: {a}; parse31.js
  blockDeclarationEnd). Each descriptor has a default (syntax *, inherits
  true, no initial value) and is not required: jsdom keeps the rule and
  writes the defaults in cssText. syntax and inherits: the last valid
  one; initial-value: the last one, kept when it matches the syntax and
  is computationally independent (no em, rem, ex, ch, lh, ... nor var();
  vw and currentcolor are fine), written token by token (whitespace runs
  one space, none at a block's ends; comments dropped; numbers as numbers,
  1E3px is 1000px; strings in double quotes).
- The syntax: * alone, or components joined by | (written " | "): one of
  15 data type names (<length>, <color>, ..., <transform-list> without a
  multiplier), as written, or an identifier but the CSS-wide keywords and
  default; + or # after each. Invalid in a rule: *.
- CSS.registerProperty(definition): members read inherits, initialValue,
  name, syntax; inherits defaults to true, syntax to *; checked in order:
  the name (starts with -- and has more), new, the syntax, the initial
  value (none is fine for any syntax, unlike the spec; with * it must be
  a value but no CSS-wide keyword or var()), each with jsdom's message.
  It wins over every rule.
- The cascade: CSS.registerProperty's registrations, else the @property
  rules of the sheets that apply (conditions hold; @layer too; not in a
  style rule; the document's <style> and adopted sheets, then each shadow
  root's, a shadow root's adopted sheets out of the document too); a
  later rule for a name wins. A registered property inherits or not as
  registered, has its initial value (computed), and computes its value
  by the syntax: lengths px (em and the other relative units from the
  element), percentages, numbers six digits, integers rounded from a
  calculation, angles deg, times s, resolutions dppx, colors as color
  computes them (currentcolor the element's color), urls absolute,
  strings in double quotes, identifiers as written, lists with one space
  or a comma and space; a value matching none (after var() substitution)
  is unset. A plain 0 is a <number> first (0 for <length> | <number>).
  The computed style lists a registered name when it has a value.
Not modeled: the order between two shadow trees' rules for one name
(jsdom 31: by when each tree last got a sheet after having none; warpdom:
by when the shadow roots were attached; 2 of 13 probes differ); the
differences on regular properties found on the way (computed angles,
times, transform lengths and bare calc() results, a computed url() made
absolute) stay for F3.
Design: the registry is per document, rebuilt when its tree, style text
or CSSOM changes, from a walk of the sheets' rules (no selectors
compiled; a sheet without an @property rule is skipped until the CSSOM
changes). Nothing is looked up until a rule is made or registerProperty
is called (property31.js registrations31), or a shadow tree has a <style>
whose sheet is not made yet (made when read: internal.js sheetCreated
sets shadowStyles31). Shadow roots are listed per document when attached,
held through WeakRefs. registerProperty bumps the CSSOM counter, so every
index and cached value is made again.
Benchmarks (Node 22.17.1, interleaved against main 3db43a9, medians):
custom property reads after a tree change, jsdom 31 profile, 4000 x 20
reads: 121.6 -> 123.9 ms (noise; 7.5% slower before the registry gate
moved inline, profiled: three symbol lookups per read); with 20 shadow
roots, 1000 x 20: 75.4 -> 76.5 ms (11% slower before the gate); sheet
parsing (bench-parse, 400 sheets): 181.6 -> 182.5 ms. Cold load 30.7 ->
31.5 ms (+0.8 ms, 5 runs each order): the new module and the registry
code (src/ is 34 KB larger); kept, as @property is jsdom 31 behavior
tests can observe and a synchronous core cannot load it later.
Review (#345, round 1; each probed against 31.0.1 first): a registered
value read back through another property (--a: 2em; font-size: var(--a);
currentcolor with color: var(--a); 1lh with line-height) overflowed the
stack: both are in a cycle now, the registered one unset and the other
property invalid for the element's values (cascade.js typedValue31,
cycles31); length calculations jsdom resolves (round(1.5px, 1px), abs(),
round(1.5em, 1px) after its em) go through calc31's simplification;
<integer> rounds the calculation's value (calc(1.499999) is 1,
calc(infinity) 9007200000000000); comments in a value are spaces when
matching; initial values keep hashes (#000) and unquoted urls
(url(icons/001.png)) as written; var() checks are token-aware (a string
"var(--m)" is fine, \76 ar(--b) is a reference); fragment and empty urls
stay; a typed initial value's urls resolve from the base URL when
registered (registerProperty) or first read (a rule); registerProperty
refuses a Symbol member as WebIDL's DOMString conversion does; in
@property's block initial-value takes any value up to its ; ({a} b),
another descriptor with a {} block is a rule; registering bumps the
document's tree counter too (a document without sheets kept its values).
The gate is now any <style> whose sheet may not be read yet (the
document's too: a shadow tree read first skipped a document rule), set
in internal.js sheetCreated and cleared by the registry. Benchmarks after
(same setup, 5 runs, medians): 38.4 -> 39.6 ms (0 roots), 74.0 -> 74.2 ms
(20 roots), a <style> added per read 39.8 -> 39.7 ms.
Round 2 (Copilot): a typed initial value read back the same way
(currentcolor, color: var(--a), no --a set) recursed: it is on the stack
too, color is then invalid and the initial value the color it has
(black, as jsdom 31); url( "a)b.png" ) with whitespace before the quote
was read as an unquoted url in initial values (a quoted one is a
function with a string; jsdom keeps it relative when computed).
Round 3 (2026-11-25, both bots; 18 of 31 probes differed, all match now
but one): font-size read before --a (--a: 2em; font-size: var(--a))
took --a's initial value, as the inner read found the cycle: the outer
one checks cycles31 again after substituting (one more optional lookup
on a path that parses a declaration anyway, so no benchmark);
registerProperty checks the initial value as given (1.0 is no
<integer>, a retry with 1 registers), a rule's after it is written (1.0
is 1 there, as jsdom 31); escapes are read in units (2p\78 is 2px, in
values too), names (\61 bc is abc, \31 abc stays, \72 gb(1, 2, 3) is
rgb()) and CSS-wide keywords (\69 nherit and /*x*/inherit are refused);
an escaped ) stays in an unquoted url when comments go; a font relative
unit in a function (sign(1em), linear-gradient(red 1em, blue),
translate(1em)) makes an initial value dependent; currentcolor in a
color function is the element's color (computed as background-color
computes it); resetWindow clears registerProperty's Map; a shadow root
is tracked once per document (a WeakSet). Found and left for F3 (regular
properties too): relative colors (rgb(from blue r g b)) compute to
color(srgb 0 0 1) in jsdom 31, warpdom keeps the text.
Round 4 (2026-11-25): an escaped CSS-wide keyword or default
(\69 nherit, \44 efault) was a <custom-ident>, in values too; container
units (cqw, cqh, cqi, cqb, cqmin, cqmax) make an initial value dependent,
as jsdom 31 has it (viewport units do not), in blocks too (sign((1em)));
resetWindow marks the tracked shadow roots it leaves out of the document
as discarded (a WeakSet): their sheets register nothing in the next file
while the root is out of the document, and a root still connected (the
kept body's) keeps registering. (Decided 2026-11-25, Copilot round 5: a
discarded root registers only while connected, unlike a detached root's
adopted sheets in jsdom 31. Clearing the mark on reconnection would add
work to every insertion, and clearing it when the registry saw the root
connected made the result depend on whether a style was read in between.
A fresh jsdom window never sees the last file's nodes, so this case has
no jsdom behavior to match.)
Round 6 (Copilot's closer look on 180580d, probed): escaped units are
read before matching, in calculations too (calc(2\65 m + 1px) is 21px
at 10px, calc(90d\65 g) 90deg); a <string> the end closes ("abc) is
one, a newline not escaped makes none. Found and left for F3 (regular
properties too): calc() takes + or - without whitespace before it
(calc(2px+ 1px): jsdom 31 refuses it, warpdom has 3px, on width as well,
so calc(2p\78 + 1px), whose escape takes the space, is accepted too);
image-set() computes its strings as url() and its x as dppx in jsdom 31
(image-set(url("a.png") 1dppx)), warpdom keeps them as written.
Round 7: a backslash the end of the value leaves in a string is dropped
("abc\ is "abc"); a backslash before CR LF escapes both, in initial
values and the <string> check; an escaped e that a sign or digit follows
stays escaped when units are read (calc(1\65+2) is no 1e+2).
Round 8: a newline escaped ends the escape before it ("\41\<CR LF>B" is
"AB", not one escape \41B): continuations are no longer removed before
readEscapes, which drops them itself after ending the escape before
them; the comment scan steps over an escaped CR LF whole.
Found and left for F3 (custom properties too): jsdom 31 keeps CR LF in a
specified value set with setProperty ("a\<CR LF>b"), warpdom has LF.
Next: F3 (the smaller details, the regular-property differences above),
then NEWEST_MODELED_JSDOM to 31.

## 2026-11-25: jsdom 31, CSS part F3: plan, and F3a: selectors (branch feat/269-jsdom31-details, #269)

F2 merged (#345). Probing F3's list across jsdom 20 to 31 (black box)
found more than "smaller details": jsdom 31 has a selector engine of its
own (no nwsapi or dom-selector dependency), and a style rule whose
selector it refuses is dropped from a sheet and refused by insertRule
(jsdom 27 to 30 keep a..b {}, 1a {}, a:foo {}). warpdom's 31 profile
differs from it on 70 of 98 probed selectors (validity in
querySelector, and selectorText).
Decision (2026-11-25): F3 in three PRs. F3a (this one): jsdom 31's
selectors. F3b: the CSSOM details (insertRule and deleteRule messages,
CDO and CDC in parse a rule, @keyframes and @container text, the CSS 2
accessors of CSSPageDescriptors, CSSPropertyRule's key order). F3c: the
value differences (computed angles, times and transform lengths,
relative colors, calc() + without whitespace, image-set(), CR LF in a
custom property's value).
jsdom 31's selectors (black box, 31.0.1):
- Valid in a rule exactly when valid in querySelector; the rule's
  selectorText is the selector serialized: pseudo names lowercased,
  :before, :after, :first-line and :first-letter as ::, -webkit-autofill
  as autofill, a default * dropped (*.a is .a, *|a is a, [|b] is [b]),
  an+b canonical (odd is 2n+1, even 2n, +5 is 5, 2N + 1 is 2n+1),
  attribute whitespace dropped and the flag lowercased after a space
  ([ a = b ] is [a=b], [a="b"i] is [a="b" i]).
- Known pseudo-classes only (a:foo, :focus-ring, :first, :target-within
  refused; -moz- and -ms- names refused, :-webkit-any() and :matches()
  too); ::-webkit-<anything> is a pseudo-element, other unknown
  pseudo-elements are refused (::cue, ::-moz-selection); a pseudo-element
  ends the compound but for pseudo-classes after it (a::before:hover,
  not a::before.b or a::before b); :not() takes no pseudo-element, :is()
  and :where() may be empty, :has() may not; a column combinator (||),
  & (the scope), :state(ident), :heading and :heading(n), :dir() of any
  ident, :lang() of a list; ns|a refused (no @namespace), #1a and .1a
  refused.
- Matching: most of the newly known names match nothing; :blank an
  empty input, :paused a video not playing, :local-link a link to the
  document's own URL, :heading h1 to h6, & the scope as :scope (a
  document query's & is the root element; corrected in review).
Found and left (1.0 profiles, not 31): querySelector's validity in
jsdom 20 to 30 follows the engine version npm installs (nwsapi 2.2.x for
20 to 22 and 24 to 26, @asamuzakjp/dom-selector for 23 and 27 to 30),
which warpdom does not track (:before, :-webkit-autofill, :current, & a
valid there, invalid in warpdom); insertRule's messages in 27 to 30.
Done (selectors.js; one grammar flag, set while a selector is parsed for
a jsdom 31 window, so other profiles parse as before):
- jsdom 31's names (SIMPLE31, FUNCTIONAL31, ELEMENTS31,
  ELEMENT_FUNCTIONS31), the legacy pseudo-elements, -webkit-autofill, the
  rules after a pseudo-element (afterElement31, followsElement31), ||, &,
  :heading(), :lang() lists, :state(), :dir() of any ident, :host() and
  :host-context() of compounds; :blank, :paused, :local-link and :heading
  match as above; :host-context() matches nothing in the DOM API.
- Compiled selectors are cached apart for jsdom 31 (cache31; the
  cascade's rule selectors already were, by scoping).
- A 31 sheet's style rule takes its selectorText from ruleSelector31
  (parse, then serializeList31), or is dropped (insertRule: SyntaxError);
  read from the prelude as written, only CSS whitespace trimmed (parseRules'
  css31), so a leading U+00A0 stays (" .t", a type selector: the item left
  in D3b is done); the selectorText setter the same, comments dropped.
- selector() in @supports and CSS.supports (supportsSelector31): :is() and
  :where() unforgiving, no pseudo-element in them (:is(::before),
  :is(::slotted(i)) and :is(a, b:foo) are false), and :-webkit-autofill
  true (the E4a and S3 items left are done).
- isName and isNameStart by code unit, not a regex per character (every
  profile; a cold sheet parse 83.3 to 75.6 ms in the jsdom 31 profile).
Speed (node 22.17.1, 6 interleaved runs, medians):
- bench:hot (default profile): querySelector #id 32.65 and 33.2 ns,
  matches 20.8 and 20.9, closest 115.1 and 115.85, the querySelectorAll
  rows within 1.2% (noise). The queries read the profile only once a
  jsdom 31 window exists (noteWindow31; reading it on every call cost 4 to
  6 ns), and compile's cache miss is its own function (compileEntry; with
  it inline, querySelector #id was 7.7% slower).
- jsdom 31 profile: matches() 35.2 and 37.25 ms per 1e6 (the profile read,
  about 2 ns a call; reason: jsdom 31's grammar differs, so its compiled
  selectors are cached apart and each query finds its window's); a style
  sheet's rules with new selectors (36,000, cold caches) 136.9 and 155.1 ms
  with a computed style read after each sheet (36.5 and 39.7 ms without;
  about 0.5 us per new selector; reason: jsdom 31 drops a rule whose
  selector it refuses, so the sheet parses each selector when it is read).
  Reusing that parse in the cascade's compile was slower (162.0 ms),
  dropped. Repeated sheets: 195.2 and 195.3 ms.
- bench/load.js (both trees in one location, 8 alternating runs): cold
  load 32.25 and 32.6 ms, first window 2.35 and 2.48, later windows 0.2145
  and 0.217 (noise).
Review (2026-11-25, CodeRabbit and Copilot on 911583b, reproduced on
31.0.1): a prelude is trimmed of CSS whitespace only in 31 (a U+00A0
alone is a type selector, in a sheet and insertRule); *||td is * and a
column combinator, not the namespace *|; :blank is text-dependent (a
textarea's text read as its value); @scope's selectors take jsdom 31's
grammar (@scope (:heading)); a pseudo-element's name and an escaped *
in ::part() or ::highlight() are written with their escapes (::-webkit-\!,
::highlight(\*)); :lang() lists matched without a closure per call. Not
reproduced: & in a document query is the root element in jsdom 31 too
(the probe that said "none" joined ids, and the root has none; the test
now names elements). Copilot's second pass (158ee8d, two missed items,
reproduced): an escaped * (\*) is a type named *, not the universal
selector (written \*, kept before .a, matches nothing; the compound's
named); :local-link compares with the document's own URL (an about:blank
iframe's links to about:blank match, not those to its creator's page).
Third pass (21e0beb, both reproduced): \*::slotted(i) lost the compound's
named in the shadow rule and matched any slot (it now matches none, as in
jsdom 31); CSSScopeRule.start and end trim CSS whitespace only in 31
(U+00A0 stays, as in the prelude). Fourth pass (a1de0e6, Copilot's
summary only; probed): computed styles from :local-link rules kept their
values after pushState or replaceState (querySelectorAll was right); a
rule index whose selectors use :local-link is now urlDependent and an
element's cached values carry the document URL. Scope boundaries with
non-CSS whitespace (U+00A0, U+2003, a vertical tab): all as jsdom 31.
getComputedStyle, 200k reads (6 interleaved runs, medians): 68.6 to
68.5 ms (30 profile), 74.65 to 75.85 ms (31; noise). Fifth pass
(c5c1e96): ::slotted(a:local-link) kept its values after a URL change
(the shadow rule is taken out before the index's selectors are compiled,
and the slotted element's key reads only its own tree's index); a shadow
rule now says whether it reads the URL, and the document keeps urlRules
once one does. :heading() levels are written with six significant
digits (1234567 as 1234570, as jsdom 31). Not reproduced: inherited
font sizes after a URL change (already followed), rule branches dropped
by numeric serialization (none dropped; only the digits), :host rules
reading the URL (no host is a link, :has() is refused in :host()).
getComputedStyle 200k reads: 66.05 to 64.95 ms (30), 70.55 to 70.5 ms
(31). Found for F3b: jsdom 31's querySelector, querySelectorAll,
matches and closest throw "Invalid selector" for every invalid selector.
Sixth pass (fb14c38): a :heading() level written with an exponent
(1.23457e+23) does not read back, so the cascade dropped the rule (p
included; jsdom 31 styles it, and refuses that text as selectorText). The
serializer notes such texts (lossyTexts31), and the rule keeps the text
it was made from to match by (matchText). Cold sheets 155.85 to 154.5 ms,
matches 38.95 to 39.15 ms (6 runs; noise). Not reproduced: a reused
shadow-tree index missing urlRules in another document (adopting the host
makes the index again there; probed iframe to main document). Seventh
pass (681ee0c): lossyTexts31 cleared on its own left a cached text
without its mark (1000 such selectors, 1000 others, the rule, 1000 more:
the rule dropped again); clearing the marks now clears the text cache.
Next: F3b (the CSSOM details), F3c (the values), then
NEWEST_MODELED_JSDOM to 31.

## 2026-11-26: jsdom 31, CSS part F3b: the CSSOM details (branch feat/269-jsdom31-cssom-details, #269)

First, the selector follow-ups left from #346 (all already on main, none
from it; black box, 31.0.1):
- A comment separates tokens (jsdom 31 reads a selector as CSS tokens):
  p /**/ b is p b, :/**/is(p) is :is(p), p/**/>b is p > b, but p/**/b,
  .a/**/p, #/**/a, -/**/a and 2/**/n are two tokens with nothing between,
  no selector. Queries took no comment at all (they threw), and rules
  dropped them (p/**/b was pb). decomment31: in a 31 parse, comments are
  dropped, or where dropping one would join two tokens (after a name or
  #, before a name, an escape or a parenthesis) replaced by a NUL, which
  no selector has (preprocessing makes NUL U+FFFD); the parser keeps a map
  to the text as written. Rule selectors are now read with their comments.
- :is() and :where() keep the items jsdom 31 cannot read, as written
  (:is(1x, b), :is(p/**/:bogus, b), :is(1x, , b), :is(::before, b)),
  with whitespace and comments at their end trimmed; whitespace before a
  comma after such an item makes the whole list invalid (:is(1x , b),
  :is(1x /**/, b); not :is(1x/**/, b) or :is(b , 1x)), which a list around
  it then keeps as an item (:is(:where(1x , b))). order31 on the parsed
  list: its items in order, those it cannot read as text; they match
  nothing.
- @scope's start and end are serialized as jsdom 31's engine writes
  selectors (a > b, :is(P), [a="b" i], a, b, c, :heading(1) for 01; the
  prelude in cssText too), from the prelude as written (a/*x*/b drops the
  rule, a /*x*/ b is a b); pseudo-elements drop it, in either; an end may
  be relative (to (> p), to (~ span)): the cascade matches it with :scope
  before its combinator (scopeSelector31's match, which writes every digit
  of a :heading() level, so that it reads back).
Load 33.6 to 33.8 ms, cold sheets 152.3 to 154.7 ms, getComputedStyle
69.25 to 69.9 ms (31) and 61.9 to 61.55 ms (30): noise (5 to 8
interleaved runs, medians, node 22.17.1); the new work is on a parse.
Not here: CSS Nesting (the deviation listed above; a nested rule's
:heading() written with an exponent follows from it).
Then (black box, 31.0.1):
- querySelector, querySelectorAll, matches, closest and
  webkitMatchesSelector throw SyntaxError "Invalid selector" for every
  invalid selector (invalid(): the message while grammar31 is set).
- insertRule and deleteRule have jsdom 31's messages: "Cannot parse
  missing rule" (nothing but whitespace and comments), "Cannot parse
  invalid rule" ({}, ;, a selector it refuses, @charset, a bad palette
  name), "Invalid @font-palette-values" (a --name with descriptors it
  refuses), "Cannot parse more than a single rule" (the first rule is read
  first: {} a{} is invalid, a{} {} more than one), "Cannot insert a rule at
  index N in a list of M rules." (checked before parsing), "Cannot insert
  this rule inside the parent grouping rule.", "Cannot insert this rule at
  index N because it would violate the stylesheet's rule order.", "Cannot
  insert @namespace when rules other than @import or @namespace already
  exist.", "Cannot delete a rule at index N from a list of M rules.",
  "Cannot delete @namespace when ...". Parse a rule reads <!-- and --> as
  tokens (<!-- a{} is invalid, a{} --> more than one; parseRules' cdo).
- @layer statements in a sheet's prefix: leading ones are kept before
  @import and @namespace rules (@layer a; @import url(x); @namespace ...),
  and one after them ends the prefix (@import url(x); @layer a; @import
  url(y) drops the second). insertRule: an @import may follow @layer
  statements, a @namespace too, and a @layer statement may go before
  them only where nothing else is before it; the @namespace checks leave
  @layer statements out. warpdom dropped every @import after a @layer
  statement.
Found for 1.x, not modeled (jsdom 20 to 30): @layer a; @import url(x)
keeps the @import in every version (20 to 26 drop the @layer statement,
27 to 30 keep both, and also keep an @import or @namespace after a
@layer statement that follows one: @import; @layer a; @import has three
rules), while warpdom's profiles drop the @import; 20 to 25 drop
@namespace url(x); @layer a; ... down to the style rule, 26 keeps a
@layer block. A @layer list before @import is common (Tailwind 4 writes
@layer theme, base, components, utilities; first), so this is worth a 1.x
fix of its own.
- @keyframes cssText: each keyframe on a line of its own, not indented
  (@keyframes k {\n0% { color: red; }\n}; an empty one {\n}), inside a
  grouping rule too (only its first line takes the indent).
- @container: a comma-separated list of conditions, each [ name ]
  [ query ]; the query written as jsdom 31 writes media queries
  (conditions31.js serializeMedium31: (width > 1px), (aspect-ratio > 1 /
  2), units and features in lowercase, unknown ones such as (w>1px) and
  (bogus) as written), a style() query as a declaration (style(--x: 1),
  Style( lowercased), a name as written (--c too; none, and, or drop the
  rule, as does a query it cannot read, (a) and (b) or (c)).
  containerName and containerQuery are the one condition's, '' for a
  list; conditions (jsdom 31's member) a frozen array of frozen { name,
  query }, the same each read. Container rules never apply in jsdom 31,
  nor in warpdom.
- Style accessors: jsdom 31's cssFloat is CSSStyleDeclaration's (on
  CSSStyleProperties before), and its CSSStyleProperties has no accessor
  for 50 names its property list does not have (voice-family, cue, pause,
  rest, stroke-color, nav-up, ...; NO_ACCESSOR31, which neither parses).
Decided (2026-11-26), not in F3b:
- Prototype key order. jsdom 31's CSSOM interfaces list constructor
  first, then methods, accessors (each sorted), a stringifier and
  constants by value; but every jsdom generation puts constructor first
  (217 of jsdom 30's 219 interfaces; warpdom's order differs on 197 of
  them, constructor last, members in IDL order). It is one question for
  the whole library, not a jsdom 31 detail, and no corpus suite has
  shown it; left for a decision of its own (and CSSPropertyRule's order
  with it).
- @page's CSS 2 properties (jsdom 31: color, font, border, background,
  padding, width, ... in an @page block and as CSSPageDescriptors
  accessors, 126 keys; border expanded as in a style rule). The page
  block would need the 31 style surface for those names (validation,
  expansion, serialization order), and tests hardly use @page; recorded,
  not modeled.
F3b then: Next F3c (the values), then NEWEST_MODELED_JSDOM to 31.
Review round 1 (#348, all reproduced on 31.0.1): a hex escape is read
with the whitespace that ends it (.\61 /**/b is two names, no selector);
a trailing comment opens at the first /* after the comment before it (a
comment may hold /*: :is(1x/*a/*b*/, b) is :is(1x, b)); a forgiving list
with an item kept as text marks its serialization lossy, so the rule is
matched by its text as written (:is(1x\ , b) still matches b); an
at-rule whose name only starts with scope (@scopeé, @scope\41) is an
unknown rule, not a TypeError; a style() query is normalized outside
strings only (style(--x: "style(--y:1)") keeps the string).
Review round 2 (#348, reproduced): an item kept as text is read forward
as tokens to find where its text ends (a string may hold /* or */:
:is(1x"/*"/*tail*/, b) keeps 1x"/*"; an escaped space keeps its
backslash, 1x\); a scope boundary's text to match by has the items read
only, those kept as text matching nothing anyway (@scope (:is(1x\ ,
.a)) matches .a; serializing them for it turned the escaped space into
an escaped comma).
Review round 3 (#348, Copilot's summary; reproduced): a hex escape in an
item kept as text ends with its whitespace (:is(1x\61 , b) is
:is(1x\61, b), b still matched; two spaces make it invalid); a media
query's whitespace is collapsed outside its strings only, a string
written as jsdom 31 writes it ("a\tb" is "a\9 b"), and a container
query keeps what it does not read as written ((x:  "a  b"), foo("a  b"
c)).

Review round 4 (#348, reproduced on 31.0.1): an escape outside a string
is kept as written in a media query (foo(a\"b) stayed foo(a\"b")), and a
string drops a backslash before a newline (LF, CR LF, CR, FF; "\41\<LF>B"
is "AB"). A sheet is split into rules with an escape as one token, in
every profile: a\"b{} c{} was read as a string to the end of the sheet,
so no rule was kept (main, all versions). Black box 20 to 31 on nine
sheets: 75 differences before, 55 after (31: 4 to 0; 27 to 30 fewer;
20 to 26 unchanged, where jsdom's sheet is null for these texts).

## 2026-11-26: jsdom 31, CSS part F3c: computed values (branch feat/269-jsdom31-values, #269)

Black box, 31.0.1; a property sweep (every property jsdom 31 knows times
1em, 1turn, 100ms, 1em 2em, calc(1em + 1px), 1vw, 0.5rad: 96 computed
values differed, 30 after, those on experimental properties) and parity
tests (test/values31.test.js):
- Every computed dimension absolute, in any value but a custom
  property's (absolutize31): lengths in px (translateX(1em), box-shadow:
  1em 1em, grid-template-columns: 1em 2em, transform-origin, filter:
  blur(1em)), angles in deg (1turn 360deg, 1rad 57.2958deg; rotate,
  skew(), hue-rotate(), gradients, oblique, offset-rotate, ray()), times
  in s (100ms 0.1s, 0.0001ms 1e-7s), resolutions in dppx (1x, 96dpi,
  1dpcm 0.0264583dppx); six digits; a math function that resolves to one
  value is it (calc(1em + 1px) 11px, calc(180deg) 180deg; calc(10% +
  1em) calc(10% + 10px)). font-size keeps its own path (em of the
  parent). jsdom 31 leaves no relative unit in any computed value.
- url() resolved against the document's base URL (url("a.png") is
  url("http://host/dir/a.png"), b c.png percent-encoded; empty,
  #fragment and data: as they are), cached per base and text.
- drop-shadow(): specified as written with the color first (currentcolor
  and a 0px blur kept); computed with the color resolved (currentcolor
  where none) and a 0px blur where none.
- image-set(): a string is url() in the specified value; computed with
  the URL resolved and the resolution in dppx.
- image-orientation: an angle alone is written with a space after it
  (jsdom 31's "1turn "; computed "360deg ").
- calc(): + and - need whitespace before them too (2px+ 1px is invalid,
  as 2px +1px was). Not modeled: a comment before the operator is not
  whitespace there (2px/**/+ 1px).
- outline-width, column-rule-width and row-rule-width in whole px (10.9px
  10px, 0.5px 1px, 0 0px; border widths are not snapped).
- object-position and perspective-origin computed as positions (left top
  0% 0%, right 10px bottom 20px calc(100% - 10px) calc(100% - 20px));
  perspective-origin's specified 1em is 1em center.
- A custom property's value as written: CR LF, CR, FF and NUL kept
  (setProperty, cssText, the style attribute, sheets), taken from the
  text before preprocessing (parse31.js gives the value's place).
Speed (node 22.17.1, 6 to 10 interleaved runs, medians): load 36.5 to
36.2 ms; getComputedStyle of keyword properties on fresh elements (31)
32.4 to 33.1 ms (noise; the pass is skipped without a digit before a
letter or a url(), needsAbsolute31); of unit-heavy values on fresh
elements (31) 46.65 to 59.1 ms (+27%): the new work itself, values main
left as declared (1em, 1turn, 100ms) now computed as jsdom 31 does, with
url() resolutions and context-free results cached. 30 profile unchanged.
Not modeled (recorded): relative colors (rgb(from red r g b) is
color(srgb 1 0 0), lab(from ...) lab(...), with calc(r / 2) written
calc(0.5 * r) and the origin serialized): needs exact conversions between
sRGB, linear, XYZ, Lab, OKLab and display-p3 and channel expressions; a
PR of its own. Experimental properties' values (border-clip, min-size,
max-size, box-shadow-offset, mask-size's default auto) and 40 values
whose validity differs on animation-range, glyph-orientation-vertical
and timeline-trigger properties.
Review round 1 (#349, reproduced): drop-shadow()'s missing or
currentcolor color is the element's own color (resolved as filter's, not
as color's, which reads the parent's), and only real drop-shadow()s are
computed (outside url() and strings, arguments balanced: a color-mix() in
one is resolved); names with non-ASCII characters are not read as
dimensions (é1turn, é1em); a url()'s string escapes are decoded before it
is resolved (a\1f b.png is a%1Fb.png).

Review round 2 (#349, reproduced on 31.0.1 unless noted): a dimension
in an identifier after an escape stays as written (animation-name:
\31 1em, a\+1turn); a math function our px resolver leaves is simplified
as a declared one (calc(10% + 1em + 2px) is calc(10% + 12px); round(),
mod(), rem() resolve, so drop-shadow(round(1em, 1px) 2px 3px) reads its
offsets as lengths); image-set() wraps a string that starts an entry,
read by token (image-set(url("a, ") 1x, "b.png" 2x)); a custom value
that ends with a backslash keeps its CR from style and cssText (the
written text up to the backslash, then U+FFFD and the closers); the
context-free cache is read before the callback is made. Not changed:
calc(1px +(2px)) is valid in jsdom 31 too (3px). Bench (node 22.17.1,
5 interleaved runs, medians, 85c9078 vs this): unit-heavy fresh reads
57.8 -> 54.9 ms, keyword reads 32.6 -> 31.9, mixed 61.2 -> 60.5 (noise).
Sweep of every property: 58 of 4410 differ, as before.

Found while probing, left for later (2026-11-26): jsdom 31 clamps a
math result to the property's range (width: calc(-1px) is 0px; padding,
gap, flex-basis, border-radius, font-size, line-height; margin is not),
from the grammar's [0,∞] ranges; hypot() is not resolved here
(hypot(3em, 4px) is 30.2655px in jsdom 31); abs(-1em) is declared as
calc(1em) here, abs(-1em) in jsdom 31.

Review round 3 (#349, reproduced on 31.0.1): only calc(), min(), max()
and clamp() of one value are that value when computed (round 2 had
widened the math names, so scale(cos(0deg)) became scale(0deg)), dppx
too (image-set("a.png" calc(1x)) is 1dppx); a custom property set with
setProperty is read preprocessed, as a sheet's is, and stored as given
(url(a<NUL>b) valid, "a<CR>b" a bad string, as in jsdom 31); a value
whose final backslash closing drops (a string's: "a\ is "a") keeps its
written text before it from style and cssText (NUL, CR LF). Sweep: 58
of 4410, as before. Left for later with the round 2 items: jsdom 31
declares trig and sign() simplified (cos(0deg) is calc(1)), rejects
sin(1px) for width, and computes a number-only calc() unwrapped
(scale(calc(-1)) is scale(-1)).

Review round 4 (#349, reproduced on 31.0.1): a font-size with a math
function resolves with em and % of the parent's size (round(1em, 1px)
is 10px with a 10px parent, calc(10% + 1em) 11px; absoluteFontSize
reads the rest); setProperty closes a custom value as the parser closes
its preprocessed text, the written characters kept (url(a<NUL>b is
url(a<NUL>b), as from cssText); url() resolution uses PlatformURL. Not
changed: the per-read callback in absolutize31 (CodeRabbit nitpick):
the benches show no cost (round 2), and a module-level one would need
its state saved around absoluteLength, which re-enters for the parent's
font size. Sweep: 58 of 4410, as before.

Review round 5 (#349, Copilot's summary; reproduced on 31.0.1): a
font-size of percentages only in math resolves too (calc(50%) is 5px
with a 10px parent); font-size math is now read in absoluteFontSize,
one loop with no callbacks (CodeRabbit nitpick). Left for later: jsdom
31 declares round(55%, 1%) as written, this as calc(55%) (the computed
5.5px is the same).

## 2026-11-27: jsdom 31, part G1: the new members (branch feat/269-jsdom31-apis, #269)

Decision (2026-11-27): NEWEST_MODELED_JSDOM stays 30.1.3 until warpdom
has jsdom 31's API. The superset test (test/jsdom-api-superset.test.js,
run on Node 22.23 since jsdom 31 needs ^22.22.2) found 327 paths of
jsdom 31.0.1 that the 31 profile lacked. Split into G1 (this branch: the
members tests are likely to touch), G1b (@function rules:
CSSFunctionRule, CSSFunctionDescriptors, CSSFunctionDeclarations, which
need parsing), G2 (the descriptor interfaces: CSSMarginDescriptors,
CSSFontFaceDescriptors, the rest of CSSPageDescriptors, from
@webref/idl), then the NEWEST_MODELED_JSDOM change.

G1, black box on 31.0.1, the 31 profile only:
- window.reportError(e): an error event at the window, as a listener's
  exception (events.js reportError); TypeError without an argument.
- HTMLScriptElement async with the "force async" flag: true for a
  created script; cleared by the parser (innerHTML, templates,
  createContextualFragment, the document) but not for DOMParser or a
  document parsed without scripting, and by adding the async attribute
  (in no namespace) or setting async.
- Element part: a DOMTokenList of the part attribute (in Element's
  cached variants: both pre-31 variants drop it, no per-window cost).
- CSSPseudoElement: an interface of its own (no EventTarget, as in
  jsdom), with no way to get one; its global from 31.
- CSSPageDescriptors and CSSPositionTryDescriptors have their own
  @@iterator (CSSStyleDeclaration's function).
The superset test now includes jsdom31, with KNOWN entries for the G1b
and G2 paths (they fail once those land and match nothing).

Not changed (all profiles, also with jsdom 30): an exception's error
event message for a non-Error is "uncaught exception: 'str'" in jsdom
30 and 31, its value in warpdom ("str"); and jsdom gives the error's
source position (lineno, colno), warpdom 0.

Review round 1 (#352, reproduced on 31.0.1): a parsed script with an
async attribute has its force async flag cleared by every parser
(DOMParser's too: removing the attribute makes async false), and the
XML fragment parser (innerHTML of an XHTML element) clears it as the
HTML one does; reportError() throws a TypeError for a receiver that is
not a window (a document or an element, which the shared reporter maps
to their window). The superset test's KNOWN entries are one per
follow-up (G1b, G2), so each fails once its part lands.

Review round 2 (#352): a clone of a script with an async attribute
(cloneNode, importNode) has its force async flag cleared, as adding the
attribute would (reproduced on 31.0.1: removing it then gives false);
the XML fragment parser restores the flag it found when done (a nested
parse from a custom element's constructor). Not changed: the
descriptors' own @@iterator in older profiles: jsdom 30's @page style's
prototype (CSSStyleDeclaration there) has its own too.

Review round 3 (#352, Copilot's summary; reproduced on 31.0.1): part's
setter, script async and CSSPseudoElement's members throw a TypeError
on another object (a div, a Text node, a plain object), as jsdom's do;
the XML document parser clears the fragment flag while it runs (a
DOMParser call from a custom element's constructor during a fragment
parse). Left as before: reflected attributes (defer on a div) do not
check their interface, a difference older than this branch.

Review round 4 (#352, Copilot's summary): part's getter throws for a
Text node (it has state, but is no element); the receiver test reads
each result's type, so a token list made for one no longer passes as a
TypeError from serializing it.

## 2026-11-27: jsdom 31, part G1b: @function rules (branch feat/269-jsdom31-function, #269)

CSS Mixins 1's @function, as jsdom 31 reads it (black box, 31.0.1), in
the 31 profile only (rules31.js reads the prelude, cssom.js the block):
- Prelude: a dashed name (any case, escapes read; -- too) with its (
  right after it, parameters, then returns and a type, or nothing. A
  parameter is a dashed name (not --), a type or nothing (*), then : and
  a default or nothing; no name twice, no empty one. A type is one
  syntax component bare (a data type in any case, written in lowercase,
  or an identifier, a CSS-wide keyword too; bare * is none) or type()
  of a syntax (type(*) is *). Written back: one component bare, more in
  type(), * left out. A default is written as @property's initial-value
  (comments dropped, 1E1 is 10, strings in double quotes); empty,
  !important or a {} block is none, and with a type it must match it:
  relative lengths match (1em, calc(1em + 1px)), var() does not
  (property31.js matchesSyntax31).
- Block (parse31.js parseBlockContents31): runs of declarations, custom
  properties and result, each a CSSFunctionDeclarations (none for a run
  with no valid one); dropped declarations, other rules and statements
  do not end a run; @media, @supports and @container rules, their
  blocks read the same way; other rules dropped. !important ones are
  dropped. result takes any value, a {} block too, written as an
  initial-value is; empty is result: ;.
- CSSFunctionDescriptors: custom properties and result only (a surface
  like CSSPositionTryDescriptors', css.js setFunctionDescriptorsMode);
  its own @@iterator. CSSFunctionDeclarations: style, its cssText the
  rule's. getParameters(): new objects each call.
- insertRule() into the rule or a rule in its block: declarations (a
  CSSFunctionDeclarations, invalid when none is valid), or @media,
  @supports, @container; another rule is a HierarchyRequestError, more
  than one an invalid rule unless the first is one of those.
- The cascade reads none of it (custom functions are not evaluated, as
  in jsdom 31). @function in @media, @supports, @layer and @container
  rules is kept; type is 0.
Not modeled: own property order (jsdom's prototypes list constructor
first; warpdom's interfaces never did).
Load (Node 22.17, medians against main 79101cf): bench:load cold
34.7 -> 34.9 ms, first window 2.57 -> 2.56 ms (5 interleaved runs); a new
window 0.2097 -> 0.2092 ms (7 interleaved processes, 2,000 windows each
after warm-up; bench:load's next-window figure swung with machine load).

Review round 1 (#353, Copilot; reproduced on 31.0.1): result set with a
; outside blocks (1;, 1; p {}) is none, as a custom property's value; a
declaration at the end of a sheet keeps the value the parser closed
(--x: [a is [a], not [a;]); a parameter default's relative lengths are
resolved in dimension tokens only (type(item1em): item1em is kept); the
prelude's commas and brackets in comments are not its own (--f(/* , */
--a) has one parameter). Not changed: insertRule() of a style rule and
declarations (`p {} --x: 1`) already throws a SyntaxError, as in jsdom.

Review round 2 (#353, Copilot; reproduced on 31.0.1): an unquoted url
in the prelude is one token (`url(a[b.png)`, `url(a/*b.png)`,
`url(a;v.png)` are defaults, `url(a/*x*/b)` kept as written); a default
is a value (`url(a b)` drops the rule); `name` and `getParameters()` give
names with their escapes read (`--f\:x` is `--f:x`), `cssText` writes
them escaped.

Review round 3 (#353, both bots; reproduced on 31.0.1, 2026-11-27): a
quoted url with spaces after url( is quoted (url( "a)b") is a default;
the quote is checked before the spaces are read); a ; in brackets in a
default is part of it (f(1; 2), [1; 2]); the prelude and the block are
read preprocessed (NUL is U+FFFD in names, result and defaults; a custom
property's value keeps it as written, as in style rules; preprocessMap
moved to internal.js for both). A hex escape in a name takes all its
digits (up to six): the name pattern had many ways to read \61a, and
a prelude of 20 such escapes with no ( took 36 s to reject; now linear
(test: 40 escapes under 500 ms).
Copilot's closer look on round 3: the duplicate-name check went through
the parameters read so far (quadratic): 16,000 parameters took 383 ms
(jsdom 31: 1,150 ms). The names are a set now: 12 ms, and 16,000
defaults 363 -> 30 ms (median of 3, Node 22.23).
Copilot's closer look on round 4: comments before the name were read
by a lazy comment body that could also hold a `*/`, so a run of them had
many readings and a prelude without a name backtracked exponentially
(24 comments: 135 ms, 40: about a minute). The body is now one that
cannot hold its end (linear: 5,000 comments in 1.5 ms, jsdom 31 1.1 ms;
the same rules as jsdom 31 for runs of comments, `/***/` and `* /` inside).
Copilot's closer look on 36b3fad (escaped at-keywords, escaped comment
openers; reproduced on 31.0.1, 18 of 28 probes differed):
- jsdom 31 reads an at-keyword's escapes, for every rule (`@\6d edia` is
  `@media`, `@f\75nction` `@function`, `@prop\65rty` `@property`;
  `@m\65dia` is no `@media`: `\65d` is one escape). warpdom read `[\w-]+`
  only, so these were dropped (on main too, for the rules before G1b).
  The 31 profile now reads the at-keyword with its escapes where records
  are made (cssom.js `RAW_AT`, also for the newer rules' check); the older
  profiles keep theirs (jsdom 30 drops them all).
- A default's comments are dropped as an initial value's (`a/*b*/c` is
  `ac`, `1/*b*/2` `12`), and an escape keeps a `/*` from opening one
  (`\/* x */` is kept); the name and type are read with comments blanked
  to their length, the default from the text as written. An @function's
  result is read as written too (parse31.js: no property is named
  result), so `result: a/*b*/c` is `ac`.
- An unquoted url in an initial value, default or result has its escapes
  read and is written again (`url(\61)` is `url(a)`, `url(\28)`
  `url(\()`, `url(\9)` `url(\9 )`, `URL(` `url(`); @property's
  initial-value had the same gap (on main too). The new regexes are
  linear (50,000 escapes: 4 to 24 ms).
Review round on b279580 (Copilot): a six-digit escape followed by
another hex digit (`url(\000061bc.png)`, `@\00006dedia`) was refused by
the escape pattern's lookahead, so the url was written empty; six digits
are taken as they are now, the lookahead only for one to five (as
rules31.js's `ESCAPE`).
Review round on 24844e1 (both bots; reproduced on 31.0.1):
- The CSS examples above are code spans (CodeRabbit: `*b*` read as
  emphasis).
- An at-rule's prelude is trimmed of CSS whitespace only in the 31
  profile (cssTrim): U+00A0 is a token there, so
  `@supports (color: red)  { }` and `@container` are dropped, as in
  jsdom 31 (on main too). jsdom 31 also keeps a U+00A0 inside @media,
  @layer and @import preludes' text: #358.
- An escaped url name (`u\72l(`, `U\52L(`, `\75rl(`) is an unquoted url
  in the @function prelude's scanner and in initial values (three name
  characters read, so a long name is not read again at each u: 20,000
  `u\72 ` in 9 ms, 6.5 s before). The sheet's splitter (shared by every
  profile) still reads only `url(`, so such a rule is dropped: #358.
- Copilot's closer look (large defaults): initialText31 read the last
  character of the text it was building at each piece, which flattens
  the string each time: quadratic (80,000 urls in a default: 2,090 ms,
  jsdom 31 50 ms; on main too, for @property's initial-value). The last
  character is kept apart now: 18 ms (320,000: 67 ms).
Review round on d07514a (Copilot's closer look; reproduced on 31.0.1):
- A default of comments only (`--a: /**/`) was taken as an empty one
  since defaults are read as written (this branch's regression); jsdom
  31 drops the rule, and so does warpdom again.
- The 31 profile reads the at-keyword from the text as written, where a
  comment ends it: `@med/**/ia` is no `@media` (dropped, as in jsdom 31;
  warpdom read it after removing comments, on main too) and
  `@media/**/print` is `@media print`. A comment between a media
  prelude's parts is still nothing, not a space (`print/**/and` is
  `printand`; on main too): #358.
- Quadratic default parsing: not found. 14 shapes of prelude (many
  parameters, long defaults with comments, urls, brackets, strings,
  escapes, colons, long types) grow linearly from 10,000 to 40,000
  (at most 37 ms); the quadratic one was initialText31's, fixed in
  d07514a.

Review round (#353, Copilot's summary on c8c0452: "insertRule accepts a
qualified rule before a second declaration"). That is jsdom 31's
behavior: an @function's insertRule reads its text as declarations
first, so in `p {} --x: 1; --y: 2` the rule is junk up to the semicolon
and `--y` goes in. The probe found a real gap next to it: an at-rule
before the declarations (`@media print{} --x: 1`, `@layer a; --x: 1`) is
dropped there and the declarations inserted, where warpdom threw. The
declaration attempt now runs for text starting with `@` too, and takes
the list when one item is a declaration; with none, the text is one
rule as before. 0 of 40 probe shapes differ.

Review round (#353, Copilot on 97edfb5): reading relative lengths as px
for a typed default rebuilt the string once per length, so a
`<length>+` default of 40,000 `1em` took 764 ms (10,000: 44 ms). The
unchanged slices and `px` are now joined once: 24 ms at 10,000, 38 ms
at 40,000. CodeRabbit: the round-2 CSS examples here are code spans.

## 2026-11-27: Vitest VM pools: the window's timers, a closed window at teardown (branch fix/351-vm-timers, #351)

Reported by an outside user (#351): in the VM pools (vmThreads,
vmForks), callbacks that run after a file's teardown threw
ReferenceError (window, performance, CustomEvent), and Vitest exited 1.
The animation frame part was fixed on main by #255 (unreleased after
0.1.14). The timer part reproduced on main: 12 to 13 errors from a
library's setTimeout left over from the test.

Black box, Vitest 5 with its jsdom environment (jsdom 30), VM pools:
setTimeout is the window's (numeric ids, a string handler accepted, not
Node's Timeout objects); after teardown the context keeps the window's
members (window, document, CustomEvent and performance work), pending
timers never run, and new ones get id 0 and never run.

Decision: in the VM pools the timers are the window's (the host's are
kept in forks and threads, as Vitest's jsdom environment keeps Node's
there), and teardown stops them for good (closeWindowTimers: pending
ones cleared, later ones 0). Teardown no longer deletes the window's
members from the context: each file has its own context, dropped after
it, so there is nothing to restore, and code still running after the
file reads them as with jsdom. Jest already did both (numericTimers,
CLOSED_WINDOW_UNDEFINED, as jest-environment-jsdom). Load and the hot
members are untouched (timers in the VM pools only go through the
window's bookkeeping, one Map entry per pending timer).

Review round 1 (#355, both bots; reproduced in Vitest's VM pool with its
jsdom environment): a timer handler's this is the global the test sees
(the VM context's, globalProxy), a string handler runs as a script of
the window where the environment runs scripts (runScript; the others
keep ignoring it), a thrown error goes to the window's error event
(reportError, as frame and microtask callbacks), and teardown also stops
the timers of the windows nested in the window (iframes: jsdom's close
does, black box 20.0.3 and 30.1.2). The error and receiver changes hold
for every window's timers (frames, standalone windows), as in jsdom.

Review round 2 (#355): a timer's handler (to a string) and timeout (to
a number) are converted before the window's state is checked, as jsdom
20 and 30 do (black box: a closed window still calls toString and
valueOf, then returns 0), so a conversion that removes its iframe starts
no timer. Not changed: a handler with its own apply property (apply =
null) is called through it, and the TypeError reported, as jsdom 20 and
30 do. The adapter test arms the timers teardown must stop after the
awaited checks, with nothing awaited before teardown, and clears them
in a finally block.
Review round 3 (#355, Copilot): a Symbol handler throws a TypeError
("Value is a symbol, which cannot be converted to a string."), open or
closed window, as jsdom 20 and 30 do (black box).
Review round 4 (#355, Copilot's summary): a BigInt timeout throws a
TypeError ("Value is a BigInt which cannot be converted to a number."),
open or closed window, as jsdom 30 does (black box); an object whose
valueOf returns a BigInt is still converted, as in jsdom. Main already
accepted a BigInt; not a regression of this branch.

## 2026-11-27: jsdom 31, part G2: the descriptor interfaces (branch feat/269-jsdom31-descriptors, #269)

jsdom 31's CSSFontFaceDescriptors, CSSMarginDescriptors and the rest of
CSSPageDescriptors (black box, 31.0.1), in the 31 profile only
(descriptors31.js; css.js setDescriptorsMode, a surface per kind as
CSSPositionTryDescriptors has). With them the superset test's KNOWN list
is empty: warpdom has all of jsdom 31's API.
- @font-face's style is a CSSFontFaceDescriptors: CSS Fonts 4's
  descriptors (@webref/css, now generated as DESCRIPTOR_SYNTAX with the
  types they reach; Fonts 4's prose <font-src-list> as <font-src>#) and
  font-stretch (as font-width). Each value by its descriptor's grammar
  (css-values.js, '@font-face src' keys, jsdom 31's grammar only), in
  canonical form (declared31.js). No !important, CSS-wide keyword, var()
  or custom property. src: each source on its own, the ones that do not
  parse dropped. A range of the same value twice is one (normal normal).
  unicode-range: U+START-END in uppercase hex, a single code point
  START-START, an end of 0 left out; the start at most 10FFFF, the end
  never checked; written in decimal digits only on both sides (U+41-42),
  the end is compared as a decimal number (jsdom 31 drops U+10-11).
- @page's style (CSSPageDescriptors) is a style rule's declarations of
  CSS Paged Media 3's page-context properties (Appendix A) and the @page
  descriptors (size, marks, bleed, page-orientation, page-margin-safety,
  by their grammars: size is not the width and height shorthand there).
  A name is kept by the name as written: border-width is, border-style
  and text-decoration-color are not, and only the shorthands the block
  takes are written (border: 1px solid red; border-top-color: blue is
  border-width, the four border-*-style longhands, border-color and
  border-image's longhands). Custom properties, !important, CSS-wide
  keywords and var() are kept. page-margin-safety takes auto too.
- The margin boxes' style is a CSSMarginDescriptors: the page context's
  properties, the margin contexts' (content, overflow, unicode-bidi,
  vertical-align, z-index) and page-margin-safety.
- jsdom 31 drops border-style in both lists, which the spec's table has
  (black box): followed.
- Older profiles keep their @font-face (CSSStyleProperties) and @page
  (the margins, size, page-orientation, marks, bleed; PLAN.md's earlier
  "@page rules are grouping rules" decision).
Fixed for jsdom 31's properties too (the same rules): font-feature-
settings' value 1 and on are left out and off is 0 ("liga" 1 is
"liga"), a tag is four characters from U+20 to U+7E; an angle's bounds
are in degrees (oblique 0.5turn is dropped, 100grad kept); src("a") is
url("a"), src(a) invalid.
Not modeled: size: calc(1px) in @page, whose cssText jsdom 31 cannot
read (it throws a TypeError). Found, not changed (warpdom's jsdom 30
profile, before this part): jsdom 30 keeps any oblique angle (91deg) and
rejects src() where warpdom checks the bounds and keeps src(a).
Load (Node 22.17, medians against G1b cf543ca): cold 35.0 -> 35.2 ms,
first window 2.68 -> 2.47 ms (5 interleaved runs); a new window 0.2128
-> 0.2144 ms (7 interleaved processes): within noise.

Review round 1 (#354, CodeRabbit; reproduced on 31.0.1): an @ in a
string or url in an @page block starts no rule (background-image:
url(/img/@2x.png); size: a4 keeps both; the scanner predates this part);
a descriptor's value is kept as it is (@font-face's font-size: 0 is no
0px); only a var() reference is rejected ("var(--face)" and
url("var(x).woff2") are kept). src drops each source with var(), a bad
url or a closer of nothing (parse31.js badUrls: the declaration keeps
them for descriptors31.js), and keeps the others (url(a b), url(c) is
url("c")).

Review round (#354, Copilot on 98c834c; reproduced on 31.0.1,
2026-11-28): in an @page block `size` is a descriptor, so it is no
shorthand of `width` and `height` there: `width: inherit; height:
inherit; size: a4` keeps all three, where the serializer wrote `size:
inherit`. And an `@` inside a value's brackets starts no margin rule:
`--x: { @top-left { content: "x" } }` stays the custom property's value
(atRuleStart counts `(`, `[` and `{`). Left for #358: jsdom 31 starts a
margin rule only where an item starts; an `@` later in an item belongs
to it (`junk @top-left {}` is a dropped qualified rule, `color: red
@top-left {}` a dropped declaration). warpdom's older profiles have the
same gap.

## 2026-11-28: jsdom 31: NEWEST_MODELED_JSDOM is 31.0.1 (branch feat/269-jsdom31-newest, #269)

With parts A to F3c merged (#348 and #349 on 2026-11-26) and the API
parts G1 (#352), G1b (#353) and G2 (#354) after them, so jsdom 31's
interfaces and members are all in the 31 profile (the 2026-11-27
decision),
NEWEST_MODELED_JSDOM moves from 30.1.3 to 31.0.1. The 31 profile was
already chosen for an installed jsdom 31 (window-features.js, version
>= 31); the constant decides the warning for a newer jsdom and the
upstream watch, so jsdom 31.0.x no longer warns, 31.1 and 32 do. README,
docs/stability.md and docs/jsdom-versions.md say 31.0.1; the last lists
what is not yet modeled for 31.

Not yet modeled (decided 2026-11-26, each its own PR later): relative
colors (`rgb(from ...)`); math results clamped to the property's range;
trig functions and `hypot()` simplified when declared (`sin(0)` is
`calc(0)`, `hypot(3px, 4px)` is `calc(5px)`); `abs()` and `sign()` of a
relative length kept as written (jsdom 31 keeps `abs(-1em)`, warpdom
writes `calc(1em)`); math in a number property computed (`opacity:
abs(-0.5)` is `0.5`). Measured on 31.0.1 on 2026-11-28 after
CodeRabbit's #359 review (the F3c list had abs() the wrong way round). Not run for this change: the version corpus
(dom-api-tracer, mode versions) on jsdom 31; the next corpus timing run
covers it.

## 2026-11-27: Vitest: Request takes the window's Blob, File and FormData bodies (branch fix/350-request-bodies, #350)

Reported by an outside user (#350): under warpdom's Vitest environment
a window FormData or Blob given to Request (and to fetch through MSW,
which builds a Request from fetch's arguments) was not one to Node's
fetch: sent as text/plain "[object FormData]", or (jsdom 30 profiles,
whose Blob has no stream()) a TypeError; jsdom 26 passed.

Black box, Vitest 5 with its jsdom environment (jsdom 26 and 30, forks
and vmThreads): the global Request is a subclass of Node's (length 0,
an own @@hasInstance that takes Node's Requests, so a clone is one)
whose constructor converts the window's Blob, File and FormData bodies
to Node's: a Blob or File with its bytes and type; a FormData with its
strings, and its Blob and File entries as Blobs (sent as filename
"blob", the names lost). Response and fetch are Node's: a window Blob
given to them directly fails there too (TypeError, or a FormData that
never resolves).

Decision: the same (vitestRequest, beside vitestURL, one per window and
reset per file as URL is: installClasses); the "blob" filenames
matched. Left as they are: Response and a direct fetch (as jsdom's), and
the enumerability of the Node globals copied into the VM pools' context
(jsdom's are enumerable, warpdom's not; Request among them: follow-up
issue).

Review round 1 (#356, both bots): a function as the init is converted
too, and when the body is converted the init is passed through a Proxy
that gives the converted body and reads every other member from the
init itself (its getters keep it as this: a method read from a WeakMap
keyed by the init; inherited members kept). The body is read once by
the wrapper (Node reads it first anyway); jsdom's environment reads it
four or five times (black box), so getter counts are not matched. The
multipart test ignores the CR LF that Node 22.22 and 24 add at the end.
fetch() itself is left as jsdom's environment leaves it: MSW 3.0.3's
setupServer receives the right multipart and Blob bodies from fetch()
with the fix, as with jsdom (it builds a Request from fetch's arguments),
and timed out on main.
Review round 2 (#356, both bots): the proxy's target is an empty object
and every read but body goes to the init: a frozen init's body (a
non-writable, non-configurable property) cannot read as another value
through a proxy of the init itself (a TypeError before).

Decision (2026-11-28): the conversion stays in `Request`, as in Vitest's
jsdom environment; a window `Blob` or `FormData` passed straight to an
unmocked `fetch`, or to `Response`, is not converted (jsdom does not
either), so warpdom gives the same results as jsdom there. Converting
them too would make tests pass on warpdom that fail on jsdom; an opt-in
later if someone needs it.

## 2026-11-28: Vitest VM pools: the global's enumerable members as with jsdom (branch fix/357-vm-global-enumerable, #357)

Measured black box (Vitest 5, jsdom 30.1.3, Node 22.17.1, vmThreads and
vmForks): every own property of the global, warpdom against Vitest's
jsdom environment. Of the names both have, these differed in
enumerability, and now match:

- Node's host globals the environment copies in: `process`, `global`,
  `Buffer`, `setImmediate`, `clearImmediate`, `structuredClone`,
  `BroadcastChannel`, `MessageChannel`, `MessagePort`, `fetch`, `Request`
  and `Response` are enumerable there (the others, `URL`, `Headers`,
  `AbortController` and the rest, are not). warpdom copied them all as
  non-enumerable (vitest.js `VITEST_VM_ENUMERABLE`).
- The 106 event handler attributes (`onclick`, ...): enumerable
  accessors, as the window's; the global's copies were not.
- On every window (jsdom 20 to 31 with runScripts, cold and after a
  read): the XPath interfaces (`XPathResult`, `XPathExpression`,
  `XPathEvaluator`) are enumerable, `DOMException` and
  `QuotaExceededError` are not (window.js `ENUMERABLE_INTERFACES`,
  window-features.js).

`Object.keys(globalThis)` there: 79 names before, 198 now; jsdom's 216
also list its 19 internal `_` fields. Not changed: warpdom's interface
objects are accessors until first read (jsdom: data properties), and the
VM global has Node's streams, `PerformanceEntry` and friends, `CryptoKey`
and `SubtleCrypto`, which jsdom's lacks. Vitest's VM pools do not load on
Node 24.6 ("module is already linked", with jsdom too), so the list is
Node 22's. `console` stays non-enumerable from jsdom 27: that holds with
runScripts, which the environments use (without it jsdom's is
enumerable).

Bench (bench:load, 7 alternating runs each, medians, Node 22.17.1):
cold load 37.6 -> 38.1 ms, first window 2.78 -> 2.73 ms, next windows
0.241 -> 0.245 ms: noise.

Review round (#360, CodeRabbit; reproduced on jsdom 30.1.2): an
enumerability a test sets on an interface object before its first read
(`Object.defineProperty(window, 'XPathResult', { enumerable: false })`)
or before assigning it is kept, as in jsdom. The first read set the flag
from `ENUMERABLE_INTERFACES` again, and for the other interfaces it
dropped an `enumerable: true` a test set. That was a regression of this
branch, since it was kept before. defineInterface leaves the flag out
again, so the accessor's own flag carries over.

## 2026-11-29: @page: a margin rule only where an item starts (branch fix/358-page-item-start, part of #358)

Black box (jsdom 31.0.1): in an `@page` block an `@` starts a margin rule
only where an item starts: at the block's start, after a `;`, or after a
block. Comments and white space start nothing. An `@` later in an item
belongs to that item: `junk @top-left {}` is a qualified rule, dropped,
and `color: red @top-left {}` is a declaration, dropped. warpdom took
every top-level `@` (cssom.js atRuleStart, every profile). Of 10 probe
shapes, 6 match jsdom 31 now (0 before); with the jsdom 30 profile 1 of
10 (0 before).

Left open (#358):

- Nested style rules in a block, as jsdom 31 reads them:
  `p { color: red; junk { x } top: 1px }` is
  `p { color: red; & junk { } top: 1px; }`, and in `@page` and
  `@font-face` the qualified rule is dropped and the next declaration is
  kept. warpdom drops up to the `;`.
- A stray `)` or `]` among declarations: jsdom also logs "Could not parse
  CSS stylesheet".
- jsdom 30's `@page` keeps declarations around unknown text that
  warpdom's older profiles drop.

## 2026-11-28: comments in at-rule preludes, jsdom 31 profile (branch fix/358-media-comments, part of #358)

Black box, jsdom 31.0.1. jsdom 31 reads an at-rule's prelude as tokens,
so a comment ends the token before it: `@media print/**/and/**/(color)`
is `print and (color)` (warpdom wrote `printand(color)`), and
`and/**/(color)` is `and (color)`, not the function `and(`. Elsewhere a
comment is nothing: `@layer a/**/.b` is `a.b`, `(min-width: 1/**/px)`
is `1px`, `@scope (.a/**/.b)` is `.a.b`.

- Decision: in the 31 profile a prelude's comment becomes a space only
  after an identifier (not a number) when what follows would continue
  it (an identifier character, an escape or `(`)
  (preludeWithoutComments31). No spaces are added anywhere else, so
  selectors and layer names keep their dots. Only the 31 profile
  changes; the older profiles keep jsdom 20 to 28's `printand`.
- That exposes names with whitespace in them. In jsdom 31,
  `@layer a b;`, `@layer a .b;`, `@keyframes a b {}` and
  `@container a b {}` are no rule (also without comments); the 31
  profile now drops them too (a layer name is identifiers joined by
  dots, a keyframes name has no unescaped CSS whitespace, a container
  query after a name is no bare identifier other than `not`).
- Cost: none when the prelude has no `/*` (one `includes`).

Left open (#358):
- `@supports (color:/**/red)`: jsdom 31 keeps a comment inside a
  condition's parentheses; warpdom drops it. Before this branch,
  `@supports (color:/**/red)/**/and/**/(x:y)` dropped the whole rule;
  now it is kept, with the comment removed.
- jsdom 29 and 30 keep prelude comments as written
  (`@media print/**/and/**/(color)`); the 30 profile writes `printand`.
- `@keyframes` names in the 31 profile: jsdom 31 writes a quoted name
  as an identifier (`"a b"` is `a\ b`); warpdom keeps the quotes.
- `@layer a b;` in the 30 profile: jsdom 30 drops it, warpdom keeps it.

Review round on 1a581be (CodeRabbit; reproduced on 31.0.1):
- A run of comments after an identifier was scanned again at each
  comment (`@media a` + 40,000 `/**/`: 11 s). A run is now read at once,
  and where the identifier at the end of the text starts is kept as the
  text grows, so `1/**/1/**/…` is linear too (40,000: 5 to 51 ms).
- A hex escape ends at one whitespace that belongs to it: `@layer \61 b;`
  and `@keyframes \61 b {}` are the name `ab` in jsdom 31, and were
  dropped here; they are kept now. jsdom writes such a name unescaped
  (`ab`); warpdom writes it as given: the name-writing gap above.

## 2026-11-28: U+00A0 and non-ASCII names in at-rule preludes, jsdom 31 profile (branch fix/358-nbsp-preludes, part of #358)

Black box, jsdom 31.0.1. jsdom 31 trims only CSS whitespace from a
prelude's parts. Its identifiers may hold any non-ASCII character,
U+00A0 included, so `print\u00a0` is the media type `print\u00a0`,
`@layer x\u00a0` is the name `x\u00a0`, and `:first\u00a0` is no
pseudo-page (that rule is dropped). warpdom trimmed with
`String.prototype.trim`, which also removes U+00A0, and its media type,
page, counter-style and @import layer names were ASCII only (`@media é`
was `not all`, `@page é` and `@counter-style é` were dropped).

- Decision: the 31 profile uses cssTrim and identifier patterns with
  U+0080 and above in MediaList (mediaText, appendMedium, deleteMedium),
  the media query reader (conditions31.js IDENT), @layer statements,
  @import's parts, @page selectors (the sheet's and selectorText's) and
  @counter-style names. The older profiles are unchanged.
- No hot path is involved; these run once per rule or per setter call.

Still open in #358: escaped url names at the sheet splitter.

Review round on 8ae5ef5 (Copilot; reproduced on 31.0.1):
- The cascade's layer lookup (cascade.js layerNamed) still trimmed each
  name part with `String.prototype.trim`, so `x\u00a0` and `x` were one
  layer, and `@layer x\u00a0, y; @layer y {…} @layer x {…}` let y win
  where jsdom 31 lets x. It trims CSS whitespace only now. The older
  profiles' names arrive trimmed already, so they are unchanged.
- CodeRabbit (e6fa471): deleteMedium with U+00A0 added to the parity
  test.
- CodeRabbit (0e33ce7; reproduced on 31.0.1, on main too): a trim took
  the space of an escape (`x\ `) off a layer name, so
  `@layer x\ , y; … @layer x\20 {…}` named two layers where jsdom 31
  names one. The 31 profile's cssTrim (cssom.js) and the cascade's
  layer lookup now keep a whitespace after an odd run of backslashes
  (css-values.js trimUnescaped). Left for #358: jsdom 31 writes such
  names as given in `@media x\  {}`, `@page x\  {}` and
  `@keyframes x\  {}`, where warpdom writes `x`, drops the rule, or
  escapes the backslash.
- The CI timing flake in css-profiles ("a long list of zeros written
  otherwise is checked quickly", 402 ms on Node 22.22) is in the
  jsdom 27 to 29 profile, which this branch does not touch.

## 2026-11-29: escaped url names, jsdom 31 profile (branch fix/358-escaped-url, last item of #358)

Black box, jsdom 31.0.1. jsdom 31's tokenizer reads a url name written
with escapes (`u\72l(`, `U\52L(`, `\75rl(`, `\75\72\6c(`) as `url(`. In a
sheet, an unquoted one is one token, so `p { --x: u\72l(a[b.png) } q {}`
is two rules. In a value it is a url: `background: u\72l(a{b.png)` is
`url("a{b.png")`. A custom property keeps it as written, and
`xu\72l(` is no url. jsdom 30 reads only a literal `url(`, and the
older profiles are unchanged.

- Rule splitting (cssom.js skipToken, preludeEnd and blockEnd, called
  with css31 from parseRules): urlTokenEnd takes `escapedName`. At a
  `(`, it reads back at most 27 characters (three escapes of 9: six
  hex digits, a backslash and CR LF), and
  only when one of them is a backslash (css-values.js escapedUrlStart).
- Values (parse31.js tokenText): a url token whose name has an escape
  is written `url(` plus its contents. The grammars that look for
  `url(` then see one.
- `@import` and `@namespace` (urlNamesRead): an escaped url name is
  read as url, including with a quoted argument (`u\72l("x.css")`).
  `@import`'s quoted href now has its escapes read
  (`"a\62.css"` is `ab.css`), as in jsdom 31.
- Cost: a 3,000-rule sheet with five functions per rule, 7 interleaved
  runs of 15 parses each, medians of the run medians: 253.75 ms on main,
  255.97 ms here (+0.9%, noise; Node 22.17.1). Long runs of escapes and
  parentheses are linear (20,000: 3 to 4 ms).
- Review (#365): the 128-deep guard (tooDeep), the @page margin-rule
  scanner and the prelude comment pass (so `@import u\72l(a/*x*/b.css)`
  keeps its comment, as jsdom 31) read escaped url names too.
- Review (#365, Copilot): in the 31 profile, an escaped `)` or quote no
  longer ends an `@import` or `@namespace` url (`url(a\)b.css)` is
  `a)b.css`, also with a literal `url(`), `@namespace`'s url and string
  have their escapes read, and white space inside an unquoted url drops
  the rule, as jsdom 31 does. Still open (#366): jsdom 31 reads
  `@import url("a.css"x)` as `a.css`; warpdom drops it.
- Review (#365): an unquoted url takes a hex escape ended by white space
  (`url(a\62 .css)` is `ab.css`). The escape pattern (ESCAPE31, also
  in @layer names since #363) now has one reading per run of escapes
  (six hex digits, or one to five not followed by another), so a
  malformed url or layer name with many escapes no longer backtracks
  exponentially (40 escapes: over 20 s before, under 2 ms now; 10,000:
  3 ms).

## 2026-11-29: at-rule names, jsdom 31 profile (branch fix/366-at-rule-names, part of #366)

jsdom 31 reads at-rule names as identifiers or strings and writes them
back as identifiers (black box, 31.0.1). The 31 profile now does the same
(test/at-rule-names31.test.js):

- `@keyframes`: `"a b"` is the name `a b`, written `a\ b`; `\61 b` is
  `ab`. A string that is a CSS-wide keyword, `default` or `none` stays a
  string. As an identifier, any of those words drops the rule, and so do
  `""` and a name that is not an identifier (`1a`, `-`).
- `@layer`: each part is read and written as an identifier (`\61 b` is
  `ab`, `a\2e b` is `a\.b`). A part that is `initial`, `inherit`,
  `unset`, `revert` or `revert-layer` drops the rule; the check is
  case-sensitive, so `INITIAL` is a layer, as in jsdom 31. A part that is
  not an identifier, or an empty name in a list, drops it too. `a\,b` is
  one name.
- `@media` types are written as identifiers (`x\ `, `\31 a`, `a\,b`), and
  `--` is an identifier there.
- `@page` names and pseudo-classes take escapes (`\61 b:\66 irst` is
  `ab:first`), in a sheet and through selectorText.
- An anonymous `@layer` block is written `@layer {` from jsdom 27.1.0 (all
  profiles from 27.1; jsdom 26 has two spaces, kept).
- escapeIdentifier moved to css-values.js (conditions31.js uses it, and
  css.js imports conditions31.js); css.js re-exports it.
- Cost: a 3,000-rule sheet of @media, @layer, @keyframes and @page rules,
  parsed and every cssText read, 7 interleaved runs, medians: 16.28 ms on
  main, 16.36 ms here (+0.5%, noise; Node 22.17.1).
- Review: each `@page` pseudo-class is read on its own, so `:first\:left`
  is one unknown pseudo-class and drops the rule (jsdom 31 drops it and a
  selectorText set to it does nothing); a backslash and a CR LF in a
  quoted keyframes name are one continuation (`"a\<CR LF>b"` is `ab`).
- Review: a backslash before a LF, CR or FF is no escape in an identifier
  (CSS Syntax), so `@page`, `@layer`, `@keyframes`, `@import url()` and
  `@namespace url()` with one are dropped and `@media` is `not all`, as in
  jsdom 31; a set selectorText or mediaText with one is ignored or `not
  all`.

Still open in #366: comments inside `@supports` conditions (jsdom keeps
them in a supported declaration and removes them elsewhere without a
space: `(foo/**/bar)` is `(foobar)`), the jsdom 29/30 items, and
`@import url("a.css"x)`.

## 2026-11-29: comments and white space in @supports conditions, jsdom 31 profile (branch fix/366-supports-comments, part of #366)

Measured black box against jsdom 31.0.1; tests in
`test/supports-comments31.test.js`.

- A supported declaration is written as it is, with its comments and white
  space (`(color:/**/red)`, `(color: red /**/ )`, `(--x:a/**/b)`); its
  strings as jsdom writes strings (a tab is `\9 `), except in a custom
  property, kept entirely as written.
- Anything else is written from its tokens: comments dropped with no space
  (`(foo/**/bar)` is `(foobar)`, `func(a/**/b)` is `func(ab)`), white space
  runs as one space, none just inside the parentheses (`(x:   y)` is
  `(x: y)`, `func( a )` is `func(a)`), an unquoted url as `url(text)`
  (`URL( a/**/b )` is `url(a/**/b)`).
- A supported `selector()` is written as a style rule's selector
  (`selector(a>b)` is `selector(a > b)`).
- Read: a comment inside an unquoted url is part of the url, so
  `(background:url(a/**/b))` holds (it did not); a comment in `selector()`
  ends a token, so `selector(a/**/b)` is two type selectors and does not
  hold (it did).
- The condition is read from the rule's text as written (`record.raw`),
  with comments blanked to spaces of the same length so the written text
  can be cut at the same offsets.
- Cost: writing the condition checks which declarations are supported, so
  conditionText is written on first read (cssText or conditionText), not
  when the sheet is parsed. A sheet of 3,000 `@supports` rules, 5
  interleaved runs, medians (Node 22.23.3), after the review rounds: parsed only, 7.67 ms on main and 7.97 ms here (+4%, near noise); parsed and every cssText read, 9.16 ms and 11.66 ms (+27%: the support checks jsdom's output needs). Names are read whole in the bracket scans only where the text has `url(` or a backslash; reading them everywhere cost +5% on parsing. Reading the text of every `@supports` rule is rare in
  tests.
- Review: an unquoted url is one token where brackets are counted, so
  `url(a]b)` and `url(a/*[*/b)` close and open nothing (in `@supports`, in
  `CSS.supports()` values and in media queries, where `@media
  (x:url(a]b))` was `not all`); `#url(` and `1url(` are a block after a
  hash and a dimension, not a url; no white space just inside a block in
  text written from tokens (`a( b )` is `a(b)`, `[ a ]` is `[a]`).
- Review: in text written from tokens a name is written as it reads
  (`a\31 ` is `a1`, `a\ ` keeps its escaped space, which trimming no
  longer takes), and an escaped url name (`u\72l(`) is a url, also where
  brackets are counted.
- Review: those scans read each name from its start, so `foo\ url(` is a
  function named `foo url`, not a url, and `(--x:foo\ url(a]b))` is
  dropped; `CSS.supports()` with one argument closes nothing for a `[` in
  a url (`(--x:url(a[b))` holds), and closes a url left open at the end.
  An unquoted url in text written from tokens is written from what it
  reads, escaped as jsdom writes it: `\`, a quote, a parenthesis and a
  space with a backslash (`url(a\ )` keeps its space, it lost it), a
  control character as a hex escape (`a\9 `), the rest decoded (`a\62 c`
  is `abc`). A bad url (`url(a b)`, a control character, an escaped line
  break) drops the rule, and `CSS.supports('--x', 'url(a b)')` is false.
- Review: a `/*` inside an unquoted url is the url's where parentheses
  are matched too, so `@supports (color:red) and (background:url(/*))` is
  kept and `CSS.supports('(--x:url(/*))')` is true (both were wrong on
  main).
- Review: where strings are rewritten, a name is read whole, so a `/*` in
  an unquoted url starts no comment (`(x:url(/*) "a<tab>b")` writes the
  tab `\9 `). A supported custom property is kept entirely as written,
  its strings too (`(--x:"a<tab>b")` keeps the tab; `(color:"a<tab>b")`
  writes `\9 `); its name is read with its escapes (`\2d -x` is `--x`).
  A NUL is looked for in each url only, in the pass that finds its `)`
  (it was searched for in the rest of the condition per url, quadratic:
  `CSS.supports()` on 8,000 urls, 67 to 198 ms in 3 runs before, 14 to
  25 ms after; 2,000, 4,000 and 8,000 urls now scale about linearly).
- Review: a CR LF after a hex escape in a name is one white space, the
  name's (`u\72<CR><LF>l(` is a url, `a\31<CR><LF>;b` is written `a1;b`);
  in a custom property's value a closer must match the last opener
  (`CSS.supports('--x', '(a]')`, `'f(]'` and `'[a)'` are false, as in
  jsdom; true on main).

Still open in #366: in text written from tokens, jsdom writes `1E3` as
`1000` and `1URL(` as `1url(` (warpdom keeps both as written); media queries write general enclosed text from its tokens too (`(x:URL( a ))` is `(x:url(a))`, `(x:a\31 )` is `(x:a1)`; warpdom collapses white space only, and `a\31 ` loses its space; `@media (x:url(/*))` is `not all`, jsdom keeps it), the jsdom 29/30
items, `@import url("a.css"x)`, and a closer that matches no opener in
an `@supports` custom property at sheet level (`@supports (--x:(a])`):
jsdom fails the whole sheet with a parse error, warpdom drops the rule
only, and keeps `(--x:[(]))`.

## 2026-11-30: general enclosed media text and numbers from tokens, jsdom 31 profile (branch fix/366-media-enclosed, part of #366)

Black box, jsdom 31.0.1. Text in a media query that is no media feature
(general enclosed: `(x:a b)`, `foo(a)`) is written from its tokens, as
`@supports` conditions that are no supported declaration are (#368):
comments dropped (`(x:a/**/b)` is `(x:ab)`), white space runs as one
space and none just inside brackets (`(x:a ( b ))` is `(x:a (b))`),
names from what they read (`(x:\41 B)` is `(x:AB)`, `f\6f o(a)` is
`foo(a)`), urls as url tokens (`(x:URL( a ))` is `(x:url(a))`), and a
`/*` inside an unquoted url no comment (`(x:url(/*))` was `not all`). A
bad url (`(x:url(a b))`) makes the query `not all`. Numbers, here and in
`@supports` text written from tokens, are JavaScript numbers of six
significant digits (`1E3` is `1000`, `1.50` is `1.5`, `+1` is `1`, `-0`
is `0`, `1e21` is `1e+21`, `1e400` is `Infinity`, `2147483648` is
`2147480000`), and a unit is lowercased (`1PX` is `1px`, `1URL(a)` is
`1url(a)`); a hash's name stays (`#1E3`).

- Done: media queries are read with their comments blanked (the same
  offsets, url-aware), and general enclosed text is written with
  `tokenText` from the query as written; an `@media` rule's and an
  `@import`'s media come from the rule's text with its comments (an
  `@import`'s when the url, layer and supports() read the same way
  without them). Container queries keep their text as written (as
  before). `tokenText` writes number, percentage and dimension tokens.
- Cost (3,000 `@media` rules, 2 of every 10 queries general enclosed, 5
  interleaved runs, medians, Node 22.23.3, after the review): parsed
  only, 11.45 ms on main and 12.24 ms here (+7%); parsed and every
  cssText read, 12.33 ms and 12.91 ms (+5%). The cost is writing general enclosed text from its
  tokens, which jsdom's output needs; with no general enclosed query the
  two are within noise (10.69 and 10.78 ms). `@supports` (the #368
  bench): within noise. Names without a backslash skip decoding and
  escaping (the first version cost +9%), and enclosed text is written
  only for a group that is no media feature (+24% before).
- Review: a comment ends a token in a media feature, so one inside its
  value makes general enclosed text that matches nothing, as jsdom 31's
  `CSSMediaRule.matches` shows: `(min-width: 1/**/px)` is written
  `(min-width: 1px)` and does not match (main read it as `1px` and
  matched), `(min-width:1/**/00px)` is `(min-width:10px)`,
  `(orient\61 /**/tion: landscape)` does not match; one between tokens
  (`(min-width:/**/1px)`) leaves a feature. A first fix read comments
  out of features (`1/**/px` as `1px`), which matched where jsdom does
  not; replaced. Strings in token text are written at their token, so a
  quote decoded in a hash's name starts none (`#1\"ab` is `#1"ab`). A
  hash whose name is no identifier is written as its name reads
  (`#1\31 1E3` is `#111E3`, `#1\.a` is `#1.a`). An `@import`'s media
  start after the url, layer and supports() that the prelude read
  without comments has, found in its comment-blanked text
  (`layer(a/**/.b) (x:a/**/b)` and `(x:a/**/b u\72l(c))` are `(x:ab)`
  and `(x:ab url(c))`). A prelude of only comments (`@media /**/`) has no
  medium, as one of white space (it was `not all`).
- Review: a media list is split after its escaped url names are read
  (urlNamesRead), so a `/*` in `u\72l(/*)` is no comment:
  `(x:u\72l(/*)), screen` is two media, in `@media`, `@import` and
  `mediaText` (it was one `not all`). An unquoted url at the top of a
  query is a url token, no function: `url(a)`, `u\72l(a)` and `URL(a)`
  are `not all`, `url("a")` stays (main kept `url(a)` too).
- Review: a `url(` function whose argument is a string is written in
  lowercase, however its name is written (`URL("a")`, `Url( "a" )` and
  `U\52 L("a")` are `url("a")` in jsdom 31; the setter and
  `appendMedium` kept `URL("a")`). Other function names stay as written
  (`FOO(a)`).

Still open in #366 after this: the jsdom 29/30 items;
`@import url("a.css"x)`; and the `@supports (--x:(a])` sheet-level parse
error.

## 2026-11-30: container query text as written, jsdom 31 profile (branch fix/366-container-written, part of #366)

Black box, jsdom 31.0.1. A container query's general enclosed text is
kept as written, comments and white space included: `(x:a/**/b)`,
`( x:a )`, `(x:a\31 )` and `foo( a/**/b )` stay (warpdom wrote
`(x:a b)`, `(x:a)`, `(x:a\31)` and `foo(a b)`). Comments elsewhere
separate tokens as before (`a/**/(x:a)` is `a (x:a)`, `(width/**/>/**/1px)`
is `(width > 1px)`, `style(--x:/**/a)` is `style(--x: a)`). A bad url
(`(x:url(a b))`) drops the rule; `(x:url(/*))` is kept (it was dropped).
As in a media query (#369 review), a comment in a feature's value ends a
token, so `(min-width: 1/**/px)` is no length but general enclosed text,
here kept as written.

- Done: an `@container` rule's prelude comes from the rule's text with
  its comments (withComments31, also for `@media`: the prelude as read
  when the text has no comment), split and read with its comments
  blanked (the same offsets); `styleQueries31` writes each `style()` in
  both, and `serializeMedium31` takes general enclosed text from the
  text as written.
- Cost (3,000 `@container` rules, 1 of every 8 preludes with comments,
  5 interleaved runs, medians, Node 22.23.3, against #369's head):
  parsed only, 11.78 ms and 12.45 ms (+6%); parsed and every cssText
  read, 12.65 ms and 13.40 ms (+6%). The cost is in the preludes with
  comments, read from the rule's text as jsdom's output needs; with no
  comments the two are within noise (11.57 and 11.72 ms). The `@media`
  bench from #369: within noise (11.82 and 11.60 ms), as the rule's text
  is now read only when it has a comment.

## 2026-11-30: @layer rules and comments after an at-keyword before jsdom 31 (branch fix/366-layer-before31, part of #366)

Black box, jsdom 20.0.3 to 30.1.2 (one release of each major).

- **Layer statements before 27.1 (the cssom-shaped profiles):** none.
  `@layer a;` and `@layer theme, base, components, utilities;` (as
  Tailwind v4 writes) are no rule; warpdom kept them. A block is kept as
  written, as before.
- **Layer names from 27.1 to 30:** a name is identifiers joined by dots.
  `@layer 1a;`, `a b`, `a . b`, `"a"`, `a\ b` and `@layer a b {}` are no
  rule, nor is `@layer a, b {}`. warpdom kept all of them.
  - 27.1 and 28 (@acemir/cssom): comments are gone first (`a/**/b` is
    `ab`), names are ASCII, and an empty item drops the rule (`a,;`).
  - 29 and 30 (jsdom's own CSSOM): a comment after the first name drops
    the rule, names may be non-ASCII or start with `--`, and empty items
    are left out (`a,,b` is `a, b`).
- **A comment after an at-keyword, 27.1 to 30:** it ends the keyword, as
  in 31. `@media/**/print`, `@supports/**/(...)`, `@keyframes/**/a` and
  `@font-face/**/{}` are read (warpdom dropped them), and `@med/**/ia` is
  no rule.
- Review (#371): a block's prelude has no comma in 29 and 30 either:
  `@layer a, {}` and `@layer , {}` are no rule (empty items are left out
  only in a statement).
- Done: `createRule` reads the at-keyword from the rule's text in those
  profiles when it has a comment; `layerNamesBefore31` reads layer names
  per profile.
- Cost: none on hot paths. A rule's text is read again only when it has
  a comment, and layer preludes are rare.

Not modeled:
- In 20 to 26, a layer statement followed by a style rule becomes part of
  it. `@layer a; q {}` is one style rule with the selector `@layer a; q`
  (20 to 23), or a layer block named `a; q` (26). Neither matches
  anything; warpdom drops the statement.
- In 27.1 and 28, a dropped layer block or an at-rule whose keyword a
  comment ends keeps the rules inside it.
- In 20 to 26, at-keywords are read as prefixes after comments are gone:
  `@mediaprint` and `@media/**/print` are `@media print`, `@layera` is
  `@layera`.
- In 29 and 30, comments in other preludes are kept as written
  (`@media print/**/`). This is a separate #366 item.

## 2026-11-30: comments in at-rule preludes, jsdom 29 and 30 profiles (branch fix/366-prelude-comments-30, part of #366)

Black box, jsdom 29.1.1 and 30.1.2.

- **Comments kept as written:** jsdom 29 and 30 keep comments in the
  preludes of `@media`, `@supports`, `@container` and `@keyframes`; those
  before the first token are left out. warpdom removed them.
  - `@media print/**/and/**/(color)` is `print/**/and/**/(color)`.
  - `@supports (color:/**/red)` is kept as written.
  - `@keyframes a/**/b` is named `a/**/b`.
  - `@container a/**/(x)` is `a /**/(x)`, its name and query one space
    apart.
- **`@scope`:** a comment is a space, so `(.a)/**/to/**/(.b)` is
  `(.a) to (.b)` (warpdom wrote `(.a)to(.b)`).
- **Media with comments:** a medium is validated with its comments read
  as spaces (`foo/**/bar` and `print/**/and` are `not all`). A valid one
  is written lowercased with its comments (`PRINT/**/` is `print/**/`)
  and matches nothing: `getComputedStyle` and `CSSMediaRule.matches`
  agree with jsdom (warpdom matched `screen/**/`). The same applies to
  the `mediaText` setter (`foo/**/bar` is `not all`, `PRINT/* X */` is
  `print/* x */`).
- **`@container`:** a query of only comments is none, so
  `@container a/**/` is no rule.
- **`@supports` matching:** a condition is evaluated with its comments
  read as spaces. `(color:/**/red)` and `(font-family: a /* ) */)` hold,
  while `(co/**/lor:red)` and `(color:re/**/d)` do not, as in jsdom's
  `matches`.
- Done: `createRule` takes these preludes from the rule's text in the 29
  and 30 profiles (`COMMENTS_KEPT30`); `normalizeMedium` validates a
  medium with comments read as spaces; `containerParts` writes a name and
  a commented query one space apart.
- Cost: none on hot paths; a rule's text is read again only when it has a
  comment.

Found, not modeled here (#372): jsdom 29 and 30 validate `@page`,
`@counter-style`, `@container` and `@keyframes` preludes differently from
warpdom even without comments (`@page a:foo` kept, `@counter-style none`
written `"none"`, `@container a {}` dropped), and keep `@page` and
`@counter-style` preludes with comments as written, unvalidated.

## 2026-11-30: url() modifiers in @import and @namespace, jsdom 31 profile (branch fix/366-import-url-modifiers, part of #366)

Black box, jsdom 31.0.1. After a `url()`'s string, jsdom 31 reads
identifiers and functions and leaves them out (CSS Values:
`url( <string> <url-modifier>* )`): `@import url("a.css"x) print` is
`@import url("a.css") print`, as are `url("a.css" x y(z))` and
`url("a.css"x(url(b)))`; `@namespace p url("a"x)` is `p url("a")`.
warpdom (31 profile) dropped these rules. Anything else after the string
(a number, a string, a block, `#x`, `url(b)`, a delimiter) still drops
the rule. `url(` in any case is a url: `@import URL(a.css)` and
`@namespace URL("a")` were dropped too (also without modifiers).

- Done: `withoutUrlModifiers31` (cssom.js) leaves the modifiers out
  before the `@import` and `@namespace` patterns read the prelude; a
  function's arguments are balanced tokens, each closer matching the
  last opener (`x([)` reads no modifier). The patterns take `url(` in
  any case.
- Review: an unquoted url in a modifier's arguments is one token, its
  brackets none (`x(url(b[))` is a modifier, as in jsdom 31; it dropped
  the rule).
- Cost: none on hot paths; only `@import` and `@namespace` preludes are
  read, with one regular expression test when there are no modifiers.

Still open in #366: an `@import` whose media start with a stray closer
(`@import url("a.css") ) print;`, `... ];`) is dropped by jsdom 31,
while warpdom keeps it with the media `not all` (main too; `print )` is
`not all` in both); a modifier function whose closer matches no opener
(`url("a.css"x(]))`) fails the whole sheet in jsdom 31, as the
`@supports (--x:(a])` case does.

## 2026-11-30: @import media starting with a stray closer, jsdom 31 profile (branch fix/366-import-stray-closer, part of #366)

Black box, jsdom 31.0.1. When the first token after an `@import`'s url,
`layer` and `supports()` is a `)`, `]` or `}`, jsdom drops the rule
(`@import "a.css" ) print`, `@import "a.css" layer(x)) print`, also after
a comment). A closer later in the list makes only that query `not all`
(`print )`, `,)`), and an escaped `\)` is no closer. warpdom kept the rule
with `not all`.

- Done: `importParts` returns no parts in the jsdom 31 profile when the
  media starts with a closer (`STRAY_CLOSER`).
- Tests: `test/import-stray-closer31.test.js`, values measured from jsdom
  (it logs a parse error for each, so no parity test).
- Cost: one anchored regular expression test per `@import`.

## 2026-11-30: closers in rule preludes, jsdom 31 profile (branch fix/366-prelude-closers31, part of #366)

Black box, jsdom 31.0.1. In a rule's prelude, a `(`, `[` or `{` is
closed only by its own closer, as CSS Syntax reads it; another closer is
a token. A block left open takes in the rest of the sheet, so the rule
and every rule after it are gone: `q {} p x(] { } s {}` is `q { }` only,
as are `p[a) { }`, `p x({)} { }`, `@media (a] {...}`, `@import "a" x(];`
and `@layer a(];`. warpdom paired any closer with any opener and read
the rules after it. `p x(]) { }` and `@media (a]) {...}` still end where
they did.

- Done: `preludeEnd31`, used by `parseRules` in the jsdom 31 profile, keeps
  the closers it waits for, innermost last; other profiles keep
  `preludeEnd`.
- Tests: `test/prelude-closers31.test.js`, values measured from jsdom (it
  logs a parse error for most, so no parity test).
- Cost: jsdom 31 sheet parse with 10,000 rules whose selectors and media
  have `(` and `[` (5 interleaved runs, medians, Node 22): main 28.03 ms,
  branch 28.21 ms, within noise.

Found, not modeled here: jsdom 29 and 30 differ from warpdom for the same
sheets in another way (an at-rule with no block at the end of a sheet is
kept with an empty block: `@media print` is `@media print { }`), and 28
drops only the rule itself (#375).

## 2026-12-01: @import with supports() before layer, jsdom 31 profile (branch fix/366-import-supports-layer, part of #366)

Black box, jsdom 31.0.1. jsdom reads an `@import` layer written after
`supports()` too, and writes it first: `@import "a.css" supports(x:y)
layer(a) print` is `@import url("a.css") layer(a) supports(x:y) print`
(the `layer` keyword the same). Only one layer is read: a second
`layer()` is media. warpdom read the layer only before `supports()`, so
it became media (`not all`).

- Done: `importLayer` reads the layer; `importParts` reads it again after
  `supports()` in the jsdom 31 profile when there was none before.
- Tests: `test/import-supports-layer31.test.js` (parity, and values
  measured from jsdom where it logs a parse error).
- Not here: jsdom 26 to 30 read this order in other ways (listed on #366).

## 2026-12-01: deleteMedium() by version, and vendor-prefixed @keyframes (branch fix/378-deletemedium-prefixed-keyframes, items 1 and 2 of #378)

Black box, jsdom 20.0.3 to 31.0.1.

- `MediaList.deleteMedium()`: before 29, it removes the first medium
  written exactly as given (`PRINT` and ` print` remove nothing from
  `print`) and never throws. 29 and 30 remove the first medium that is the
  same query, and throw `NotFoundError` when there is none. 31 removes
  every one, and throws except for an empty medium. warpdom removed every
  match and threw in all profiles.
- `@-o-keyframes` rules are dropped by jsdom 29 and 30; 31 drops
  `@-moz-keyframes` too (`insertRule()` throws `SyntaxError`). Before 29
  all three prefixes are kept, written with their prefix as given: that is
  part of the documented keyframes `cssText` difference before 29 (#208),
  now noted in docs/differences.md, not modeled.
- Tests: `test/keyframes-prefixed-delete-medium.test.js`, parity with
  jsdom 20, 22, 24, 27, 28, 29 and 31.
- Left in #378: jsdom 31's `style()` values in container queries (item 3).

## 2026-12-01: closers and missing blocks in rule preludes, jsdom 29 and 30 profiles (branch fix/375-closers-28-30, #375)

Black box, jsdom 29.1.1 and 30.1.3.
- A `(` or `[` in a prelude is closed only by its own closer, as in 31
  (#376), so one left open takes in the rest of the sheet:
  `p x(] { } q {}` has no rules.
- A block at-rule with no block, at the end of the sheet or before a `;`,
  has an empty one: `@media print;` is `@media print { }`, and so is
  `q {} @media print` at the end. This applies to `@media`, `@supports`,
  `@container`, `@scope`, `@font-face`, `@page`, `@counter-style` and
  `@keyframes` (also `-webkit-` and `-moz-`), in `insertRule` too.
  `@starting-style` and unknown at-rules are still dropped.

- Done:
  - `parseRules` reads preludes with `preludeEnd31` when blocks are
    matched by kind (`nested`, jsdom 29 and later).
  - `createRule` gives the rules in `BLOCK_AT30` an empty body in the
    29/30 profiles.
  - `preludeEnd31` now reads char codes and calls `skipToken` only where
    a token can start.
- Tests: `test/prelude-closers30.test.js` (parity, and values measured
  from jsdom where it logs a parse error).
- Cost: sheet parse with 10,000 rules, 5 interleaved runs, medians,
  Node 22. jsdom 30 profile: main 11.53 ms, branch 11.50 ms. jsdom 31
  profile: main 30.48 ms, branch 30.51 ms. Both within noise. (Before
  the char-code rewrite, the 30 profile was 4% slower: 11.80 ms.)

Not here:
- jsdom 27.1 and 28 validate style rule selectors in a sheet much more
  than warpdom: `p x(a)`, `p "a"`, `p ]` and `p[a="]"]` are dropped
  (#380).
- In every jsdom version, a `;` does not end a style rule's prelude:
  `q {} p ; s {}` is `q { }, p ; s { }` (26, 29, 30) or `q { }` (31).
  warpdom reads `s { }` (#381).

## 2026-12-01: at-rule preludes jsdom 29 and 30 take as written (branch fix/372-prelude-validation-30, #372)

Black box, jsdom 29.1.1 and 30.1.3 (the same everywhere checked).

- `@page`: the prelude is the `selectorText`, as written and trimmed,
  comments and case kept, not checked (`@page ! {}` is kept). warpdom
  checked it as page selectors.
- `@counter-style`: any prelude is the name, as written (comments too,
  escapes not read). `cssText` writes it as `CSS.escape()` writes it
  (`1a` is `\31 a`), or as a string where it is `none`, `decimal`, `disc`,
  `square`, `circle`, `disclosure-open`, `disclosure-closed`, `default` or
  a CSS-wide keyword, in any case. An empty block is `{  }`, also in 27.1
  and 28 (whose names are not modeled here).
- `@container`: a name with no query is no rule; a name and its query are
  written one space apart; `none` is no name.
- An empty `@font-face` is `@font-face {  }`; an unnamed `@keyframes` is
  `@keyframes  {`, before 31 (27.1 and 28 too).
- A media query whose `(` or `[` is closed by the other closer is
  `not all` (`@media (a]), print` is `not all, print`), also through
  `mediaText` and `appendMedium()`.
- Tests: `test/prelude-validation30.test.js` (fails on main: 8 of 8).

Found, not modeled: jsdom 27.1 and 28 keep `@counter-style` names that
warpdom drops (`1a`, `none`, as written) and write its descriptors without
the last semicolon (`{ system: cyclic }`).

## 2026-12-01: style rule selectors, jsdom 27.1 to 28 profiles (branch fix/380-selector-validation-27-28, #380)

Black box, jsdom 27.4.0 and 28.1.0. In a sheet and in `insertRule()`,
jsdom checks a style rule's selector and drops the rule (insertRule
throws `SyntaxError`) for one it does not take; it also rewrites parts of
the ones it keeps. warpdom's profiles kept the selector as written.

- Rewritten: list items trimmed, empty ones dropped, joined with `, `
  (`p,,q` is `p, q`; also in `:is()`, `:where()`, `:not()` and `:has()`);
  comments removed; line breaks read as spaces; type, class and id names
  with their escapes read and written as `CSS.escape()` writes them
  (`#1a` is `#\31 a`, `.a\31 b` is `.a1b`); attribute values quoted
  (`[a=b i]` is `[a="b" i]`). Quirks kept: the name of a pseudo-class
  takes in a later colon, so `p:hover:is(a,b)` stays as written; `[ a=b]`
  and `[a|b=c]` stay as written; the space after an escape is dropped
  before `:`, `.` and `#`.
- Dropped: `!`, `@`, strings and stray closers outside brackets, two
  combinators in a row, `||`, an empty `#` or `.` alone, an empty or
  invalid `:is()`-like list, a bad attribute value or flag, a namespace
  prefix the sheet does not declare (`insertRule()` sees none), and a
  selector that is only escapes.
- The `selectorText` setter keeps any text that is not blank, trimmed.
- Done: `src/selector28.js` (`ruleSelector28`), used by `createRule` and
  the setter in the profiles with `ACEMIR_RULES`.
- Tests: `test/selectors28.test.js`, parity with jsdom 27.4.0 and 28.1.0
  over about 200 selectors (jsdom's "Could not parse CSS stylesheet" logs
  are left out).
- Cost (5 interleaved runs, medians, Node 22, jsdom 28 profile): three real
  style sheets (reveal.js and a theme, 692 rules) main 4.82 ms, branch
  4.97 ms (+3%); 10,000 synthetic rules whose selectors all need the slow
  path (`.a1 > p:is(.b, [c="d"])`) 12.01 ms vs 18.30 ms. Plain selectors
  (no escapes, no digit first, no brackets but `[a="b"]`) skip the parser
  through one regular expression, and results are cached by text (1,000
  entries); the synthetic case has a different selector in every rule,
  which neither helps. Reason kept: the check is what jsdom does, only in
  these two profiles; the 29 to 31 profiles are unchanged (30: 12.4 ms on
  both).

Found, not modeled: in a sheet, a selector that is only an escape takes in
the next rule's selector (`\70 { } z {}` is the rule `pz { }`); a `(` or
`[` left open in a selector drops only its rule (`[a { } z {}` keeps `z`,
where warpdom keeps no rule), and `p} { } z {}` has the rules `p` and `z`;
two spaces after an escape (`\70  b`) are read as one name (`pb`).

## 2026-12-01: container style() values, jsdom 31 profile (branch fix/378-container-style-values, item 3 of #378)

Black box, jsdom 31.0.1. In a container `style()` query, jsdom writes a
property of the standard as a style rule reads it: the name in
lowercase, the value as `getPropertyValue()` gives it (`style(color:RED)`
is `style(color: red)`, `calc(1px  +  2px)` is `calc(3px)`, `#FFF` is
`rgb(255, 255, 255)`), `!important` one space after it. A query that is
no valid declaration (`style(x:y)`, `style(width:10)`, `style(color:red;)`,
`style(  )`) is written exactly as given, with no space added. A custom
property keeps its value, with `!important` one space after it
(`--x:A!important` is `--x: A !important`). warpdom kept every value as
written and always wrote `name: value`.

- Done: `declaredOne` (css.js) reads one declaration with the profile's
  `CSSStyleProperties`; `styleQueries31` uses it.
- Tests: `test/container-style31.test.js` (parity, sheet and insertRule).
- A value with a comment is read only where it is also valid without
  the comment: jsdom keeps `style(width: calc(1px/**/+ 2px))`, while
  warpdom's `calc()` reads that comment as whitespace (a known gap, also
  in style rules).
- Not modeled: a shorthand's value, which jsdom writes in a form of its
  own (`margin: 1px 1px` stays, `transition: all 1s` is `1s all`);
  warpdom keeps it as written (docs/differences.md).
- Cost: only container rules with `style()` read a declaration; no hot
  path.

## 2026-12-02: a ; in a style rule's prelude, all profiles (branch fix/381-semicolon-prelude, #381)

Black box, jsdom 20.0.3 to 31.0.1. As in CSS Syntax, only `{` ends a
qualified rule's prelude: a `;` is part of the selector (`p ;a { }` is one
rule, `q {} ; p {}` has the selector `; p`). jsdom 20 to 26 and 29 to 30
keep the rule as written (20 to 26 leave out the whitespace right after
a leading `;`: `;  p` is `;p`); 27.1, 28 and 31 drop it as an invalid
selector, and insertRule() throws. Only inside a block in jsdom 31 does
a `;` end the prelude (CSS Syntax's nested parsing): `@media print { p ;
a {} }` has `a {}`. warpdom ended every prelude at the `;` and read the
rule after it.

- Done: `parseRules` takes `semicolonEnds` (ruleList passes it for a
  grouping rule's rules in the 31 profile); `preludeEnd` stops at `;` only
  for an at-rule, or where `semicolonEnds`. The legacy whitespace in
  `createRule`.
- Tests: `test/semicolon-prelude.test.js` (parity, 20 to 31, sheet and
  insertRule into a sheet and a grouping rule).
- `@keyframes` blocks keep a `;` ending a keyframe's prelude, as jsdom 31
  reads them (tested); jsdom 20 to 30 keep it in the key text (`from;to`,
  `NaN%`), not modeled, as on main.
- Not part of this (main has them too): a nested style rule after a bad
  declaration in a style rule's block (`a { color: red; p ; b {} }` is
  `& b { }` in jsdom 29 to 31); grouping rules' cssText and `@import`
  before jsdom 27.1.
- Cost: a 10,000-rule sheet parses in the same time (5 interleaved runs,
  medians, Node 22; jsdom 26: 9.12 vs 8.93 ms, 30: 7.80 vs 7.88, 31: 22.08
  vs 21.95).

## 2026-12-02: the window's attributes are its own properties (branch fix/361-window-own-attributes, #361)

Black box, jsdom 20.0.3 to 31.0.1, with `runScripts` as the test
environments create the window. Window is a [Global] interface, so jsdom
defines its attributes on the window itself: the 106 event handler
attributes, `location`, `history`, `navigator`, `localStorage`, the bars,
`screen`, ... (179 own keys in jsdom 30 against warpdom's 52; its
`Window.prototype` has only `constructor`). From jsdom 21, `top` and
`location` are not configurable, and `length`, `frames`, `parent`,
`screen`, the six bars and `external` are [Replaceable]: an assignment
makes an own data property. warpdom had all of them on the per-window
`Window.prototype`, so `Object.keys(window)`, `hasOwnProperty`,
`getOwnPropertyDescriptor(window, ...)` and `delete window.localStorage`
differed, and `window.screen = {...}` threw in strict code.

- Done: `installGlobalMembers` (window.js, was installGlobalOperations)
  moves each accessor from the window's `Window.prototype` onto the window,
  with the jsdom 21 descriptors; methods are installed as before.
- Corpus: react-spectrum's PreviewTrigger test reads
  `Object.getOwnPropertyDescriptor(window, 'ontouchstart')` (undefined on
  warpdom before); a GitHub code search of the 20 corpus repos found no
  `Object.keys(window)`, `delete window.location` or `window.hasOwnProperty`.
- Not modeled: jsdom 20 to 30's window is a VM global's proxy, which in
  those versions gives false or undefined where warpdom's plain window
  throws in strict code (docs/differences.md). Interface objects stay
  accessors until their first read, as before.
- Spreading an `about:blank` window (`{ ...window }`) now throws, as
  `localStorage` throws there; so does jsdom 27 and later's.
- Accessors act on their window whatever `this` is (a copied
  descriptor's `get.call({})` gives the window's value; a setter called
  so sets the window's), as jsdom's do from 24 (before 24: event
  handlers and storages check `this`, `customElements` gives undefined,
  and jsdom 20's setters act on `this`; #390 review). Each window gets
  its own wrappers: the shared getters cannot know their window.
  `bind()` was tried and made reads about 40% slower.
- Cost (hot-path note): a window takes about 30 µs more to create, for
  129 more own properties and their wrappers (bench:load, 5 interleaved
  runs, medians of the 3 taken at low load, Node 22: first window 2.33
  to 2.55 ms, next windows 0.210 to 0.239 ms; cold load 34.3 to 34.6
  ms). Reading members on the window is unchanged (a loop of location,
  localStorage, navigator, document, innerWidth and addEventListener
  reads: 239.5 to 242.1 ms, within noise). Kept: the shape is what tests
  and libraries observe, the cost is once per window, and a window
  stays within its 2 to 3 ms budget.

## 2026-12-02: @import after @layer, and an escaped @import's base URL (branch fix/391-escaped-import-base, #391)

Black box, jsdom 26.1.0 to 31.0.1.

- jsdom 27.1 to 30 keep an `@import` after `@layer` statements wherever
  they are in the prefix (`@import url(r.css); @layer a; @import
  url(s.css);` has both imports). jsdom 31 keeps one only after layers
  that come first. warpdom applied 31's rule in every profile. Done:
  `ruleList` lets a layer statement keep the prefix open before 31.
- #388 kept the document's base URL for a `<style>` sheet whose text
  matched `/@import/i`. In jsdom 31, `@\69 mport url(r.css)` is an import
  too, and lost its base URL once its sheet had no owner (CodeRabbit on
  #388). Done: `createSheet` decides from the parsed rules (`hasImport`,
  which stops at the first rule that is not an import or a layer
  statement).
- Tests: test/cssom.test.js (parity, 27 to 31; 29 to 31).
- Not part of this: before jsdom 29, `@import` and `@namespace` cssText,
  and jsdom 29's `@import` after `@layer` then `@namespace`.
- Cost: rewriting a 20-rule `<style>` sheet's text 20,000 times takes the
  same time (5 interleaved runs, medians, Node 22: 343.9 vs 344.5 ms).

## 2026-12-02: media queries in the jsdom 29 and 30 profiles (branch fix/394-media-queries-30, #394)

Black box, jsdom 29.1.1 and 30.1.3 (the same). warpdom normalized media
queries as jsdom 31 does in every profile; jsdom 29 and 30 read them
their own way:

- A query is made of identifiers and parenthesized groups; a function,
  number, string or other token at the top level makes it not all. One
  that starts with a group (or not and a group) takes anything after it
  (`(color) and width`, `(color) (width: 1px)`). Otherwise an optional
  `not`/`only`, a media type (any identifier but `not`: `and`, `layer`,
  `only only`), then nothing, a group, or `and` with something after it.
  Inside a group: identifiers, numbers, functions (not first), groups
  and `: < > =`; a string, hash, url token, `/ ! ; [ {` make it invalid.
  A `;` ends what is read (`print;` is kept).
- Commas split the list also inside parentheses (`(a, b)` is two queries).
- An `@import` drops its rule for an invalid query that does not start
  with a group (after the first: or a function) and for an empty query; a
  last empty one is left out (`print,` is `print`). This also covers
  `supports()` before `layer` (#366's last item): what follows
  `supports()` is media there.

- `appendMedium()` takes its whole argument as one query there (`a, b`
  appends not all), and `not all` keeps an `@import` whatever its white
  space (#395 review).
- Groups are read in one pass with a stack, so deep nesting takes no call
  stack. jsdom recurses, and from a depth that depends on its stack
  (about 1,400 in 29, over 2,000 in 30) gives not all; not modeled.
- Done: `validMediaQuery30`, `splitMedia(text, every)` and
  `importMedia30` (cssom.js), used where the MediaList is jsdom 29/30's.
- Tests: `test/media-queries30.test.js` (parity, 29 and 30: `@media`,
  `@import`, the `mediaText` setter; about 110 queries).
- docs/differences.md: the MediaList sentence said jsdom 30's; it was
  31's, kept for the profiles before 29.
- Cost: a sheet of 2,000 `@media` rules parses in the same time (jsdom
  30 profile, 5 interleaved runs, medians, Node 22: 2.76 vs 2.77 ms).

## 2026-12-03: pseudo-elements in selectors before jsdom 31 (branch fix/333-unknown-pseudo-elements, #333)

Black box, jsdom 20.0.3 to 31.0.1 (31 already matched).

- DOM API (querySelector[All], matches, closest): jsdom 20 to 26 know
  ::before, ::after, ::first-line, ::first-letter (also with one colon,
  any case), ::placeholder, ::selection and ::-webkit-*, none with an
  argument; 27 to 30 add ::backdrop, ::cue, ::cue-region,
  ::file-selector-button, ::marker and ::target-text, take them with any
  argument, and ::part() and ::slotted(), case-sensitively, and
  :-webkit-* with one colon. An unknown one throws a SyntaxError in that
  generation's words: `unknown pseudo-class selector '::foo'` (the text
  from its colon to the end of its compound) in 20 to 26, `Unknown
  pseudo-element ::foo` (its name read) in 27 to 30; unknown
  pseudo-classes too (`Unknown pseudo-class :foo`, `:foo()`). jsdom 20 to
  26 give an invalid selector for a known pseudo-element with an
  argument, an escaped hex digit in its name, and a pseudo-class named as
  a known one then a hyphen (:hover-x). warpdom took every ::name, and
  threw for :before.
- Cascade: jsdom 27 to 30 drop a rule whose selector list has any
  pseudo-element written with `::` (::before too); jsdom 20 to 26 apply
  its other selectors.
- Done: the pre-31 parser checks pseudo-elements by `pseudoMode` (API26,
  API30, RULE for style rules); `compile(text, spec31, legacy)` with its
  own cache for jsdom 20 to 26, read only once such a window exists
  (`noteWindow26`, as for 31); `compileRuleSelector` marks
  `doubleColon`, which the cascade checks for 27 to 30.
- Tests: `test/pseudo-elements.test.js` (parity, 20 to 31: about 100
  selectors in the DOM API, and the cascade).
- Follow-ups (#397): jsdom's words for an invalid selector (warpdom's
  are the browsers'), unknown pseudo-classes in the cascade, jsdom bugs
  (::part without an argument).
- Cost: matches, closest and querySelectorAll take the same time, with
  and without a jsdom 26 window in the process (5 interleaved runs,
  medians, Node 22: 1275.6 vs 1269.0 ms; mixed 1270.2 vs 1277.8 ms).

## 2026-12-03: invalid selectors' messages, and selectors closed at their end (branch fix/397-selector-messages, part of #397)

Black box, jsdom 20.0.3 to 31.0.1.

- A selector's SyntaxError in the DOM API is now in the profile's jsdom's
  words: 31 `Invalid selector`; 27 to 30 `Invalid selector <selector>`;
  20 to 26 `'<selector>' is not a valid selector` (no period). warpdom
  wrote the browsers' words (`... is not a valid selector.`) before 31.
  Not modeled: jsdom 20 to 26's own text for a few (`#1` is `''`, `a,`
  has no quotes, `a + + b` is `'a++ b'`).
- What is left open at a selector's end is closed, as CSS Syntax closes
  it at the end of the input: `a[b`, `a[b="c`, `:not(a`, `:is(`,
  `:nth-child(2` (every version; warpdom threw). Not modeled, jsdom's
  own: `[a="]` throws in 30, `a:not(:is(b` and `a[b='c` in 27 to 30;
  jsdom 20 to 27 take empty list items (`,a`), 20 to 26 `:nth-child(2n+)`
  and `-`, 27 to 30 `:has(> )`.
- The selector in a message is as preprocessed (CR, CR LF, FF as LF);
  jsdom 20 to 26 also make each run of spaces and line breaks one space
  and trim it (`a\r[` is `'a ['`). jsdom 27 to 30 take a comment in a
  DOM API selector as nothing (`a/*x*/b` is `ab`, `a/*` is `a`), which
  warpdom rejected; 20 to 26 reject one, 31 reads it as a separator (as
  before). A comment's text closes nothing (#399 review).
- Done: `invalid()` by `pseudoMode`, `withoutComments()` (27 to 30) and
  `closedAtEnd()` before parsing a DOM API selector (the message keeps
  the text as given).
- Tests: `test/selector-errors.test.js` (parity, 20 to 31);
  `test/pseudo-elements.test.js` now compares every message.
- Cost: only a selector's first compile (and errors) do more; cached
  selectors are unchanged.

## 2026-12-03: unknown pseudo-classes in the cascade before jsdom 31 (branch fix/397-cascade-unknown-pseudo, closes #397)

Black box, jsdom 20.0.3 to 31.0.1. warpdom dropped a style rule with an
unknown pseudo-class in every profile, as browsers and jsdom 31 do.

- jsdom 20 to 22, 24 to 26, 29 and 30: an unknown pseudo-class matches
  no element; the rule's other selectors apply (`.k, #x:foo` styles
  `.k`), and `:not()` of one matches every element.
- jsdom 23, 27 and 28: matching throws where it reaches one (compounds
  right to left, a compound's tests in order), and the rule then applies
  to that element through none of its selectors: `.k, #x:foo` styles
  `.k`, `.k, .k:foo` and `.k:foo, #k` nothing, `.k, :foo #zz` `.k`.
  Inside `:not()`, `:has()` and `:nth-child(… of …)` too.
- Every version: an item of `:is()` or `:where()` with one in its own
  compounds is dropped (`:is(:not(:foo))` is not).
- Names: jsdom 23, 27, 28 and 29's cascade, and 27 to 30's DOM API, know
  pseudo-class names in lower case only (`:HOVER`, `:NOT(.a)` are
  unknown). jsdom 23's cascade drops a rule with a pseudo-element 27 to
  30 do not know (`::foo`, `::BEFORE`).
- Not modeled: jsdom 30's `matches()` and `closest()` take `:First-Child`
  and the like; jsdom 20's `matches('DIV')` is false; jsdom 28 can throw
  a TypeError in getComputedStyle for some sheets (`Specificity.max`);
  jsdom 20 to 26 take `:nth-child(foo)` as matching nothing. jsdom 23's
  DOM API is mostly 27 to 30's (its errors, pseudo-elements); warpdom
  still gives it 20 to 26's (noted on #397).
- Done: the parser's `unknown()` returns a test of its own in a rule's
  selector (`unknownRule`, `casedNames`, set by `compileRuleSelector`'s
  `unknownPseudo` from `unknownPseudoRule(compat.jsdom)`); the cascade
  matches a 23/27/28 rule's selectors as one (`untilUnknown`).
- Tests: `test/cascade-unknown-pseudo.test.js` (parity, 20 to 31).
- Cost: style index builds, 300 rules, jsdom 30 profile, 100 windows,
  5 interleaved runs (Node 22.23.3): median 266.6 ms main, 268.0 ms
  branch (noise). Rules without an unknown pseudo-class match as before.

## 2026-12-04: jsdom 23's DOM API selectors (branch fix/401-jsdom23-selectors, #401)

Black box, jsdom 23.2.0. warpdom gave the jsdom 23 profile 20 to 26's
reading of selectors in the DOM API; jsdom 23 reads them as 27 to 30 do
(pseudo-elements, unknown pseudo-classes, names in lower case only),
with three differences:

- An empty `:is()` or `:where()` is invalid (`:is(`, `:is()`).
- What is left open at the end is closed, except a string (`a[b="c`)
  and an attribute selector with no operator yet (`a[b`, `a[ b`).
- Not modeled: its messages are its parser's own (`Unexpected end of
  input`, `Selector is expected`, `"]" is expected`, ...); warpdom
  throws the same SyntaxError with 27 to 30's `Invalid selector …`.
  jsdom 23 throws a TypeError for `a>` and `a b ~`.
- Done: `compile`'s `legacy` is LEGACY26 or LEGACY23 (`legacyWindow`),
  a cache of its own for 23, `strict23` in `closedAtEnd` and
  `forgivingList`. The cascade test from #400 now applies one rule at a
  time (jsdom 28's `Specificity.max` TypeError showed up once under load
  with all of them in the page).
- Tests: jsdom 23 added to `test/selector-errors.test.js` (errors by
  name), `test/pseudo-elements.test.js` and the DOM API part of
  `test/cascade-unknown-pseudo.test.js`.
- Cost: none on cached selectors; `closedAtEnd` runs at a selector's
  first compile only.

## 2026-12-04: hex escapes in selectors, jsdom 27.1 to 30 (branch fix/393-cssom-leftovers, closes #393)

Black box, jsdom 27.4.0 to 31.0.1.

- jsdom 27.1 to 28 write a hex escape in a selector as the code point
  read: NUL and surrogates as they are, past U+FFFF as two code units,
  even past U+10FFFF (`\110000` is U+DC00 twice); a NUL in a type, class
  or id name drops the rule (warpdom: U+FFFD, kept). jsdom 29 and 30 end
  a selector ending in a hex escape with a space (`.x\31 `). #393 item 4.
- Kept as a deliberate deviation (above: @import and @namespace after
  other rules are dropped): #393 item 5. Measured: jsdom 29 and 30 keep a
  sheet's `@import` and `@namespace` rules wherever they are (`p {}
  @import url(s.css);`), and jsdom 27.1 to 28 drop an `@import` after
  `@namespace` only while that `@namespace` is the sheet's first rule
  and no `@layer` statement has followed it. No realistic test relies on
  a late `@import` in `cssRules`.
- Not modeled: #393 item 2, a `;` in a keyframe's prelude: jsdom 20 to
  28 keep it in `keyText` (part of the documented keyframes difference
  before 29, #208), and 29 and 30 write `NaN%`. jsdom 27.1 to 28 keep
  `.\0` alone; their "Could not parse CSS stylesheet" reports are not
  made (documented). Item 1 was closed as not modeled, item 3 belongs to
  CSS Nesting.
- Found on the way, not in this branch: jsdom 20 to 26 do not know
  `@namespace` (dropped before an at-rule or the sheet's end, else read
  into the next selector), and write `@import url(s.css)` without quotes (issue to file).
- Done: `readEscapesRaw` and `rawCodePoint` for selector28.js
  (names and attribute values); `HEX_ESCAPE_END` in cssom.js.
- Tests: `test/cssom-leftovers.test.js` (parity 27 to 31, plus the NUL
  names in 27.1 to 28 against the measured result).
- Cost: none measurable: the raw mode applies only where a 27.1 to 28
  selector has a backslash, the space only where a 29/30 one does.

## 2026-12-05: compare's built-in glob matcher, classes and dot names (branch fix/214-glob-classes-dots, closes #214)

The built-in matcher (src/compare/projects.js) serves Vitest 2, whose
environmentMatchGlobs call a bundled micromatch 4 (picomatch 2.3):
`mm.isMatch(file, resolve(root, glob), { cwd: root })`. Black box: 37
cases against micromatch 4.0.8 and picomatch 4.0.7 (they agree), and a
real Vitest 2.1.9 run for the surprising ones.

- A class's `]` may come first (`[]a]`, `[^]]`) or be escaped (`[\]]`);
  `[]` alone is literal. The matcher ended a class at the first `]`.
- `[!...]` is no negation: `!` is one of its characters (Vitest 2.1.9 ran
  `src/!x.test.js` and `src/ax.test.js`, not `src/bx.test.js`, on the
  environment of `src/[!a]x.test.js`). `[^...]` stays negated.
- A leading dot is kept out only by a segment starting with a plain `*`
  or `?`; `[.]foo`, `\.js`, `@(.a|b)`, `[^a]`, `?(x)` and `@(*)` may
  match one (the matcher kept every segment not starting with `.` off
  dot names).
- compare looks up each glob-selected file's environment on warpdom in a
  map by project and file, not with `Array.find()` over all of them.
- Tests: test/compare.test.js (each row checked against micromatch 4 and
  picomatch 4).

## 2026-12-05: compare reads Jest's environment pragma where Jest does (branch fix/213-jest-docblock, closes #213)

`warpdom compare` looked for `@jest-environment` in a Jest file's first
8 KB, anywhere. Measured with Jest 30.5.2 and jest-environment-jsdom
(10 files): Jest reads it only from the block comment the file starts
with, after white space only, however long (a 28 KB license header with
the pragma at its end counts); not from a line comment, a second block
comment, one after `'use strict';` or a shebang, or a string. compare now
reads the whole file and takes that leading block (`leadingDocblock` in
src/compare/detect.js). Test in test/compare.test.js. From the review
(11 more files): a U+2028 or U+2029 anywhere in the block, or a CR
without an LF, and Jest reads no docblock; the pragma counts only at a
line's start (after `/**`, after a `*` and spaces, or alone), not after
other words or a tab. Its value runs on over the following lines that are
not blank and do not start with `@`, joined with spaces (`@jest-environment`
then `jsdom` on the next line is jsdom; `jsdom` then `more words` is
"jsdom more words", which Jest cannot find), though not from the opening
`/**` line (`jestEnvironment`).

## 2026-12-05: a flaky jsdom 28 run in the cascade test (branch test/jsdom28-nth-of-crash)

`test/cascade-unknown-pseudo.test.js` failed on CI (Node 24) with jsdom
28's own `TypeError` in getComputedStyle (`Specificity.max(...)` is
undefined), after the per-rule change in #402. Stressing the scenario
on jsdom 28.1.0 alone: once it starts, every rule after
`#x, :nth-child(2n of :foo)` throws for the rest of the window; 1 in 40
runs, 3 in 10 with a garbage collection after each rule, none in 30
collected runs without that rule. jsdom 28's run now leaves it out; the
other versions keep it. No warpdom change.

## 2026-12-05: focus and frames per jsdom generation (branch fix/320-frame-focus, closes #320)

Black box, jsdom 20.0.3 to 31.0.1, with 23.0.0, 24.0.0 to 24.1.2 and
30.0.0 to 30.1.2 for the boundaries. warpdom had one model for every
profile, close to 30.1.0's.

- From 30.1.1 (`frameFocus`): HTML's focus chain through frames
  (`focusChain` in focus.js). The old chain's own entries are blurred,
  innermost first (an element: blur, focusout; a frame's document: blur
  at its window), then the new one's are focused, outermost first (a
  frame's document: focus at its window; the element: focus, focusin).
  Frame elements and the top-level window get no events. `iframe.focus()`
  focuses its document, `iframe.blur()` does nothing, an element's
  `blur()` focuses the top-level viewport, and a document left out of the
  chain has no focused area. `relatedTarget` only within one document.
- Before 30.1.1: `hasFocus()` only while an element is focused, and
  `documentElement.focus()` does nothing. Focusing an element in a frame
  whose document had none focused blurs the parent's focused element (the
  iframe itself too, relatedTarget null) and makes the iframe its focused
  area; with one focused there already, the parent stays as it is.
- Before 24.1.2 (`blurFocusesWindow`): an element's `blur()` then fires
  focus and focusin at its window (relatedTarget the element), and its
  blur and focusout name the document.
- Tests: `test/frame-focus.test.js` (parity 20 to 31, three scenarios).
- Cost: focus/blur/hasFocus loop, 100,000 rounds, 5 interleaved runs
  (Node 22.23.3), medians: jsdom 26 profile 757.2 ms main, 764.4 ms
  branch; jsdom 30 profile 1104.3 ms main, 1092.6 ms branch (noise).

## 2026-12-06: migrate, a project whose options keep jsdom: null (branch fix/240-pinned-frames, closes #240)

migrate registered a config object whose options it did not write the
pin into (options that already have a jsdom key, or are not an object
literal) as pinned, with the shared pin. Once a sibling project got that
pin, a sub-package file running in the first project by its comment was
credited with it: with `warpdom: { jsdom: null }` (the installed jsdom,
then jsdom 30.1.2) it was reported as keeping jsdom 25.0.1, pinned at
the other project. Now only an object whose jsdom option is a version
string counts, and it does not take the shared pin (its file is named by
its project, as before). Test: test/migrate.test.js (#240).

## 2026-12-06: fast mode, the accessor spies Vitest 4 and 5 leave (branch fix/241-leftover-spies, closes #241)

Three leftovers of the setup's spies the reset kept for the next file,
measured with @vitest/spy 4.1.12 and 5.0.3 and reproduced in the
fast-mode fixture on both: (1) a spy of an accessor member's function
sits behind a getter Vitest puts in front of it, which restoreAllMocks
leaves; a later vi.spyOn returns the old spy, and the wrapper was taken
as its original (vitest-reset.js now knows each wrapper's spy); (2)
restoring the getter spy ends both accessors' spies, and the setter
spy's restore then puts the getter spy back, unreported (a restore of a
spy already ended reports the member again, before the mark); (3) after
restoreAllMocks left the getter spy, a module changing only the setter
made the descriptors differ, and the reset kept the whole marked
descriptor (it now puts the original's accessor back where the cleanup
left one, keeping the module's setter: withoutLeftovers in vitest.js).
Fixture: fixtures/vitest-fast (print, menubar, toolbar). Review (#411):
none of this may undo what a module changed after the mocks ended, so
a leftover is replaced only in its own accessor (`clean` keeps the
other), a detached restore reports only when it changed the member, and
the end report names the leftovers (mocks, or Vitest's getters in front
of one) that `withoutLeftovers` may replace, not any accessor differing
from the original (fixture: blur, focus, captureEvents).

## 2026-12-05: @import and @namespace before jsdom 27.1, documented (branch docs/404-old-cssom-at-rules, closes #404)

Black box, jsdom 20.0.3 and 26.1.0. cssom writes an `@import` rule's URL
unquoted, as written inside `url()` or the string (`url( a.css )` keeps
its spaces; `"a\"b.css"` becomes `url(a\) b.css`; `supports(...)` becomes
`spports(...)`), and does not know `@namespace`: dropped when an
at-rule or the end of the sheet follows it (`@namespace x url(y);
@media all {} q {}` has `@media all {}` and `q`), otherwise read into
the next style rule's selector, first in a sheet too (`@namespace x
url(y); q {}` is one style rule; #405 review). Both are rare in test
CSS and partly cssom's own bugs, so they are documented in
docs/differences.md (the before-27.1 CSSOM item), not modeled (1.0
triage: document narrow items).

## 2026-12-06: cascade, no order scan without a longhand declared as itself (branch perf/123-order-scan, closes #123)

The index's lists of a property record whether any longhand is declared
as itself (`direct`); without one there is no pending/direct pair, so
`cascadeByOrder` is skipped (same results: it returned undefined there).
Focused bench (5,000 `border: var(--bN)` rules, a border longhand read
on a cache miss, median of 15 x 100 reads, 5 interleaved runs, node
22.23): jsdom 29 profile ('all') 30.6 to 2.5 us normal, 30.1 to 2.2 us
!important; jsdom 31 profile ('important') unchanged (5.7 to 5.8 us,
noise). The second suggestion, stopping the scan once the pending and
direct candidates are found, gained nothing (29: 31.4 vs 30.6 us, the
later entries are skipped before matching already) and was reverted.
bench:hot unchanged (no cascade member; single runs within noise).
Test: test/pending-order-skip.test.js (parity, jsdom 28 to 31).

## 2026-12-06: fast mode, a global a module loaded once set and a test replaced (branch fix/192-module-globals, closes #192)

The mark now records every own property of the global, not only the
window members, and the reset puts back any a test replaced or deleted
(a polyfill's global, `global.fetch = vi.fn()`), with the members' rules
(a setup's mocks get their originals). Left alone: Istanbul's coverage
objects and Vitest's per-file state (`__vitest_*`, `vitest:` symbols),
the concern that kept #192 open; measured with a probe in the fast-mode
fixture plus files using vi.mock, fake timers, inline snapshots,
expect.extend and vi.stubEnv, no global other than the window members
changes between one file's mark and the next reset on Vitest 4.1.12 or
5.0.3, so they are excluded as a precaution only. Vitest 3 (setup() per
file) keeps no descriptors across setups, as before. Cost: mark plus
reset 0.21 ms per file against 0.25 ms on main (medians of 12, six
interleaved fixture runs; noise). Fixture: setup-dep.js sets two
globals, a-sets.spec.js replaces and deletes them, c-clean.spec.js
expects setup-dep.js's.

## 2026-12-06: the modernApis option and matchMedia (branch feat/5-modern-apis, #5, closes #6)

Design approved by Sonu on 2026-12-06. The option is `modernApis`: `false` by default, `true` for all, or a
list of names, so a project can pin the set it tested with. An unknown name
throws a TypeError. It stays separate from `beyondJsdom`, which only keeps
globals a later jsdom has, so projects that use beyondJsdom get no new
APIs. When an API is off, its globals are hidden (hiddenGlobals) and its
Window members deleted (Window's compat), so `'matchMedia' in window` is
false as on jsdom. Frames inherit the option; Vitest and Jest pass it
through.

matchMedia (src/modern-apis.js): queries read and written as the jsdom
31 profile reads media lists (cssom.js readMediaQueryList), evaluated in a
viewport of the window's innerWidth and innerHeight, as read from
document.defaultView, the global tests assign (conditions31.js
viewportMatches31: the size features are evaluated as a query is read, so
read queries are kept per size). `matches` is evaluated on each read. Change
events fire at the rendering update before the rAF callbacks (runFrame)
and after a resize event dispatched at a window (EventTarget's
dispatchEvent, through hooks.mediaQueries, set once matchMedia made a
list). Lists are held by WeakRef (React hooks make one per render). The
per-file reset drops them. Limit: viewport units in a query use 1024 x 768.
Load (bench/load.js, Node 22.23.3, five interleaved runs, each the median
of 7 fresh processes): cold load 34.1 ms on main, 34.7 ms on the branch
(+0.6 ms, the new code: the same with it folded into window-features.js,
so not the extra module); first and next windows unchanged (2.55 / 0.25
ms). Within the 30 to 40 ms budget.
Next: ResizeObserver (#7) on its own branch, with one initial entry with zero sizes per
observed element after the rAF callbacks of the next frame.

## 2026-12-06: ResizeObserver behind modernApis (branch feat/7-resize-observer, closes #7)

As approved on 2026-12-06: without layout every box is 0 x 0, and each
observation reports once with zero sizes (an observation starts with no
size reported, as browsers report a hidden element), never again. The
broadcast runs at the rendering update after the rAF callbacks (runFrame,
through hooks.resizeObservers); observe() asks for that update
(window-features.js requestRendering) on the beat rAF uses, so fastFrames
and fake timers apply. A frame made only for observers stops the beat
afterwards. Observers report in creation order; a callback's error goes
to reportError. An observation made in an observer's callback reports at the next
update (the observations due are taken before any callback runs; #415
review); one made in a rAF callback reports at that frame's update. An
observer kept across a per-file reset reports only what it observed since
(observations carry the window's resizeEpoch, which the reset counts up).
The reset also drops the unreported observations of pending observers, so
a kept observer no longer holds their targets, and a reset made in one
observer's callback drops the later observers' observations in that same
update (second #415 review).
matchMedia (#415 review): a report started from a change listener (a
resize dispatched there) runs after the current one; each change event
carries the result found when its report ran. MediaQueryListEvent reads
its init members, inherited ones included. The option's name table moved to window-features.js (MODERN_APIS),
so modern-apis.js can import requestRendering without an import cycle.


## 2026-12-07: IntersectionObserver behind modernApis (branch feat/8-intersection-observer, closes #8)

Decision (follows the approved #5/#7 model; no jsdom has it, so parity
does not settle it): option name `IntersectionObserver` (globals
IntersectionObserver, IntersectionObserverEntry). Without layout no element
is rendered, so each observation reports once, not intersecting (ratios and
rectangles 0), as browsers report an element that is not rendered, and
never again. rootBounds is the root's area grown by rootMargin: the
viewport (innerWidth x innerHeight) for no root or a document root, 0 x 0
for an element root. The update runs after the ResizeObservers of the same
rendering update: all entries queued first, then each observer with queued
entries notified in creation order (takeRecords from another callback takes
them). Callbacks run in the update itself rather than in a separate
intersection observer task, so `await` of a rAF promise sees them (as for
ResizeObserver). Options are read and checked per the IDL (margins 1-4
px/% tokens, SyntaxError otherwise; thresholds in [0, 1], RangeError,
sorted; trackVisibility raises delay to 100). IntersectionObserverEntry's
constructor reads its required init members.
Shared machinery: ResizeObserver's pending set and epoch became
`renderObservers` / `observationEpoch` / `hooks.renderObservers`, one
broadcast for both kinds; the per-file reset also clears queued entries.
Load (bench/load.js, node 22.17.1, 5 interleaved runs, medians of the run
medians): cold load main 35.9 ms, branch 37.1 ms (main's runs ranged
34.5-41.1, so within noise); first window 2.69 vs 2.78 ms; next windows
0.254 vs 0.261 ms.
Review (#416): rootMargin's top and bottom percentages stay of the root's
height, as Chromium and Firefox resolve them (the standard's text says
the width; deliberate, documented, pinned by a test). Fixed: a reset in an
observer callback now reaches the observers of the running update
(ws.broadcasting), dropping their unreported observations, queued entries
and the targets of those entries; reported observations stay observed
across the next update; IntersectionObserverEntry's rectangle members are
DOMRectInit (null is empty, a primitive throws); `1.px` is not a margin.

## 2026-12-07: the dialog element's methods behind modernApis (branch feat/9-dialog, closes #9)

Decision (follows the #5 model; no jsdom has them, parity checked: jsdom
30 and 31 have only `open` on HTMLDialogElement.prototype): option name
`dialog`, no new globals; the members returnValue, closedBy, show,
showModal, close and requestClose are deleted from the prototype when it is
off (the interface's compat hook). Written from HTML 4.11.4: the dialog
focusing steps (autofocus dialog, autofocus delegate, first focusable
descendant, the dialog), the previously focused element restored on close
when focus is inside or the dialog was modal, close in a task (the window's
setTimeout, as details' toggle), requestClose's cancelable cancel event.
Not modelled (documented): top layer, inertness, :modal, beforetoggle and
toggle (ToggleEvent stays hidden as in jsdom), close requests from
Escape (browsers ignore untrusted key events too). focus.js exports its focusing steps.
Review (#417), all fixed with tests: removing a modal dialog makes it not
modal through a removal hook (hooks.dialogs, null until a modal dialog is
opened; then one WeakMap lookup per removal), not lazily; the focus
delegate per HTML (sequentially focusable for a dialog's fallback, shadow
hosts with delegatesFocus searched, the dialog itself focused when nothing
is: focus(target, always)); state set before the open attribute changes
(attribute callbacks see it); DOMString arguments reject symbols;
showModal() needs a document with a browsing context; requestClose() does
nothing without one, while a cancel event of it runs, or for a dialog
opened again by a cancel listener (an opening counter).

Load (bench/load.js, 5 interleaved runs, medians; the machine ran warmer
than on 2026-12-06): cold load main 39.3 ms, branch 40.5 ms; first window
3.00 vs 3.07 ms. modern-apis.js loads with the core; if the opt-in APIs
keep growing, loading it only when modernApis is set is the next step.

## 2026-12-07: Element.scrollIntoView behind modernApis (branch feat/10-scroll-into-view, closes #10)

Decision (the #5 model; jsdom 30 and 31 have no scrollIntoView, nor
Element scroll/scrollTo/scrollBy, probed): option name `scrollIntoView`, no
globals; Element's compat hook deletes the member when it is off. Without
layout nothing scrolls and no events fire; the (boolean or
ScrollIntoViewOptions) argument is converted per Web IDL (dictionary
members in order: behavior, block, container, inline; enum values checked,
symbols throw) and undefined is returned (browsers; the IDL's newer
Promise<undefined> is not what code meets). Element scroll/scrollTo/
scrollBy stay out (not asked for; a later name if wanted).

## 2026-12-07: window.structuredClone behind modernApis (branch feat/12-structured-clone, closes #12)

Decision (the #5 model; jsdom 30 and 31 have none, probed): option name
`structuredClone`, a Window member deleted by Window's compat hook when
off. Not Node's function: written from HTML's structured
serialize/deserialize (one pass, a memory map for identity and cycles) in
src/structured-clone.js, so the clone is of the window's realm
(realmOf: Jest's VM context), which Node's clone would not be (instanceof
Array fails there). Values are told apart by brand checks that work across
realms (valueOf/getTime/source/byteLength/size getters, the TypedArray
toStringTag getter, Error.isError where present). Serializable platform
objects: Blob, File, DOMRect/DOMRectReadOnly (layout.js keeps a readOnly
flag in the rect data), DOMException; warpdom's other platform objects
(anything with internals) throw DataCloneError. transfer: ArrayBuffers
only, checked first (duplicates, detached, other objects), detached after
the clone succeeds (ArrayBuffer.prototype.transfer). Limit: proxies are
undetectable in JavaScript (browsers throw); a proxy of an ordinary object
or array is cloned as one through the proxy, a proxy of a built-in with
internal data (Map, Set, Date) as a plain object, losing that data.

Review round 1 (#419): buffer, view and RegExp metadata read through the
intrinsic getters (own properties can shadow byteLength, length, flags,
...), the transfer detaches with the intrinsic ArrayBuffer.prototype.transfer,
properties are defined (an own `__proto__` key stays own, inherited
setters do not run), and the Promise probe passes a rejection handler (a
rejected promise left an unhandled rejection).

## 2026-12-07: Web Animations behind modernApis (branch feat/11-web-animations, closes #11)

Decision (the #5 model; jsdom 30 has none of the globals, probed): option
name `webAnimations`, bringing Animation, AnimationEffect, KeyframeEffect,
AnimationTimeline, DocumentTimeline and AnimationPlaybackEvent, plus
Element's animate/getAnimations, Document's timeline/getAnimations and
ShadowRoot's getAnimations (deleted by the compat hooks when off). Written
from web-animations-1 in src/animations.js: the timing model (phases,
active time, iterations, direction, easing with cubic-bezier and steps
and the before flag), keyframe processing (list and property-indexed
forms, computed offsets, the TypeErrors), and the animation model (hold
and start times, pending play and pause tasks, the ready and finished
promises, finished-state updates, finish/cancel events).
Time: document.timeline is performance.now(); pending tasks, finished
states and events are handled at the rendering update (runFrame calls
hooks.animations after the media queries, as HTML orders "update
animations and send events"), and the beat continues while
`animationFrameDue`. A running animation with a finite end does not beat
the frames: a single wake timer on the realm global (as the beat) fires
when the earliest is due, so long animations cost nothing until then.
The per-file reset drops the window's animations and clears the timer; a
close clears the timer.
Not done: effects are not applied to styles (no rendering), commitStyles,
the replacement of finished animations and remove events, CSS animations
and transitions, scroll timelines, linear() easing.
Load (bench/load.js, 5 interleaved runs, medians, node 22): 35.8 ms main,
37.2 ms branch (+1.4 ms: one more 50 KB module in the graph); first
window 2.6 vs 2.7 ms, next windows unchanged (0.26 ms). Recorded as the
cost of the API. If more modern APIs come, load them through a separate
entry point or lazily (the note of #417).

Review round 1 (#420): property-indexed values keep each property's own
spacing as computed offsets; cancel's new ready promise is resolved; an
effect given to another animation detaches through setEffect (the old
one updates its finished state); a finish notification queued before a
per-file reset is dropped, and a reset in a finish listener ends that
update's event batch; the next wake is scanned once per rendering update
(a frame with n animations scanned n times before), and an animation
past its end with its finish unprocessed is due at once; the delay is
clamped to the timer maximum; a discarded frame drops its animations and
timer; the timeline setter follows the spec (start time kept, hold time
dropped, a pending task gets a frame on an active timeline). Tests close
windows with closeFrames, as the environments' teardown does
(window.close() does not stop frames or timers).

