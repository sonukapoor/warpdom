// The window's attributes are its own properties (#361): Window is a
// [Global] interface, so jsdom defines its attributes on the window
// itself, as warpdom already did for its operations. Measured black box
// against jsdom 20.0.3 to 31.0.1 (with runScripts, as the test
// environments create it): the 106 event handler attributes, location,
// history, navigator, localStorage, ... are own accessors. From jsdom 21
// top and location are not configurable, and length, frames, parent,
// screen, the six bars and external are [Replaceable]: assigning one
// makes it an own data property.
import { parity } from './parity.js';

const shape = (d) =>
  d === undefined
    ? null
    : `${'get' in d ? 'accessor' : 'data'}${d.enumerable ? ' enumerable' : ''}${d.configurable ? ' configurable' : ''}${
        d.writable ? ' writable' : ''
      }${d.set ? ' setter' : ''}`;

// (interface objects are left out: warpdom's are accessors until their
// first read, jsdom's data properties; docs/differences.md. So are
// console, the environment's, and webkitURL, an interface object too)
const LAZY = new Set(['console', 'webkitURL']);
const isInterface = (name) => /^[A-Z]/.test(name) || LAZY.has(name);

// (jsdom 20's location and external have no setter, and its window, a VM
// global's proxy, ignores assignments it has no setter for, even in
// strict code; warpdom keeps those setters, and an assignment to the
// others throws there; not modeled)
const LEGACY_SETTERS = new Set(['location', 'external']);

const REPLACEABLE = [
  'length',
  'frames',
  'parent',
  'screen',
  'locationbar',
  'menubar',
  'personalbar',
  'scrollbars',
  'statusbar',
  'toolbar',
  'external',
];

for (const jsdom of [20, 21, 25, 27, 29, 30, 31]) {
  parity(
    `jsdom ${jsdom}: the window's attributes are own properties`,
    (w) => {
      const own = Object.getOwnPropertyNames(w)
        .filter((name) => !name.startsWith('_') && !isInterface(name))
        .filter((name) => 'get' in Object.getOwnPropertyDescriptor(w, name))
        .sort();
      return [
        own
          .filter((name) => !(jsdom === 20 && LEGACY_SETTERS.has(name)))
          .map((name) => [name, shape(Object.getOwnPropertyDescriptor(w, name))]),
        Object.keys(w).filter((name) => !name.startsWith('_') && !isInterface(name)).length,
        Object.hasOwn(w, 'location'),
        Object.hasOwn(w, 'onclick'),
      ];
    },
    { jsdom },
  );

  if (jsdom > 20)
    parity(
      `jsdom ${jsdom}: assigning a window attribute`,
      (w) =>
        REPLACEABLE.map((name) => {
          let result;
          try {
            w[name] = 5;
            result = w[name] === 5 ? 5 : typeof w[name];
          } catch (e) {
            result = e.name;
          }
          return [name, result, shape(Object.getOwnPropertyDescriptor(w, name))];
        }),
      { jsdom },
    );

  parity(
    `jsdom ${jsdom}: a window attribute deleted and redefined`,
    (w) => {
      const out = [];
      out.push(delete w.localStorage, typeof w.localStorage);
      Object.defineProperty(w, 'onclick', { value: 1, configurable: true });
      out.push(w.onclick, shape(Object.getOwnPropertyDescriptor(w, 'onclick')));
      return out;
    },
    { jsdom },
  );
}

// (an attribute's getter and setter act on their window, whatever this is,
// also copied to another object; before jsdom 24 the event handlers and
// the storages check this, and customElements gives undefined; jsdom 20's
// setters act on this; #390 review)
const BOUND = [
  'navigator',
  'localStorage',
  'sessionStorage',
  'location',
  'history',
  'screen',
  'length',
  'parent',
  'onclick',
  'onmessage',
  'frameElement',
  'origin',
  'event',
  'customElements',
  'performance',
];

for (const jsdom of [20, 21, 23, 24, 27, 30, 31]) {
  parity(
    `jsdom ${jsdom}: a window attribute's accessors with another this`,
    (w) => {
      const read = (f) => {
        try {
          const value = f();
          if (value === undefined || value === null) return String(value);
          return 'the window';
        } catch (e) {
          return e.name;
        }
      };
      const out = BOUND.map((name) => {
        const d = Object.getOwnPropertyDescriptor(w, name);
        const copy = {};
        Object.defineProperty(copy, name, d);
        return [
          name,
          read(() => (d.get.call({}) === w[name] ? w : undefined)),
          read(() => (copy[name] === w[name] ? w : undefined)),
        ];
      });
      for (const [name, value] of [
        ['screen', 5],
        ['origin', 'x'],
        ['onclick', null],
        ...(jsdom === 20 ? [] : [['location', '#x']]),
      ]) {
        const other = {};
        try {
          Object.getOwnPropertyDescriptor(w, name).set.call(other, value);
          out.push([name, Object.hasOwn(other, name), name === 'location' ? w.location.hash : w[name] === value]);
        } catch (e) {
          out.push([name, e.name]);
        }
      }
      return out;
    },
    { jsdom },
  );
}
