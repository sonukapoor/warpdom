// window.structuredClone (HTML 2.7, structured serialization and
// deserialization in one pass), behind the modernApis option (#12): values
// are told apart by their internal slots (brand checks that work across
// realms, not instanceof), and the clone is made with the window's realm's
// constructors (the VM context's under Jest), so instanceof Array holds in
// the test. Identity and cycles are kept (the memory map).
import { S, domError } from './internal.js';
import { realmOf } from './encoding.js';
import { blobData, makeBlob, makeFile } from './file-reader.js';
import { rectData } from './layout.js';

const call = (fn, value) => {
  try {
    fn.call(value);
    return true;
  } catch {
    return false;
  }
};
const getter = (proto, name) => Object.getOwnPropertyDescriptor(proto, name).get;
const BOOLEAN_VALUE = Boolean.prototype.valueOf;
const NUMBER_VALUE = Number.prototype.valueOf;
const STRING_VALUE = String.prototype.valueOf;
const BIGINT_VALUE = BigInt.prototype.valueOf;
const SYMBOL_VALUE = Symbol.prototype.valueOf;
const DATE_TIME = Date.prototype.getTime;
const REGEXP_SOURCE = getter(RegExp.prototype, 'source');
const REGEXP_FLAGS = getter(RegExp.prototype, 'flags');
// Buffer and view metadata through the intrinsic getters, not properties a
// value can shadow with its own.
const BUFFER_LENGTH = getter(ArrayBuffer.prototype, 'byteLength');
const BUFFER_RESIZABLE = getter(ArrayBuffer.prototype, 'resizable');
const BUFFER_MAX_LENGTH = getter(ArrayBuffer.prototype, 'maxByteLength');
const BUFFER_DETACHED = getter(ArrayBuffer.prototype, 'detached');
const BUFFER_TRANSFER = ArrayBuffer.prototype.transfer;
const TYPED_ARRAY = Object.getPrototypeOf(Uint8Array.prototype);
const VIEW_BUFFER = getter(TYPED_ARRAY, 'buffer');
const VIEW_OFFSET = getter(TYPED_ARRAY, 'byteOffset');
const VIEW_LENGTH = getter(TYPED_ARRAY, 'length');
const DATA_VIEW_BUFFER = getter(DataView.prototype, 'buffer');
const DATA_VIEW_OFFSET = getter(DataView.prototype, 'byteOffset');
const DATA_VIEW_LENGTH = getter(DataView.prototype, 'byteLength');
const SHARED_LENGTH =
  typeof SharedArrayBuffer === 'function' ? getter(SharedArrayBuffer.prototype, 'byteLength') : null;
const MAP_SIZE = getter(Map.prototype, 'size');
const SET_SIZE = getter(Set.prototype, 'size');
const TYPED_ARRAY_TAG = getter(TYPED_ARRAY, Symbol.toStringTag);
const ERROR_NAMES = new Set([
  'Error',
  'EvalError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'TypeError',
  'URIError',
]);
const isError = (value) =>
  typeof Error.isError === 'function'
    ? Error.isError(value)
    : Object.prototype.toString.call(value) === '[object Error]';
const isBuffer = (value) => call(BUFFER_LENGTH, value);
const isDetached = (buffer) => BUFFER_DETACHED.call(buffer);

const callWithKey = (fn, value) => {
  try {
    fn.call(value, {});
    return true;
  } catch {
    return false;
  }
};
// Objects with internal slots structuredClone does not serialize. (The
// Promise probe passes a rejection handler, so probing a rejected promise
// leaves no unhandled rejection behind.)
const WEAK_MAP_HAS = WeakMap.prototype.has;
const WEAK_SET_HAS = WeakSet.prototype.has;
const WEAK_REF_DEREF = typeof WeakRef === 'function' ? WeakRef.prototype.deref : null;
const ignore = () => {};
const PROMISE_THEN_SLOT = (value) => {
  try {
    Promise.prototype.then.call(value, undefined, ignore);
    return true;
  } catch {
    return false;
  }
};
function isOther(value) {
  return (
    callWithKey(WEAK_MAP_HAS, value) ||
    callWithKey(WEAK_SET_HAS, value) ||
    (WEAK_REF_DEREF !== null && call(WEAK_REF_DEREF, value)) ||
    PROMISE_THEN_SLOT(value)
  );
}

function describe(value) {
  if (typeof value === 'symbol' || typeof value === 'function') return String(value);
  const name = value?.constructor?.name;
  return `${typeof name === 'string' && name !== '' ? name : 'Object'} object`;
}
const cannotClone = (value) =>
  domError(
    `Failed to execute 'structuredClone' on 'Window': ${describe(value)} could not be cloned.`,
    'DataCloneError',
  );

function cloneBuffer(R, buffer) {
  if (isDetached(buffer))
    throw domError(
      "Failed to execute 'structuredClone' on 'Window': An ArrayBuffer is detached and could not be cloned.",
      'DataCloneError',
    );
  const length = BUFFER_LENGTH.call(buffer);
  const out = BUFFER_RESIZABLE.call(buffer)
    ? new R.ArrayBuffer(length, { maxByteLength: BUFFER_MAX_LENGTH.call(buffer) })
    : new R.ArrayBuffer(length);
  new Uint8Array(out).set(new Uint8Array(buffer, 0, length));
  return out;
}

function cloneValue(window, R, value, memory) {
  if (typeof value === 'symbol') throw cannotClone(value);
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return value;
  const seen = memory.get(value);
  if (seen !== undefined) return seen;
  if (typeof value === 'function') throw cannotClone(value);
  let out;
  // Primitive wrappers, Date, RegExp.
  if (call(BOOLEAN_VALUE, value)) out = R.Object(BOOLEAN_VALUE.call(value));
  else if (call(NUMBER_VALUE, value)) out = R.Object(NUMBER_VALUE.call(value));
  else if (call(BIGINT_VALUE, value)) out = R.Object(BIGINT_VALUE.call(value));
  else if (call(STRING_VALUE, value)) out = R.Object(STRING_VALUE.call(value));
  else if (call(SYMBOL_VALUE, value)) throw cannotClone(value);
  else if (call(DATE_TIME, value)) out = new R.Date(DATE_TIME.call(value));
  else if (call(REGEXP_SOURCE, value)) out = new R.RegExp(REGEXP_SOURCE.call(value), REGEXP_FLAGS.call(value));
  // Buffers and views (a view's buffer is cloned through the memory map, so
  // views of one buffer share the clone).
  else if (isBuffer(value)) out = cloneBuffer(R, value);
  else if (SHARED_LENGTH !== null && call(SHARED_LENGTH, value)) throw cannotClone(value);
  else if (ArrayBuffer.isView(value)) {
    const tag = TYPED_ARRAY_TAG.call(value);
    if (tag === undefined) {
      const buffer = cloneValue(window, R, DATA_VIEW_BUFFER.call(value), memory);
      out = new R.DataView(buffer, DATA_VIEW_OFFSET.call(value), DATA_VIEW_LENGTH.call(value));
    } else {
      const buffer = cloneValue(window, R, VIEW_BUFFER.call(value), memory);
      out = new R[tag](buffer, VIEW_OFFSET.call(value), VIEW_LENGTH.call(value));
    }
  } else if (call(MAP_SIZE, value)) {
    out = new R.Map();
    memory.set(value, out);
    // (the entries as they are now; those added while cloning are not)
    const entries = [...Map.prototype.entries.call(value)];
    for (const [k, v] of entries) out.set(cloneValue(window, R, k, memory), cloneValue(window, R, v, memory));
    return out;
  } else if (call(SET_SIZE, value)) {
    out = new R.Set();
    memory.set(value, out);
    const items = [...Set.prototype.values.call(value)];
    for (const v of items) out.add(cloneValue(window, R, v, memory));
    return out;
  } else if (value instanceof DOMException) out = new DOMException(value.message, value.name);
  else if (isError(value)) out = cloneError(R, value);
  // Platform objects: Blob and File, DOMRect and DOMRectReadOnly; the
  // others (nodes, events, windows) cannot be cloned.
  else if (blobData(value) !== undefined) {
    const d = blobData(value);
    out =
      d.name === undefined
        ? makeBlob(window, d.bytes, d.type)
        : makeFile(window, d.bytes, d.name, d.type, d.lastModified);
  } else if (rectData(value) !== undefined) {
    const d = rectData(value);
    out = new (window[S].interfaceObject(d.readOnly ? 'DOMRectReadOnly' : 'DOMRect'))(d.x, d.y, d.width, d.height);
  } else if (value[S] !== undefined) throw cannotClone(value);
  else if (Array.isArray(value)) {
    out = new R.Array(value.length);
    memory.set(value, out);
    copyProperties(window, R, value, out, memory);
    return out;
  } else {
    // Other objects with internal slots (Promise, WeakMap, WeakSet,
    // WeakRef) cannot be cloned; ordinary objects can.
    if (isOther(value)) throw cannotClone(value);
    out = new R.Object();
    memory.set(value, out);
    copyProperties(window, R, value, out, memory);
    return out;
  }
  memory.set(value, out);
  return out;
}

// Own enumerable string-keyed properties, read with [[Get]] in order and
// defined as data properties (CreateDataProperty: an own "__proto__" stays
// an own property, and no inherited setter runs).
function copyProperties(window, R, value, out, memory) {
  for (const key of Object.keys(value)) {
    if (!Object.prototype.propertyIsEnumerable.call(value, key)) continue;
    Object.defineProperty(out, key, {
      value: cloneValue(window, R, value[key], memory),
      writable: true,
      enumerable: true,
      configurable: true,
    });
  }
}

// An Error: its name if one of the standard ones (else Error), its message
// when it has its own, and its stack.
function cloneError(R, value) {
  const name = value.name;
  const kind = ERROR_NAMES.has(name) ? name : 'Error';
  const message = Object.getOwnPropertyDescriptor(value, 'message');
  const out = new R[kind]();
  if (message !== undefined && 'value' in message)
    Object.defineProperty(out, 'message', { value: String(message.value), writable: true, configurable: true });
  const stack = value.stack;
  if (typeof stack === 'string')
    Object.defineProperty(out, 'stack', { value: stack, writable: true, configurable: true });
  return out;
}

// StructuredSerializeOptions.transfer: a sequence of objects, here only
// ArrayBuffers (no MessagePorts or other transferables).
function transferList(options) {
  if (options === undefined || options === null) return [];
  if (typeof options !== 'object' && typeof options !== 'function')
    throw new TypeError(
      "Failed to execute 'structuredClone' on 'Window': The provided value is not of type 'StructuredSerializeOptions'.",
    );
  const transfer = options.transfer;
  if (transfer === undefined) return [];
  if (transfer === null || typeof transfer !== 'object' || typeof transfer[Symbol.iterator] !== 'function')
    throw new TypeError(
      "Failed to execute 'structuredClone' on 'Window': Failed to read the 'transfer' property from 'StructuredSerializeOptions': The provided value cannot be converted to a sequence.",
    );
  const list = [...transfer];
  const seen = new Set();
  for (const item of list) {
    if (item === null || (typeof item !== 'object' && typeof item !== 'function'))
      throw new TypeError(
        "Failed to execute 'structuredClone' on 'Window': Failed to read the 'transfer' property from 'StructuredSerializeOptions': The provided value is not an object.",
      );
    if (!isBuffer(item)) throw cannotClone(item);
    if (seen.has(item))
      throw domError(
        "Failed to execute 'structuredClone' on 'Window': ArrayBuffer at index 1 is a duplicate of an earlier ArrayBuffer.",
        'DataCloneError',
      );
    if (isDetached(item))
      throw domError("Failed to execute 'structuredClone' on 'Window': An ArrayBuffer is detached.", 'DataCloneError');
    seen.add(item);
  }
  return list;
}

export function structuredClone(window, args) {
  if (args.length === 0)
    throw new TypeError("Failed to execute 'structuredClone' on 'Window': 1 argument required, but only 0 present.");
  const R = realmOf(window);
  const transfer = transferList(args[1]);
  const memory = new Map();
  // Transferred buffers: the clone takes their bytes, they are detached
  // once the whole value is cloned (nothing changes if cloning throws).
  for (const buffer of transfer) memory.set(buffer, cloneBuffer(R, buffer));
  const out = cloneValue(window, R, args[0], memory);
  for (const buffer of transfer) BUFFER_TRANSFER.call(buffer);
  return out;
}
