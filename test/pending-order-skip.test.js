// A longhand pending from var() shorthands (border: var(--b)) and no
// longhand declared as itself: no pending/direct pair to order, which the
// cascade skips (#123); with one declared later, the order decides as
// before. Black box against jsdom 28.1 to 31.
import { parity } from './parity.js';

const SHEETS = [
  '.c { border: var(--b) } .c.d { border: var(--e) !important }',
  '.c { border: var(--b) !important } .c { padding: var(--p) }',
  '.c { border: var(--b) } .c { border-top-width: 3px }',
  '.c { border: var(--b) !important } .c { border-top-width: 3px !important }',
];

for (const jsdom of [28, 29, 30, '30.1.3', 31])
  parity(
    `jsdom ${jsdom}: a longhand pending from var() shorthands, with and without one declared as itself`,
    (w) => {
      const d = w.document;
      return SHEETS.map((css) => {
        d.head.innerHTML = `<style>${css}</style>`;
        d.body.innerHTML = '<div class="c d" style="--b: 1px solid; --e: 2px solid; --p: 4px"></div>';
        const style = w.getComputedStyle(d.body.firstChild);
        return [style.borderTopWidth, style.borderBottomWidth, style.paddingTop];
      });
    },
    { jsdom },
  );
