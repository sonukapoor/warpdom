// Watches the releases warpdom follows and reports what needs a look:
// - jsdom: a release newer than NEWEST_MODELED_JSDOM (a new profile may be
//   needed), and, every run, the inline style surface of a fresh
//   `npm install jsdom@30` against the default profile
//   (scripts/gen-style-surface.mjs --check), which catches a new release
//   of a CSS dependency that jsdom 30's ranges take in;
// - vitest and jest: a major release newer than the ones warpdom is tested
//   with (the workflow then runs npm test with the newest Vitest).
// - DOMParity (with --gap-issues): the web APIs jsdom has and warpdom lacks,
//   one issue per interface, and a tracking issue for the core APIs only
//   other test DOMs have (scripts/api-gaps.mjs; it creates and edits issues
//   only when GH_TOKEN is set, so a local run is a dry run).
// Every finding has a stable title; with --issues it opens one GitHub issue
// per title that has none yet (open or closed), through the gh CLI.
//   node scripts/upstream-watch.mjs [--issues] [--gap-issues] [--cache <dir>]
// Writes a Markdown report to stdout (and to $GITHUB_STEP_SUMMARY) and exits
// 0; the issues are the signal. A failed DOMParity pass exits 1 after the
// report.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEWEST_MODELED_JSDOM, newerJsdomWarning } from '../src/window-features.js';
import { runGapIssues } from './api-gaps.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const cache = option('--cache') ?? join(tmpdir(), 'warpdom-upstream-watch');

// The newest majors warpdom's adapters are tested with.
const TESTED_MAJOR = { vitest: 5, jest: 30 };

async function latest(name) {
  const response = await fetch(`https://registry.npmjs.org/${name}/latest`);
  if (!response.ok) throw new Error(`npm registry: ${name}: HTTP ${response.status}`);
  return (await response.json()).version;
}

const major = (version) => Number.parseInt(version, 10);

// The inline style surface of a fresh jsdom@<range> install against the
// default profile: 'drops: same, writes: same, lacks: same' when it matches.
// The range is jsdom 30, whose 30.1 surface the script compares with: a
// release in its CSS dependencies' ranges (css-tree, @asamuzakjp/css-color)
// changes what projects on jsdom 30 get. jsdom 31's own CSS code, which its
// profile models, is not a surface the script can compare (it throws there:
// -webkit-user-select serializes as user-select).
const STYLE_CHECK_RANGE = '30';
function styleCheck(range) {
  const dir = join(cache, `jsdom-${range}`);
  // A fresh install each run, so the CSS dependencies resolve again (#451 review).
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), '{"private":true}');
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--silent', `jsdom@${range}`], {
    cwd: dir,
    stdio: 'inherit',
  });
  const out = execFileSync(
    process.execPath,
    [join(root, 'scripts/gen-style-surface.mjs'), '--check', dir, 'base', '--cache', join(cache, 'surface')],
    { cwd: root, encoding: 'utf8' },
  );
  const jsdomRequire = createRequire(join(dir, 'node_modules/jsdom/package.json'));
  let cssstyle;
  try {
    cssstyle = jsdomRequire('cssstyle/package.json').version;
  } catch {
    /* not found */
  }
  return { result: out.trim().split('\n').at(-1), version: jsdomRequire('./package.json').version, cssstyle };
}

const findings = [];
const lines = ['# Upstream watch', ''];

const jsdom = await latest('jsdom');
lines.push(`- jsdom latest: ${jsdom} (newest modeled: ${NEWEST_MODELED_JSDOM})`);
if (newerJsdomWarning(jsdom) !== null) {
  findings.push({
    title: `Upstream: jsdom ${jsdom} is newer than the newest modeled jsdom (${NEWEST_MODELED_JSDOM})`,
    body: `jsdom ${jsdom} is on npm. warpdom models jsdom up to ${NEWEST_MODELED_JSDOM} (NEWEST_MODELED_JSDOM in src/window-features.js), so projects that install it get ${NEWEST_MODELED_JSDOM}'s behavior and a warning.\n\nTo do: measure its style surface (scripts/gen-style-surface.mjs, add it to COMBOS), check its release notes for behavior tests observe, run the version corpus (dom-api-tracer timing.yml, mode versions), then raise NEWEST_MODELED_JSDOM.`,
  });
}

// A failed check is reported and makes the run fail, after the other
// findings have their issues (it stopped the run from 2026-11-16 to
// 2026-12-21, so jsdom 31.1.0 to 31.3.0 got none).
try {
  const style = styleCheck(STYLE_CHECK_RANGE);
  lines.push(
    `- style surface of jsdom@${style.version} (cssstyle ${style.cssstyle ?? 'none'}) against the default profile: ${style.result}`,
  );
  if (style.result.includes('DIFFERENT')) {
    findings.push({
      title: `Upstream: inline style surface of jsdom ${style.version} with cssstyle ${style.cssstyle ?? 'none'} differs from warpdom's default profile`,
      body: `A fresh \`npm install jsdom@${STYLE_CHECK_RANGE}\` (jsdom ${style.version}, cssstyle ${style.cssstyle ?? 'none'}) measured with \`node scripts/gen-style-surface.mjs --check <dir> base\`: ${style.result}.\n\nProjects that install this combination can see element.style results that differ from warpdom. To do: add the combination to COMBOS in scripts/gen-style-surface.mjs, regenerate src/style-surface.js, and give it a profile key if needed.`,
    });
  }
} catch (error) {
  lines.push(`- style surface of jsdom@${STYLE_CHECK_RANGE}: failed: ${error.message.split('\n')[0]}`);
  process.exitCode = 1;
}

for (const name of ['vitest', 'jest']) {
  const version = await latest(name);
  lines.push(`- ${name} latest: ${version} (newest tested major: ${TESTED_MAJOR[name]})`);
  if (major(version) > TESTED_MAJOR[name]) {
    findings.push({
      title: `Upstream: ${name} ${major(version)} is newer than the newest tested ${name} major (${TESTED_MAJOR[name]})`,
      body: `${name} ${version} is on npm; warpdom's ${name === 'vitest' ? 'Vitest environment and fast mode' : 'Jest environment'} are tested up to ${name} ${TESTED_MAJOR[name]}.\n\nTo do: run npm test${name === 'vitest' ? ' with it installed (the upstream-watch workflow does this and reports the result in its run)' : ''}, run the corpus on a project that uses it, then raise TESTED_MAJOR in scripts/upstream-watch.mjs${name === 'vitest' ? ' and the vitest devDependency' : ''}.`,
    });
  }
}

lines.push('', findings.length ? `## Findings (${findings.length})` : 'No findings.');
for (const f of findings) lines.push(`- ${f.title}`);

if (args.includes('--issues') && findings.length) {
  const titles = new Set(
    JSON.parse(
      execFileSync(
        'gh',
        ['issue', 'list', '--state', 'all', '--search', 'Upstream: in:title', '--limit', '200', '--json', 'title'],
        { encoding: 'utf8' },
      ),
    ).map((i) => i.title),
  );
  for (const f of findings) {
    if (titles.has(f.title)) {
      lines.push(`  (issue exists: ${f.title})`);
      continue;
    }
    const url = execFileSync('gh', ['issue', 'create', '--title', f.title, '--body', f.body], {
      encoding: 'utf8',
    }).trim();
    lines.push(`  opened ${url}`);
  }
}

if (args.includes('--gap-issues')) {
  try {
    lines.push(...(await runGapIssues({ apply: Boolean(process.env.GH_TOKEN) })));
  } catch (error) {
    lines.push('', '## DOMParity API gaps', '', `- failed: ${error.message}`);
    process.exitCode = 1;
  }
}

const report = `${lines.join('\n')}\n`;
process.stdout.write(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
