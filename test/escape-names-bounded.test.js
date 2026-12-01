// Names with many hex escapes that are then rejected are read in bounded
// time: each escape takes its hex digits in one way only (#387 review;
// 9 escapes took ~100 ms and each one more ~6 times longer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindow } from '../src/node.js';

const NAME = `a${'\\123456'.repeat(40)}!`;

test('a style() name with many escapes, rejected (jsdom 31)', { timeout: 5000 }, () => {
  const d = createWindow({ jsdom: '31.0.1' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = `@container style(${NAME}) { }`;
  assert.equal(d.styleSheets[0].cssRules[0].conditionText, `style(${NAME})`);
});

test('a namespace prefix with many escapes, rejected (jsdom 28)', { timeout: 5000 }, () => {
  const d = createWindow({ jsdom: '28.1.0' }).document;
  d.head.innerHTML = '<style></style>';
  d.head.firstChild.textContent = `@namespace ns url(x); ${NAME}|p { } q { }`;
  assert.deepEqual(
    [...d.styleSheets[0].cssRules].map((r) => r.selectorText ?? null),
    [null, 'q'],
  );
});
