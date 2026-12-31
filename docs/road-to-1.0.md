# Road to 1.0

warpdom is at 0.2.x. This page says what 1.0 will mean, what has to be
true before it is released, how each point is checked, and where each
point stands today. How versions, jsdom, Node and the test runners are
supported is in [stability.md](stability.md).

## What 1.0 promises

1.0 is a promise, not a feature list:

- **Your tests get jsdom's results.** For a project on a jsdom version
  warpdom models (20.0.3 to 31.0.1 today; newer and older versions are in
  [stability.md](stability.md#jsdom-versions)),
  switching to warpdom changes no test's result, apart from the
  differences listed in [differences.md](differences.md). A test that
  differs for another reason is a bug, fixed in a patch release.
- **Upgrades within 1.x do not break your setup.** The configuration,
  options, exports and types listed below keep working until 2.0. Changes
  that bring a result closer to jsdom's are bug fixes; each is listed in
  the release notes.
- **You can check before you switch, and switch back.** `warpdom compare`
  shows every test whose result differs; `warpdom migrate` makes the
  switch and can be reverted.

## The public API

What the promise covers from 1.0 (each typed in [types/](../types/), checked
by `npm run test:types`):

- The test environments: `warpdom/vitest/environment` (and
  `warpdom/vitest`), `warpdom/jest`, the companion packages
  `vitest-environment-warpdom` and `jest-environment-warpdom`, and their
  options: `url`, `jsdom`, `cssstyle`, `fastFrames`, `xhr`, `beyondJsdom`,
  `modernApis` ([modern-apis.md](modern-apis.md))
  (`environmentOptions.warpdom` with Vitest, `testEnvironmentOptions` with
  Jest).
- `createWindow(options)` from `warpdom` with the same options, and
  `setParserLoader`, `setXmlParserLoader` and `setXPathLoader` for
  hosts other than Node ([api.md](api.md)).
- `warpdom compare` and `warpdom/compare`'s `compare(options)` and its
  result ([compare.md](compare.md)); `warpdom migrate` and
  `warpdom/migrate`'s `migrate(options)` and its result
  ([migrate.md](migrate.md)).
- Fast mode: `warpdom vitest`, `warpdom/vitest/fast` (`withFastMode`) and
  `warpdom/vitest/reset` ([fast-mode.md](fast-mode.md)).
- The jsdom versions warpdom models (20.0.3 to 31.0.1 today) and Node
  22.12 or later.

DOM behavior itself is jsdom's (per version), not a separate API: it
changes only toward jsdom's results or as listed in "Differences from
jsdom".

## Criteria

Status as of 2026-12-08 (warpdom 0.2.0).

| # | Criterion | How it is checked | Status |
|---|---|---|---|
| 1 | warpdom has every interface and member jsdom has, for every modeled jsdom version | `test/jsdom-api-superset.test.js` in CI (#18); its allowlist (KNOWN) holds only differences listed in [differences.md](differences.md) | Met. The test passes with an empty KNOWN list (#70 and #71 fixed) |
| 2 | No open parity issue that is not either fixed or listed in [differences.md](differences.md) | Issues labeled `parity` | Not met: [#484](https://github.com/sonukapoor/warpdom/issues/484) (NodeIterator removal) and [#485](https://github.com/sonukapoor/warpdom/issues/485) (`normalize()` and ranges), found by the WPT run of 2026-12-30, differ from jsdom 30.1.2 and 31.0.1 and are open. The other open `parity` issues (#454 to #473) are APIs jsdom added in 31.1 to 31.3, after the 31.0.1 that 1.0 covers; they are tracked under [#452](https://github.com/sonukapoor/warpdom/issues/452) and do not count here. Before that, the triage of 2026-11-10 fixed or listed each item of the 18 parity issues open then (#97, #106, #111, #112, #113, #146, #147, #148, #187, #199, #208, #224, #229, #234, #252, #253, #264, #265), and all of them are closed; [#264](https://github.com/sonukapoor/warpdom/issues/264) item 78 (a longhand written after its shorthand), the one listed item likely to show up in real suites, is fixed for reads (#305, #313); the rest of it (the rewritten attribute and `cssText`, `length` and `item()`) stays listed under Styles in [differences.md](differences.md). Still open, not a criterion: the WebIDL audit [#17](https://github.com/sonukapoor/warpdom/issues/17) |
| 3 | On 25 or more open-source suites, no test differs from jsdom without an explanation in the README, on the release candidate <!-- proposal: 25 suites; Sonu to confirm --> | The corpus check (`corpus-timing` workflow, jsdom vs warpdom on each suite's own runner and jsdom), run for each release | Nearly met: 27 suites, against the threshold of 25. 0.2.0 was checked on all 27 (the 14 suites of the tuning corpus, the 9 held-out suites, Ant Design and Mantine, and Excalidraw and wire-webapp; 2 rounds each), with no difference beyond those listed in [differences.md](differences.md) ([release notes](release-notes/v0.2.0.md)), as was 0.1.14. The applications n8n, Grafana and Mattermost were also screened as candidates in dom-api-tracer's corpus: n8n 1.13x faster with 0 differences, Mattermost 1.09x with 0 differences, Grafana 1.79x with 2 speed-sensitive floating-ui focus races (in [differences.md](differences.md#results-that-change-for-other-reasons)) and one single-round SharedPreferences flake still under observation. Left: the same check on the 1.0 candidate |
| 4 | Web Platform Tests numbers published for the release, and every area where warpdom passes fewer subtests than jsdom has an issue | `wpt` workflow (18 test-DOM areas, monthly); README "Web Platform Tests" | Met. The run of 2026-12-30 (GitHub Actions run 52779080514, warpdom main cc20df6 with `jsdom: '31.3.0'`, which it runs as 31.0.1, the newest it models, against jsdom 31.3.0): warpdom 74.8% against jsdom's 67.2% of 192,083 subtests. It is behind in three areas, each with an issue: `css/cssom-view` (640 against 606; `matchMedia` and the `screen` size, new after jsdom 31.0.1, #452), `dom/traversal` (1,604 against 1,597, #484) and `dom/ranges` (40,320 against 40,319, #485). The run of 2026-12-03 (run 47064144125, against jsdom 30.1.2) was behind in none. The run on the 1.0 candidate is the one that counts |
| 5 | Public API (above) frozen and typed | `npm run test:types` in CI; this page's list | Typed: met, with the Vitest `url` option in `WarpdomVitestOptions` (`types/vitest-options.d.ts`), checked in `test/types/vitest.ts`. Frozen from the release that meets criterion 6 |
| 6 | No breaking change in 3 consecutive minor releases spanning at least 6 weeks <!-- proposal: 3 releases, 6 weeks; Sonu to confirm --> | Release notes: a breaking change is a change to the public API above, as defined in [stability.md](stability.md) | Not met: 0.2.0 (2026-12-08) and 0.3.0 (2026-12-20) are the first two minor releases; one more is needed, on or after 2027-01-19, so that the window spans six weeks. Patch releases do not count: the criterion follows the minor releases, where the public API grows, even though some 0.1.x patches also added options (0.1.14's `beyondJsdom`). No release so far has had a breaking change: 0.1.8 to 0.1.14 (patch releases, 2026-10-24 to 11-04) changed no public API in a breaking way, 0.1.14 removed the globals of interfaces a jsdom version does not have yet (#243), and 0.2.0's behavior changes (window attributes as own properties, focus through frames, Vitest VM pools) each bring a result closer to jsdom's, which is not breaking ([stability.md](stability.md#what-counts-as-a-breaking-change)). 0.2.0 adds options (`modernApis`, the jsdom 31 profile) without changing existing ones, and 0.3.0 (CSS Nesting, insertRule() and deleteRule() in more profiles) changes no option |
| 7 | Documentation complete: setup, migration, options, differences from jsdom, stability policy, security policy | README, [api.md](api.md), [migrate.md](migrate.md), [compare.md](compare.md), [fast-mode.md](fast-mode.md), [stability.md](stability.md), [SECURITY.md](../SECURITY.md) | Met: [api.md](api.md#loaders-for-other-runtimes) describes `setXPathLoader` with `setParserLoader` and `setXmlParserLoader`, and the environments' `url` option |

Goals after 1.0, not criteria for it: projects outside the measured corpus
running their tests on warpdom (M4, adoption). Maintainers have said they
would wait for 1.0 before switching, so 1.0 depends only on the criteria
above, which warpdom controls.

jsdom 31 (released 2026-11-05) was planned for 1.1 (decided 2026-11-11),
when 1.0 was to come first. It shipped in 0.2.0 instead
([#269](https://github.com/sonukapoor/warpdom/issues/269)), so 1.0 models
jsdom 20.0.3 to 31.0.1. Each later jsdom version arrives in a minor
release, as in [stability.md](stability.md#jsdom-versions).

Not required for 1.0, and shipped in 0.2.0 anyway: the opt-in web APIs
jsdom lacks (`modernApis`; #5 to #12, #35; milestone M2). Not required
either: turning them on by default (M3). After 1.0, turning
them on by default for existing projects is a breaking change and waits
for 2.0, unless it stays opt-in or limited to new jsdom profiles.

## How this maps to the plan

[PLAN.md](../PLAN.md) has the milestones. 1.0 needs M1 (parity with jsdom:
criteria 1 to 4) and the release and security parts of M6 (criteria 5 to
7). Adoption (M4, whose exit is ten well-known projects) follows 1.0.
M2, M3 and M5 do not block 1.0.
