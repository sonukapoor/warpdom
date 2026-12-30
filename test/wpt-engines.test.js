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
