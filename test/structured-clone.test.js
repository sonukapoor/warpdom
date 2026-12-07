// window.structuredClone behind the modernApis option (#12): the structured
// clone algorithm of HTML, in the window's realm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const on = () => createWindow({ modernApis: ['structuredClone'] });

parity('no structuredClone on the window by default (#12)', (w) => [typeof w.structuredClone]);

test('structuredClone: on with true or its name, off otherwise (#12)', () => {
  for (const modernApis of [true, ['structuredClone']])
    assert.equal(typeof createWindow({ modernApis }).structuredClone, 'function');
  assert.equal('structuredClone' in createWindow({ modernApis: ['dialog'] }), false);
  const w = on();
  assert.equal(w.structuredClone.length, 1);
  assert.throws(() => w.structuredClone(), { name: 'TypeError' });
});

test('structuredClone: JavaScript values, with identity and cycles kept (#12)', () => {
  const { structuredClone: clone } = on();
  for (const v of [undefined, null, true, 0, -0, NaN, 1.5, 'text', 10n]) assert.ok(Object.is(clone(v), v), String(v));
  const shared = { s: 1 };
  const input = { a: [1, , 3], shared, again: shared, date: new Date(5), re: /x+/gi, map: new Map([[shared, 'v']]) };
  input.self = input;
  input.set = new Set([shared, 2]);
  input.boxed = [Object(true), Object(2), Object('s'), Object(3n)];
  const out = clone(input);
  assert.notEqual(out, input);
  assert.equal(out.self, out);
  assert.equal(out.shared, out.again);
  assert.notEqual(out.shared, shared);
  assert.deepEqual(out.a, [1, , 3]);
  assert.equal(1 in out.a, false);
  assert.equal(out.date.getTime(), 5);
  assert.equal(out.re.source, 'x+');
  assert.equal(out.re.flags, 'gi');
  assert.equal(out.map.get(out.shared), 'v');
  assert.equal(out.set.has(out.shared), true);
  assert.deepEqual(
    out.boxed.map((b) => [typeof b, b.valueOf()]),
    [
      ['object', true],
      ['object', 2],
      ['object', 's'],
      ['object', 3n],
    ],
  );
  // (own enumerable string keys only; getters run; prototypes not kept)
  class Point {
    constructor() {
      this.x = 1;
    }
    get y() {
      return 2;
    }
  }
  const p = clone(Object.defineProperty(new Point(), 'hidden', { value: 1, enumerable: false }));
  assert.equal(Object.getPrototypeOf(p), Object.prototype);
  assert.deepEqual(Object.keys(p), ['x']);
  assert.deepEqual(
    clone({
      get g() {
        return 7;
      },
      [Symbol('s')]: 1,
    }),
    { g: 7 },
  );
});

test('structuredClone: buffers, views and transfer (#12)', () => {
  const { structuredClone: clone } = on();
  const buffer = new ArrayBuffer(8);
  const bytes = new Uint8Array(buffer, 2, 4);
  bytes.set([1, 2, 3, 4]);
  const out = clone({ buffer, bytes, view: new DataView(buffer, 1, 2) });
  assert.equal(out.bytes.buffer, out.buffer);
  assert.equal(out.view.buffer, out.buffer);
  assert.deepEqual([...out.bytes], [1, 2, 3, 4]);
  assert.equal(out.bytes.byteOffset, 2);
  assert.equal(out.view.byteLength, 2);
  assert.notEqual(out.buffer, buffer);
  const resizable = new ArrayBuffer(2, { maxByteLength: 16 });
  assert.equal(clone(resizable).maxByteLength, 16);
  const moved = new Uint8Array([9, 8]).buffer;
  const result = clone(moved, { transfer: [moved] });
  assert.equal(moved.byteLength, 0);
  assert.equal(moved.detached, true);
  assert.deepEqual([...new Uint8Array(result)], [9, 8]);
  assert.throws(() => clone(moved), { name: 'DataCloneError' });
  const twice = new ArrayBuffer(1);
  assert.throws(() => clone(twice, { transfer: [twice, twice] }), { name: 'DataCloneError' });
  assert.equal(twice.detached, false);
  assert.throws(() => clone(1, { transfer: [{}] }), { name: 'DataCloneError' });
  assert.throws(() => clone(1, { transfer: 5 }), { name: 'TypeError' });
});

test('structuredClone: errors (#12)', () => {
  const { structuredClone: clone } = on();
  const error = clone(new RangeError('bad', { cause: 'x' }));
  assert.equal(error.name, 'RangeError');
  assert.equal(error.message, 'bad');
  assert.ok(error instanceof RangeError);
  assert.equal(typeof error.stack, 'string');
  const custom = new Error('m');
  custom.name = 'Custom';
  assert.equal(clone(custom).name, 'Error');
  const exception = clone(new DOMException('gone', 'NotFoundError'));
  assert.equal(exception.name, 'NotFoundError');
  assert.equal(exception.message, 'gone');
  assert.ok(exception instanceof DOMException);
});

test('structuredClone: what cannot be cloned throws a DataCloneError (#12)', () => {
  const w = on();
  const clone = w.structuredClone;
  for (const v of [
    () => {},
    Symbol('s'),
    Object(Symbol('s')),
    w.document.body,
    w.document,
    new w.Event('x'),
    w,
    { f() {} },
  ])
    assert.throws(() => clone(v), { name: 'DataCloneError' });
  assert.throws(() => clone(new WeakMap()), { name: 'DataCloneError' });
  assert.throws(() => clone(Promise.resolve()), { name: 'DataCloneError' });
});

test('structuredClone: Blob, File and DOMRect (#12)', async () => {
  const w = on();
  const blob = w.structuredClone(new w.Blob(['hi'], { type: 'text/plain' }));
  assert.ok(blob instanceof w.Blob);
  assert.equal(blob.type, 'text/plain');
  assert.equal(await blob.text(), 'hi');
  const file = w.structuredClone(new w.File(['x'], 'a.txt', { lastModified: 7 }));
  assert.ok(file instanceof w.File);
  assert.equal(file.name, 'a.txt');
  assert.equal(file.lastModified, 7);
  const rect = w.structuredClone(new w.DOMRect(1, 2, 3, 4));
  assert.ok(rect instanceof w.DOMRect);
  assert.deepEqual([rect.x, rect.y, rect.width, rect.height], [1, 2, 3, 4]);
  const readOnly = w.structuredClone(new w.DOMRectReadOnly(1, 2, 3, 4));
  assert.equal(readOnly.constructor, w.DOMRectReadOnly);
});
