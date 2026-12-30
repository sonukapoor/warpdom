// The WPT runner's engines (wpt/lib/engines.mjs): warpdom runs with the
// profile of the jsdom it is compared with, the one installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test("WPT: warpdom's window follows the installed jsdom's profile", () => {
  const installed = createRequire(import.meta.url)('jsdom/package.json').version;
  // (in a child process: the engine installs the window on the global)
  const script = `
    const { createEngine } = await import(${JSON.stringify(new URL('../wpt/lib/engines.mjs', import.meta.url).href)});
    const { S } = await import(${JSON.stringify(new URL('../src/internal.js', import.meta.url).href)});
    await createEngine('warpdom', { url: 'http://web-platform.test:8000/a.html', warpdomDir: ${JSON.stringify(root)}, log() {} });
    console.log(globalThis.document[S].window[S].compat.version);
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });
  assert.equal(out.trim(), installed);
});

test('WPT: the versions line names each run, and each WPT commit only when they differ', async () => {
  const { versionsLine } = await import('../wpt/lib/summary.mjs');
  const w = { engine: 'warpdom', warpdomCommit: 'abcdef1234567', jsdomProfile: '31.3.0', wptCommit: '1111111111aa' };
  const j = { engine: 'jsdom', engineVersion: '31.3.0', warpdomCommit: 'abcdef1234567', wptCommit: '1111111111aa' };
  assert.equal(
    versionsLine([{ meta: w }, { meta: j }]),
    'Versions: warpdom abcdef1234 (jsdom 31.3.0 profile), jsdom 31.3.0; WPT 1111111111',
  );
  assert.equal(
    versionsLine([{ meta: w }, { meta: { ...j, wptCommit: '2222222222bb' } }]),
    'Versions: warpdom abcdef1234 (jsdom 31.3.0 profile) (WPT 1111111111), jsdom 31.3.0 (WPT 2222222222)',
  );
});

// merge.mjs on two results files: whether it merges them.
async function merges(metaA, metaB) {
  const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'warpdom-wpt-merge-'));
  try {
    writeFileSync(join(dir, 'a.json'), JSON.stringify({ meta: metaA, results: { x: {} } }));
    writeFileSync(join(dir, 'b.json'), JSON.stringify({ meta: metaB, results: { y: {} } }));
    const merge = fileURLToPath(new URL('../wpt/merge.mjs', import.meta.url));
    try {
      execFileSync(process.execPath, [merge, join(dir, 'out.json'), join(dir, 'a.json'), join(dir, 'b.json')], {
        stdio: 'pipe',
      });
    } catch {
      return false;
    }
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')).results), ['x', 'y']);
    return true;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('WPT: merging takes a result without jsdomProfile and one with null as the same', async () => {
  const meta = { engine: 'jsdom', engineVersion: '30.1.2', warpdomCommit: 'a', wptCommit: 'b' };
  assert.equal(await merges(meta, { ...meta, jsdomProfile: null }), true);
});

test('WPT: merging refuses warpdom results run with different jsdom profiles', async () => {
  const meta = { engine: 'warpdom', engineVersion: null, warpdomCommit: 'a', wptCommit: 'b' };
  const on = (jsdomProfile) => ({ ...meta, jsdomProfile });
  assert.equal(await merges(on('31.3.0'), on('31.3.0')), true);
  assert.equal(await merges(on('31.3.0'), on('30.1.2')), false);
  assert.equal(await merges(meta, on('31.3.0')), false);
});
