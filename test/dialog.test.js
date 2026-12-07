// The dialog element's show(), showModal(), close() and requestClose()
// behind the modernApis option (#9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';
import { parity } from './parity.js';

const task = () => new Promise((resolve) => setTimeout(resolve, 0));
const on = () => createWindow({ modernApis: ['dialog'] });
function setup(html = '<dialog id="d"><button id="inner">x</button></dialog><button id="outer">o</button>') {
  const w = on();
  w.document.body.innerHTML = html;
  const d = w.document.getElementById('d');
  return { w, d, doc: w.document };
}
const MEMBERS = ['returnValue', 'closedBy', 'show', 'showModal', 'close', 'requestClose'];

parity('no dialog methods by default (#9)', (w) => {
  const proto = w.HTMLDialogElement.prototype;
  return ['open', ...MEMBERS].map((name) => [name, name in proto]);
});

test('dialog: on with true or its name, off otherwise (#9)', () => {
  for (const modernApis of [true, ['dialog']]) {
    const proto = createWindow({ modernApis }).HTMLDialogElement.prototype;
    for (const name of MEMBERS) assert.equal(name in proto, true, name);
  }
  const proto = createWindow({ modernApis: ['matchMedia'] }).HTMLDialogElement.prototype;
  for (const name of MEMBERS) assert.equal(name in proto, false, name);
  assert.equal('open' in proto, true);
});

test('dialog: show() opens, focuses the first focusable element; close() restores focus and fires close in a task (#9)', async () => {
  const { w, d, doc } = setup();
  const seen = [];
  d.addEventListener('close', (e) => seen.push([e.type, e.bubbles, e.cancelable, d.open]));
  doc.getElementById('outer').focus();
  d.show();
  assert.equal(d.open, true);
  assert.equal(d.hasAttribute('open'), true);
  assert.equal(doc.activeElement.id, 'inner');
  d.show();
  d.close('done');
  assert.equal(d.open, false);
  assert.equal(d.returnValue, 'done');
  assert.equal(doc.activeElement.id, 'outer');
  assert.deepEqual(seen, []);
  await task();
  assert.deepEqual(seen, [['close', false, false, false]]);
  d.close('again');
  assert.equal(d.returnValue, 'done');
  await task();
  assert.equal(seen.length, 1);
  assert.equal(w.document.defaultView, w);
});

test('dialog: the autofocus element is focused first, then the dialog itself (#9)', () => {
  const { d, doc } = setup('<dialog id="d"><input id="a"><input id="b" autofocus></dialog>');
  d.showModal();
  assert.equal(doc.activeElement.id, 'b');
  const empty = setup('<dialog id="d" tabindex="-1"><p>text</p></dialog>');
  empty.d.showModal();
  assert.equal(empty.doc.activeElement, empty.d);
});

test('dialog: showModal() and its InvalidStateErrors (#9)', () => {
  const { w, d } = setup();
  assert.equal(d.closedBy, 'none');
  d.showModal();
  assert.equal(d.open, true);
  assert.equal(d.closedBy, 'closerequest');
  d.showModal();
  assert.throws(() => d.show(), { name: 'InvalidStateError' });
  d.close();
  d.show();
  assert.throws(() => d.showModal(), { name: 'InvalidStateError' });
  d.close();
  const detached = w.document.createElement('dialog');
  assert.throws(() => detached.showModal(), { name: 'InvalidStateError' });
  detached.show();
  assert.equal(detached.open, true);
});

test('dialog: a modal dialog removed from the document is no longer modal (#9)', () => {
  const { w, d } = setup();
  d.showModal();
  d.remove();
  assert.equal(d.closedBy, 'none');
  w.document.body.append(d);
  assert.equal(d.closedBy, 'none');
  assert.throws(() => d.showModal(), { name: 'InvalidStateError' });
});

test('dialog: requestClose() fires a cancelable cancel, then closes unless it was canceled (#9)', async () => {
  const { d } = setup();
  const seen = [];
  let prevent = true;
  d.addEventListener('cancel', (e) => {
    seen.push([e.type, e.cancelable, e.bubbles]);
    if (prevent) e.preventDefault();
  });
  d.addEventListener('close', () => seen.push('close'));
  d.requestClose('ignored');
  assert.deepEqual(seen, []);
  d.showModal();
  d.requestClose('kept');
  assert.equal(d.open, true);
  assert.equal(d.returnValue, '');
  prevent = false;
  d.requestClose('result');
  assert.equal(d.open, false);
  assert.equal(d.returnValue, 'result');
  await task();
  assert.deepEqual(seen, [['cancel', true, false], ['cancel', true, false], 'close']);
});

test('dialog: returnValue and closedBy (#9)', () => {
  const { d } = setup();
  assert.equal(d.returnValue, '');
  d.returnValue = 5;
  assert.equal(d.returnValue, '5');
  d.closedBy = 'ANY';
  assert.equal(d.getAttribute('closedby'), 'ANY');
  assert.equal(d.closedBy, 'any');
  d.setAttribute('closedby', 'bogus');
  assert.equal(d.closedBy, 'none');
  d.showModal();
  assert.equal(d.closedBy, 'closerequest');
  d.setAttribute('closedby', 'none');
  assert.equal(d.closedBy, 'none');
});

test('dialog: close() without an argument keeps returnValue (#9)', () => {
  const { d } = setup();
  d.returnValue = 'kept';
  d.show();
  d.close();
  assert.equal(d.returnValue, 'kept');
});

test('dialog: focus outside the dialog stays when a non-modal dialog closes (#9)', () => {
  const { d, doc } = setup();
  d.show();
  doc.getElementById('outer').focus();
  d.close();
  assert.equal(doc.activeElement.id, 'outer');
});
