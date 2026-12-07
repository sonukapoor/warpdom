// Element.scrollIntoView behind the modernApis option (#10): without layout
// nothing scrolls; the argument is converted and checked as CSSOM View says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const on = () => createWindow({ modernApis: ['scrollIntoView'] });

parity('no scrollIntoView by default (#10)', (w) => ['scrollIntoView' in w.Element.prototype]);

test('scrollIntoView: on with true or its name, off otherwise (#10)', () => {
  for (const modernApis of [true, ['scrollIntoView']])
    assert.equal(typeof createWindow({ modernApis }).Element.prototype.scrollIntoView, 'function');
  assert.equal('scrollIntoView' in createWindow({ modernApis: ['dialog'] }).Element.prototype, false);
  assert.equal(on().Element.prototype.scrollIntoView.length, 0);
});

test('scrollIntoView: nothing scrolls, nothing fires, undefined is returned (#10)', async () => {
  const w = on();
  const el = w.document.body.appendChild(w.document.createElement('div'));
  const seen = [];
  w.addEventListener('scroll', () => seen.push('window'), true);
  el.addEventListener('scroll', () => seen.push('el'));
  for (const arg of [undefined, true, false, null, 'x', {}, { block: 'center', inline: 'end', behavior: 'smooth' }])
    assert.equal(el.scrollIntoView(arg), undefined);
  assert.equal(w.document.createElement('span').scrollIntoView(), undefined);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(seen, []);
  assert.equal(w.scrollY, 0);
  assert.equal(el.scrollTop, 0);
});

test('scrollIntoView: the options are checked (#10)', () => {
  const w = on();
  const el = w.document.createElement('div');
  for (const [member, value] of [
    ['behavior', 'fast'],
    ['block', 'top'],
    ['inline', 'left'],
    ['container', 'any'],
  ])
    assert.throws(() => el.scrollIntoView({ [member]: value }), { name: 'TypeError' }, member);
  // (dictionary members read in order: behavior, then block, container, inline)
  const read = [];
  const options = {};
  for (const name of ['inline', 'container', 'block', 'behavior'])
    Object.defineProperty(options, name, {
      get() {
        read.push(name);
        return undefined;
      },
    });
  el.scrollIntoView(options);
  assert.deepEqual(read, ['behavior', 'block', 'container', 'inline']);
  assert.throws(() => w.Element.prototype.scrollIntoView.call({}), { name: 'TypeError' });
  assert.throws(() => el.scrollIntoView({ block: Symbol('x') }), { name: 'TypeError' });
});
