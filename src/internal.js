// Internal node state, kept off the public surface: one record per node under
// a module-private symbol, so it is invisible to Object.keys, for...in and
// serializers, and cannot collide with test code.
//
// The tree is linked nodes: every node knows its parent, first and last
// child, previous and next sibling, and its child count, so navigation,
// insertion and removal are O(1). `rev` counts changes to a node's child
// list (for cached child arrays); the owner document's `treeRev` counts
// every change in its trees (for live collections). Connected elements with
// an id are indexed per document, so getElementById is O(1).
export const S = Symbol('warpdom');

// Window operations that act differently when called without a this value:
// a Window.prototype method -> its variant for such calls; the window's own
// operation made from it (window.js installGlobalOperations) -> { method,
// thisless }, for globals that keep bare calls without one (vitest.js
// installWindow).
export const THISLESS = new WeakMap();

// The internal state of objects other than nodes (events, FormData,
// AbortSignal, style declarations, ...) is invisible even to reflection:
// Jest's and Vitest's deep equality and pretty-format walk own enumerable
// symbol keys, so an own [S] property made toEqual compare (and snapshots
// print) the state, where jsdom's objects show none. The state is a private
// field stamped onto the object (Object.defineProperty with enumerable:
// false cost 65 ns per object, more than a whole new Event). A slot gives:
//   descriptor  an accessor for S on the interface's prototype, so
//               `obj[S] = record` and `obj[S]` work unchanged (createWindow
//               installs it on most interfaces, see hidesState);
//   get, init   direct access for hot code (events, style declarations):
//               through the accessor each read costs 2-4 ns more. get throws
//               a TypeError for other objects, as state() does; init is for
//               new objects only (it throws if the field exists: checking
//               first made new Event 35% slower);
//   has         whether a value has the field, without throwing (a
//               brand check: Location's members).
// Nodes keep the plain property, the fastest for the hottest objects: test
// frameworks compare and print nodes as DOM nodes (isEqualNode, the
// DOMElement plugin), and clones, which Jest's messages walk, hide it
// (cloneNode).
export function hiddenSlot() {
  class Through {
    constructor(object) {
      return object;
    }
  }
  class Slot extends Through {
    #state;
    constructor(object, value) {
      super(object);
      this.#state = value;
    }
    static get = (object) => object.#state;
    static has = (object) => Object(object) === object && #state in object;
    static init = (object, value) => {
      new Slot(object, value);
    };
    static descriptor = {
      get() {
        return #state in this ? this.#state : undefined;
      },
      set(value) {
        if (#state in this) this.#state = value;
        else new Slot(this, value);
      },
      enumerable: false,
      configurable: true,
    };
  }
  return Slot;
}
export const HIDDEN_STATE = hiddenSlot().descriptor;

export const ELEMENT_NODE = 1;
export const TEXT_NODE = 3;
export const CDATA_SECTION_NODE = 4;
export const PROCESSING_INSTRUCTION_NODE = 7;
export const COMMENT_NODE = 8;
export const DOCUMENT_NODE = 9;
export const DOCUMENT_TYPE_NODE = 10;
export const DOCUMENT_FRAGMENT_NODE = 11;

export const HTML_NS = 'http://www.w3.org/1999/xhtml';
export const SVG_NS = 'http://www.w3.org/2000/svg';

// Change notifications for MutationObserver (set by mutation.js). Called only
// when the document has observers: see observed().
export const hooks = {
  childList: null,
  attribute: null,
  characterData: null,
  removed: null,
  // A node removed, once a modal dialog was opened (modern-apis.js): those
  // no longer connected stop being modal.
  dialogs: null,
  activation: null,
  frames: null,
  slots: null,
  // Script elements becoming connected (scripts.js); called only in
  // documents that have had a script element made by script.
  scripts: null,
  // Live range updates (ranges.js); called only when a document has live ranges.
  rangeInsert: null,
  rangeRemove: null,
  rangeReplaceData: null,
  rangeAdopt: null,
  // NodeIterator pre-removing steps (traversal.js); called only when a
  // document has node iterators.
  nodeIteratorRemove: null,
  // Document named properties (document-named.js); insertions are
  // reported only in documents that have owned an element that can be one
  // (namedCandidates), removals only while the document has named elements.
  named: null,
  // Custom element reactions (custom-elements.js); set once something is defined.
  ce: null,
  // Evaluate media queries and report changes (modern-apis.js): set once
  // matchMedia made a list; called at the rendering update and after a
  // resize event at a window.
  mediaQueries: null,
  // The ResizeObserver and IntersectionObserver steps of the rendering
  // update (modern-apis.js): set once an element was observed.
  renderObservers: null,
  // Web Animations' "update animations and send events" step of the
  // rendering update (animations.js): set once an animation needed a
  // frame; returns whether another frame is due.
  animations: null,
  // Windows of removed iframes so far (frames.js): while there are none,
  // dispatch does not look for targets whose document is not fully active.
  discardedWindows: 0,
  // Blob data and File creation (file-reader.js), for FormData (forms.js).
  blobs: null,
  // Radio button groups on insertion (forms.js); called only in documents
  // that have had a checked radio button (checkedRadios).
  radios: null,
  // HTMLFormElement and HTMLSelectElement objects with indexed properties
  // (forms.js).
  indexedElement: null,
};

// Runs fn as one custom element reactions scope (a [CEReactions] operation
// made of several tree changes), or directly when nothing is defined.
export const reactionScope = (fn, a, b, c, d) => (hooks.ce === null ? fn(a, b, c, d) : hooks.ce.scope(fn, a, b, c, d));

// The live ranges of a document, if any (a Set of WeakRefs, see ranges.js).
const hasRanges = (doc) => {
  const r = doc[S].ranges;
  return r !== undefined && r.size !== 0;
};

const ownerDocument = (node) => (node[S].type === DOCUMENT_NODE ? node : node[S].doc);
export const observed = (node) => ownerDocument(node)[S].observerCount > 0;

// The setter of a window's own data property that is made on first read
// (interface objects, Image, console, webkitURL, ...: an accessor until
// then). It does what assigning the data property does: on the window,
// define(value, name) replaces the accessor (define returns false when the
// accessor was made non-configurable before the first read: lockedWrite);
// with any other receiver (an
// object that inherits from the window: Object.create(window).Image = x;
// any object: super.Image = x in a method called on it, Reflect.set(window,
// 'Image', x, {})) the receiver gets or updates its own property as with
// jsdom's data properties (black box, 20.0.3 to 30.1.3), see
// assignThrough.
export function lazyDataSetter(window, name, define) {
  const set = function (value) {
    if (this !== window) assignThrough(window, this, name, value, set, define);
    else if (!define(value, name)) lockedWrite(window, name, value, set);
  };
  return set;
}

// A window member made on first read whose accessor was made non-configurable
// before that read (Object.defineProperty(window, 'Image', { configurable:
// false }), Object.seal or Object.freeze on the window) cannot become the
// data property jsdom has (#160). It then keeps its value here: the getter
// returns the value made on the first read (or assigned before it), the
// same each time, and assigning on the window (or through a proxy over it)
// replaces it, as for jsdom's data property, which stays writable unless the
// window was frozen (black box, jsdom 20.0.3 to 30.1.3). Only these paths
// look here: a getter or setter whose define succeeded never does.
const lockedMembers = new WeakMap();

// A getter's first step for a member whose making is not free (Image's
// constructor, the host's WebSocket): the value kept for a locked member,
// or NOT_LOCKED, so a locked read does not make the value again.
export const NOT_LOCKED = Symbol('not locked');
export function lockedValue(window, name) {
  const values = lockedMembers.get(window);
  return values !== undefined && values.has(name) ? values.get(name) : NOT_LOCKED;
}

// The getter's part: made is the value the getter made (or found).
export function lockedRead(window, name, made) {
  let values = lockedMembers.get(window);
  if (values === undefined) lockedMembers.set(window, (values = new Map()));
  if (!values.has(name)) values.set(name, made);
  return values.get(name);
}

// The setter's part, when define failed on the window. The window's member is
// still the locked accessor (set is its setter): a frozen window's data
// property would be read-only, so the assignment fails, as a strict-mode one
// does (a setter cannot return false, see assignThrough). Anything else that
// made define fail (the setter called on the window through a copy of the
// accessor, the window's member since replaced by a non-configurable one)
// fails as defining it does. onLock, when given, is told that a value was
// kept (window.js's interface getters look here only after that).
export function lockedWrite(window, name, value, set, onLock) {
  const current = Reflect.getOwnPropertyDescriptor(window, name);
  if (current === undefined || current.set !== set) {
    throw new TypeError(`Cannot redefine property: ${String(name)}`);
  }
  if (Object.isFrozen(window)) {
    throw new TypeError(`Cannot assign to read only property '${String(name)}' of object '[object Window]'`);
  }
  let values = lockedMembers.get(window);
  if (values === undefined) lockedMembers.set(window, (values = new Map()));
  values.set(name, value);
  onLock?.();
}

// The part of that for a receiver other than the window. The window's member is
// made first (as on a read; set is its setter, so a member replaced since is
// left alone, and so is one made non-configurable before its first read, which
// cannot become the data property), so the receiver sees what it sees once the
// member is made: a proxy over the window, or one whose descriptor trap reads
// the member, shows the data property; a copy of the accessor stays an accessor
// (#98). Then this is OrdinarySet's receiver step, whatever the receiver
// inherits from (its prototypes are not looked at, so a proxy's getPrototypeOf
// trap is not called): an own writable data property of the receiver gets the
// value and keeps its flags; a read-only or accessor own property, a new
// property on a non-extensible receiver or a primitive receiver is a failed
// assignment. A setter cannot return that failure, so it throws a TypeError, as
// a strict-mode assignment to the data property does (sloppy code and
// Reflect.set get false there instead; see PLAN.md, #96).
export function assignThrough(window, receiver, name, value, set, define, onLock) {
  if (receiver === null || (typeof receiver !== 'object' && typeof receiver !== 'function')) {
    throw new TypeError(`Cannot create property '${String(name)}' on ${typeof receiver} '${String(receiver)}'`);
  }
  const current = Reflect.getOwnPropertyDescriptor(window, name);
  const locked = current !== undefined && current.set === set && !current.configurable;
  if (current !== undefined && current.set === set && !locked) define(current.get.call(window), name);
  // A member locked before its first read (lockedWrite): a frozen window's
  // read-only data property fails the assignment for every receiver, before
  // the receiver step (jsdom 28.1.0 and 30.1.3).
  if (locked && Object.isFrozen(window)) {
    throw new TypeError(`Cannot assign to read only property '${String(name)}' of object '[object Window]'`);
  }
  const own = Reflect.getOwnPropertyDescriptor(receiver, name);
  if (locked && own !== undefined && own.set === set && !own.configurable) {
    // The receiver is a proxy over the window (or holds a locked copy of the
    // accessor, which this cannot tell apart). jsdom's receiver step defines
    // { value } on it: a proxy's defineProperty trap decides (black box, jsdom
    // 20.0.3 to 30.1.3). Forwarded to the window, that would replace its data
    // property, but the locked accessor rejects { value }, so false is also
    // what a trap returning false gives: defining {} (which the accessor
    // accepts) tells them apart, at the cost of a second trap call. A trap
    // returning true leaves the window's member as it is; the proxy then
    // reports { value } incompatible with its target's accessor (a TypeError),
    // which the {} definition, accepted, tells apart from a trap's own error.
    let defined;
    try {
      defined = Reflect.defineProperty(receiver, name, { value });
    } catch (error) {
      if (!(error instanceof TypeError) || !Reflect.defineProperty(receiver, name, {})) throw error;
      return;
    }
    if (!defined && !Reflect.defineProperty(receiver, name, {})) {
      throw new TypeError(`'defineProperty' on proxy: trap returned falsish for property '${String(name)}'`);
    }
    lockedWrite(window, name, value, set, onLock);
  } else if (own === undefined) {
    if (!Reflect.defineProperty(receiver, name, { value, writable: true, enumerable: true, configurable: true })) {
      throw new TypeError(`Cannot add property ${String(name)}, object is not extensible`);
    }
  } else if (!('value' in own)) {
    throw new TypeError(`Cannot redefine property: ${String(name)}`);
  } else if (!own.writable || !Reflect.defineProperty(receiver, name, { value })) {
    throw new TypeError(`Cannot assign to read only property '${String(name)}' of object`);
  }
}

export function state(node) {
  const s = node != null ? node[S] : undefined;
  if (!s) throw new TypeError('Illegal invocation');
  return s;
}

// WebIDL: an operation called with fewer arguments than it requires throws
// a TypeError. Callers test the last required argument for undefined first,
// so the common path never reads arguments.length.
export function tooFewArguments(iface, method, required, present) {
  throw new TypeError(
    `Failed to execute '${method}' on '${iface}': ${required} argument${required > 1 ? 's' : ''} required, but only ${present} present.`,
  );
}

// The callback argument of an iterable's forEach (FormData, URLSearchParams,
// Headers), with jsdom's messages.
export function checkForEachCallback(callback, present) {
  if (present < 1)
    throw new TypeError("Failed to execute 'forEach' on 'iterable': 1 argument required, but only 0 present.");
  if (typeof callback !== 'function')
    throw new TypeError(
      "Failed to execute 'forEach' on 'iterable': The callback provided as parameter 1 is not a function",
    );
}

export function initNode(node, type, doc, extra) {
  node[S] = {
    type,
    doc,
    parent: null,
    first: null,
    last: null,
    prev: null,
    next: null,
    count: 0,
    rev: 0,
    ...extra,
  };
  return node;
}

// ASCII lowercase (DOM names): other characters keep their case. Names that
// are already lowercase (the usual case) cost one toLowerCase, which returns
// the same string.
export function asciiLowercase(name) {
  const lower = name.toLowerCase();
  if (lower === name) return name;
  for (let i = 0; i < name.length; i++) {
    if (name.charCodeAt(i) > 127) return name.replace(/[A-Z]+/g, (m) => m.toLowerCase());
  }
  return lower;
}

// Name validation (DOM, "valid element local name", "valid attribute local
// name", "valid namespace prefix"): a loop over the characters for the usual
// names, a regular expression for names that do not start with a letter.
const SPECIAL_ELEMENT_NAME = /^[:_\u0080-\u{10FFFF}][A-Za-z0-9\-.:_\u0080-\u{10FFFF}]*$/u;
export function validElementLocalName(name) {
  const n = name.length;
  if (n === 0) return false;
  const c = name.charCodeAt(0) | 32;
  if (c < 97 || c > 122) return SPECIAL_ELEMENT_NAME.test(name);
  for (let i = 1; i < n; i++) {
    const d = name.charCodeAt(i);
    if (d <= 32 ? d === 0 || d === 9 || d === 10 || d === 12 || d === 13 || d === 32 : d === 47 || d === 62)
      return false;
  }
  return true;
}
// createElement in an HTML document: the name validated and ASCII
// lowercased in one pass, or null when it is not a valid element local name.
export function htmlElementName(name) {
  const n = name.length;
  if (n === 0) return null;
  const c = name.charCodeAt(0);
  if ((c | 32) < 97 || (c | 32) > 122) return SPECIAL_ELEMENT_NAME.test(name) ? asciiLowercase(name) : null;
  let upper = c < 97;
  for (let i = 1; i < n; i++) {
    const d = name.charCodeAt(i);
    if (d <= 32) {
      if (d === 0 || d === 9 || d === 10 || d === 12 || d === 13 || d === 32) return null;
    } else if (d === 47 || d === 62) return null;
    else if (d >= 65 && d <= 90) upper = true;
  }
  return upper ? asciiLowercase(name) : name;
}

// Attribute local names: no ASCII whitespace, NULL, "/", "=" or ">".
export function validAttributeLocalName(name) {
  const n = name.length;
  if (n === 0) return false;
  for (let i = 0; i < n; i++) {
    const d = name.charCodeAt(i);
    if (d <= 32 ? d === 0 || d === 9 || d === 10 || d === 12 || d === 13 || d === 32 : d === 47 || d === 61 || d === 62)
      return false;
  }
  return true;
}
// Namespace prefixes allow "=".
export const validNamespacePrefix = (name) => name !== '' && validAttributeLocalName(name.replace(/=/g, 'a'));

// The global object platform globals (performance, crypto, TextEncoder) come
// from: this realm's. The CommonJS build (scripts/build-cjs.mjs) declares
// __warpdomPlatformGlobal as Node's own global object: Jest evaluates it in
// a test file's VM context, whose global object is the test environment's
// window (jsdom's, or warpdom's), which may lack TextEncoder and has the
// window's crypto and performance.
/* global __warpdomPlatformGlobal */
export const PLATFORM_GLOBAL = typeof __warpdomPlatformGlobal === 'object' ? __warpdomPlatformGlobal : globalThis;

// The platform's URL parser (a web standard global): warpdom's own uses
// (location, base URLs, links) parse with it, not with whatever URL the
// global object has later (a runner may put the window's URL there).
export const PlatformURL = PLATFORM_GLOBAL.URL;

// A platform global (performance, crypto, TextDecoder), read on first use
// from the property the global object had when warpdom loaded: a test setup
// or runner may later put a window's on the global object, and Node defines
// some as getters that load a module when first read (performance: ~0.5 ms).
export function platformGlobal(name) {
  const descriptor = Object.getOwnPropertyDescriptor(PLATFORM_GLOBAL, name);
  let read = false;
  let value;
  return () => {
    if (!read) {
      read = true;
      value =
        descriptor === undefined
          ? PLATFORM_GLOBAL[name]
          : descriptor.get
            ? descriptor.get.call(PLATFORM_GLOBAL)
            : descriptor.value;
    }
    return value;
  };
}

// jsdom 31: a document's shadow roots, held weakly, whose sheets'
// @property rules register (cascade.js ruleRegistrations31); the list is
// pruned of roots gone once it doubles (#345 review). Its sheets may be
// unread yet (styles31).
export function trackShadowRoot31(ds, root) {
  // (once each: a host moved back and forth; #345 review)
  const seen = (ds.shadowRootsSeen31 ??= new WeakSet());
  if (seen.has(root)) {
    ds.styles31 = true;
    return;
  }
  seen.add(root);
  const roots = (ds.shadowRoots31 ??= []);
  if (roots.length >= 2 * (ds.shadowRootsKept31 ?? 0) + 16) {
    let live = 0;
    for (const ref of roots) if (ref.deref() !== undefined) roots[live++] = ref;
    roots.length = ds.shadowRootsKept31 = live;
  }
  roots.push(new WeakRef(root));
  ds.styles31 = true;
}

// DOMException is a web standard global (browsers, Node, Deno, edge runtimes).
export function domError(message, name) {
  return new DOMException(message, name);
}

export function contains(ancestor, node) {
  for (let n = node; n; n = n[S].parent) if (n === ancestor) return true;
  return false;
}

export function rootOf(node) {
  let n = node;
  while (n[S].parent) n = n[S].parent;
  return n;
}

// Elements that can be document named properties (document-named.js).
export const isNamedTag = (tag) =>
  tag === 'img' || tag === 'form' || tag === 'iframe' || tag === 'embed' || tag === 'object';

// After an element (state s) got attributes other than through
// writeAttribute (parsing, cloning) or moved to doc: counts it in doc's
// namedCandidates when it has a name (an object also an id), which turns
// on the insertion walk for named properties. The count is never lowered
// (like frameCount): a high count only costs that walk. jsdom gained
// document named properties in version 30 (29.1.1 has none), so the jsdom
// profile before 30 counts nothing and its documents get none.
export function namedAttributesSet(s, doc) {
  if (s.ns !== HTML_NS || !isNamedTag(s.tag)) return;
  const name = s.attrs.get('name');
  if ((name !== undefined && name !== '') || (s.tag === 'object' && s.attrs.has('id'))) {
    const ds = doc[S];
    if (ds.window[S].compat.jsdom < 30) return;
    ds.namedCandidates = (ds.namedCandidates ?? 0) + 1;
  }
}

// In the document tree (not in a shadow tree): what the id index covers.
const isConnected = (node) => rootOf(node)[S].type === DOCUMENT_NODE;

// The shadow-including root: through shadow roots to their hosts.
export function shadowIncludingRoot(node) {
  let root = rootOf(node);
  while (root[S].shadow) root = rootOf(root[S].host);
  return root;
}

// root is a connected shadow root (frames: only for documents with iframes).
const connectedShadowRoot = (root) => root[S].shadow === true && shadowIncludingRoot(root)[S].type === DOCUMENT_NODE;

// Connected (DOM): the shadow-including root is a document.
export const connected = (node) => shadowIncludingRoot(node)[S].type === DOCUMENT_NODE;

// a is a shadow-including inclusive ancestor of b.
export function shadowIncludingContains(a, b) {
  for (let n = b; n;) {
    if (n === a) return true;
    const s = n[S];
    n = s.parent ?? (s.shadow ? s.host : null);
  }
  return false;
}

// root: parent's root (rootOf) when the caller has it.
function changed(parent, root) {
  const ps = parent[S];
  ps.rev++;
  const doc = ps.type === DOCUMENT_NODE ? parent : ps.doc;
  const ds = doc[S];
  ds.treeRev = (ds.treeRev ?? 0) + 1;
  // (insertions and removals only, not attribute changes: forms.js's list of options)
  ds.childRev = (ds.childRev ?? 0) + 1;
  if (tracking.detached) keptRefresh(ds, parent, root);
}

export function insert(parent, node, ref) {
  return hooks.ce === null ? insertNode(parent, node, ref) : hooks.ce.scope(insertNode, parent, node, ref);
}

const hierarchyError = (message) => domError(message, 'HierarchyRequestError');

// The messages of the pre-insertion validity errors are jsdom's (tests
// compare caught DOMExceptions, svelte's hydration tests among them).
const INCORRECT_TREE = 'The operation would yield an incorrect node tree.';
const CHILD_NOT_FOUND = 'The child can not be found in the parent.';
const invalidInDocument = (node) => hierarchyError(`Invalid insertion of ${node.nodeName} node in #document node.`);
// A node can be a host-including ancestor of parent without children of its
// own only as a host: of a shadow root or of a template's contents.
const mayHost = (ns) => ns.first !== null || ns.shadowRoot != null || ns.content != null;

// The host of a shadow root or of a template's contents, or null.
const hostOf = (s) => (s.shadow === true ? s.host : (s.templateHost ?? null));

// node is a host-including inclusive ancestor of other.
function hostIncludingContains(node, other) {
  for (let n = other; n !== null;) {
    if (n === node) return true;
    const s = n[S];
    n = s.parent ?? hostOf(s);
  }
  return false;
}

// Steps shared by "ensure pre-insertion validity" and "replace" (DOM 4.2.3),
// in the standard's order: parent's type, node not a host-including inclusive
// ancestor of parent, child a child of parent, node's type. Returns parent's
// root: the walk to it is the ancestor check, and the caller needs the root.
// Inserting an element or text into an element (the common case) costs that
// walk and a few type tests; the document rules only run for a document.
function checkInsert(parent, ps, node, ns, child, replacing) {
  const pt = ps.type;
  if (pt !== ELEMENT_NODE && pt !== DOCUMENT_NODE && pt !== DOCUMENT_FRAGMENT_NODE) {
    throw hierarchyError(`Node can't be inserted in a ${parent.nodeName} parent.`);
  }
  let root = parent;
  for (let n = parent; n !== null; n = n[S].parent) {
    if (n === node) throw hierarchyError(INCORRECT_TREE);
    root = n;
  }
  // Through shadow hosts and template hosts (roots that are fragments), only
  // for a node that can be a host or an ancestor of one.
  if (root[S].type === DOCUMENT_FRAGMENT_NODE && mayHost(ns)) {
    const host = hostOf(root[S]);
    if (host !== null && hostIncludingContains(node, host)) throw hierarchyError(INCORRECT_TREE);
  }
  if (child !== null && state(child).parent !== parent) throw domError(CHILD_NOT_FOUND, 'NotFoundError');
  const nt = ns.type;
  if (nt === ELEMENT_NODE || nt === TEXT_NODE) {
    if (pt !== DOCUMENT_NODE) return root;
    if (nt === TEXT_NODE) throw hierarchyError(`#text node can't be inserted in #document parent.`);
  } else if (nt === DOCUMENT_TYPE_NODE) {
    if (pt !== DOCUMENT_NODE)
      throw hierarchyError(`${node.nodeName} node can't be inserted in ${parent.nodeName} parent.`);
  } else if (nt !== DOCUMENT_FRAGMENT_NODE && ns.data === undefined) {
    throw hierarchyError(`${node.nodeName} node can't be inserted in parent node.`);
  }
  if (pt === DOCUMENT_NODE) {
    // replaceChildren: the document's current children are going away.
    if (replacing === 'all') checkDocumentChild(NO_CHILDREN, node, null, null, null);
    else if (replacing) checkDocumentChild(ps, node, child, child[S].next, child[S].prev);
    else checkDocumentChild(ps, node, null, child, child !== null ? child[S].prev : ps.last);
  }
  return root;
}

// The document rules: no text, one element child, at most one doctype, the
// doctype before the element. replaced: the child being replaced (it does not
// count); after: the first node that must not be a doctype or have one after
// it; before: the last node that must not be an element or have one before it.
function checkDocumentChild(ds, node, replaced, after, before) {
  const ns = node[S];
  const nt = ns.type;
  let element = nt === ELEMENT_NODE;
  if (nt === DOCUMENT_FRAGMENT_NODE) {
    let elements = 0;
    for (let c = ns.first; c !== null; c = c[S].next) {
      const t = c[S].type;
      if (t === ELEMENT_NODE) elements++;
      else if (t === TEXT_NODE) throw invalidInDocument(node);
    }
    if (elements > 1) throw invalidInDocument(node);
    element = elements === 1;
  }
  if (element) {
    for (let c = ds.first; c !== null; c = c[S].next) {
      if (c[S].type === ELEMENT_NODE && c !== replaced) throw invalidInDocument(node);
    }
    for (let c = after; c !== null; c = c[S].next) {
      if (c[S].type === DOCUMENT_TYPE_NODE) throw invalidInDocument(node);
    }
  } else if (nt === DOCUMENT_TYPE_NODE) {
    for (let c = ds.first; c !== null; c = c[S].next) {
      if (c[S].type === DOCUMENT_TYPE_NODE && c !== replaced) throw invalidInDocument(node);
    }
    for (let c = before; c !== null; c = c[S].prev) {
      if (c[S].type === ELEMENT_NODE) throw invalidInDocument(node);
    }
  }
}

const NO_CHILDREN = { first: null, last: null };

// The validity checks of replaceChildren, before it removes the children:
// pre-insertion validity, with the document rules applied to the document
// as it will be.
export function checkReplaceAll(parent, node) {
  checkInsert(parent, state(parent), node, state(node), null, 'all');
}

// Replace (DOM): replaceChild.
export function replace(parent, node, child) {
  return hooks.ce === null ? replaceNode(parent, node, child) : hooks.ce.scope(replaceNode, parent, node, child);
}

function replaceNode(parent, node, child) {
  state(child);
  const root = checkInsert(parent, state(parent), node, state(node), child, true);
  let ref = child[S].next;
  if (ref === node) ref = node[S].next;
  let prev = child[S].prev;
  if (prev === node) prev = node[S].prev;
  // One mutation record for the removal and the insertion.
  const record = observed(parent);
  const nodes = record ? (node[S].type === DOCUMENT_FRAGMENT_NODE ? childArray(node).slice() : [node]) : null;
  // Adopting node removes it from its parent first, with a record of its own.
  if (node[S].parent !== null) remove(node[S].parent, node);
  const removed = child[S].parent === parent;
  if (removed) removeNode(parent, child, true);
  if (node[S].type === DOCUMENT_FRAGMENT_NODE) insertFragment(parent, node, ref, root, true);
  else insertChecked(parent, node, ref, root, true);
  if (record) hooks.childList(parent, nodes, removed ? [child] : [], prev, ref);
  return child;
}

// Replace all (DOM): parent's children replaced by node (or none), with one
// mutation record. Callers have checked node (replaceChildren) or made it.
export function replaceAll(parent, node) {
  return hooks.ce === null ? replaceAllNode(parent, node) : hooks.ce.scope(replaceAllNode, parent, node);
}

function replaceAllNode(parent, node) {
  const ps = state(parent);
  if (node === null && ps.first === null) return;
  const record = observed(parent);
  const removed = record ? childArray(parent).slice() : null;
  let added = null;
  if (record) added = node === null ? [] : node[S].type === DOCUMENT_FRAGMENT_NODE ? childArray(node).slice() : [node];
  while (ps.first !== null) removeNode(parent, ps.first, true);
  if (node !== null) {
    if (node[S].type === DOCUMENT_FRAGMENT_NODE) insertFragment(parent, node, null, rootOf(parent), true);
    else insertChecked(parent, node, null, rootOf(parent), true);
  }
  if (record && (added.length || removed.length)) hooks.childList(parent, added, removed, null, null);
}

function insertNode(parent, node, ref) {
  const child = ref ?? null;
  const ps = state(parent);
  const ns = state(node);
  // The common case, an element or text into an element, checked inline:
  // the ancestor walk (which also finds the root) and the reference child.
  const nt = ns.type;
  if (ps.type === ELEMENT_NODE && (nt === ELEMENT_NODE || nt === TEXT_NODE)) {
    let root = parent;
    for (let n = parent; n !== null; n = n[S].parent) {
      if (n === node) throw hierarchyError(INCORRECT_TREE);
      root = n;
    }
    if (root[S].type === DOCUMENT_FRAGMENT_NODE && mayHost(ns)) {
      const host = hostOf(root[S]);
      if (host !== null && hostIncludingContains(node, host)) throw hierarchyError(INCORRECT_TREE);
    }
    if (child !== null && state(child).parent !== parent) throw domError(CHILD_NOT_FOUND, 'NotFoundError');
    return insertChecked(parent, node, child, root, false);
  }
  const root = checkInsert(parent, ps, node, ns, child, false);
  return ns.type === DOCUMENT_FRAGMENT_NODE
    ? insertFragment(parent, node, child, root, false)
    : insertChecked(parent, node, child, root, false);
}

// Insert a fragment's children (DOM "insert" for a DocumentFragment).
// Scripts among them may run after all are in (scripts.js).
function insertFragment(parent, node, ref, root, quiet) {
  const ps = parent[S];
  const doc = ps.type === DOCUMENT_NODE ? parent : ps.doc;
  if (doc[S].scriptCount && hooks.scripts !== null)
    return hooks.scripts.fragment(doc, insertFragmentChildren, parent, node, ref, root, quiet);
  return insertFragmentChildren(parent, node, ref, root, quiet);
}

function insertFragmentChildren(parent, node, ref, root, quiet) {
  const ns = node[S];
  if (ns.first === null) return node;
  const recordParent = !quiet && observed(parent);
  if (!recordParent && !observed(node)) {
    while (ns.first) insertChecked(parent, ns.first, ref, root, true);
    return node;
  }
  // One record for the fragment's children leaving it, one for their
  // insertion (DOM "insert" steps 4 and 9).
  const nodes = childArray(node).slice();
  const prev = ref !== null ? ref[S].prev : parent[S].last;
  for (let i = 0; i < nodes.length; i++) removeNode(node, nodes[i], true);
  if (observed(node)) hooks.childList(node, [], nodes, null, null);
  for (let i = 0; i < nodes.length; i++) insertChecked(parent, nodes[i], ref, root, true);
  if (recordParent) hooks.childList(parent, nodes, [], prev, ref);
  return node;
}

// Insert a node that is not a fragment, after the validity checks; root is
// parent's root. quiet: the "suppress observers" flag (the caller queues the
// mutation record).
function insertChecked(parent, node, ref, root, quiet) {
  const ps = parent[S];
  const ns = node[S];
  if (ref === node) ref = ns.next;
  const moved = ns.parent !== null;
  if (moved) remove(ns.parent, node);
  // Removing node from elsewhere cannot change parent's ancestors (node is not
  // one of them); recheck anyway after a move, which can run more code.
  const connected = moved ? isConnected(parent) : root[S].type === DOCUMENT_NODE;
  const doc = ps.type === DOCUMENT_NODE ? parent : ps.doc;
  if (ns.doc !== doc) adopt(node, doc);
  if (ref && hasRanges(doc)) hooks.rangeInsert(doc, parent, ref);
  const prev = ref ? ref[S].prev : ps.last;
  ns.prev = prev;
  ns.next = ref ?? null;
  if (prev) prev[S].next = node;
  else ps.first = node;
  if (ref) ref[S].prev = node;
  else ps.last = node;
  ns.parent = parent;
  ps.count++;
  changed(parent, moved ? undefined : root);
  if (ps.tag === 'style' && isText(ns)) styleTextChanged(parent);
  if (ns.tag === 'style') ns.textSheet = undefined;
  if (connected) indexIds(node, true, doc[S].namedCandidates !== undefined);
  else if (
    root[S].shadow === true &&
    ns.type === ELEMENT_NODE &&
    shadowSheets(doc) &&
    shadowIncludingRoot(root)[S].type === DOCUMENT_NODE
  )
    stampStyles(node, node);
  if (doc[S].checkedRadios === true && hooks.radios !== null) hooks.radios(node, connected);
  if (!quiet && observed(parent)) hooks.childList(parent, [node], [], ns.prev, ns.next);
  if (hooks.ce !== null) hooks.ce.inserted(node);
  // Iframes get nested windows (frames.js), only in documents that have any,
  // also in a connected shadow tree (#205).
  if (doc[S].frameCount && hooks.frames !== null) {
    if (connected) hooks.frames.inserted(node, false);
    else if (connectedShadowRoot(moved ? rootOf(parent) : root)) hooks.frames.inserted(node, true);
  }
  // Slot assignment changes (slots.js), only in documents with slots.
  if (doc[S].slotCount && hooks.slots !== null) hooks.slots.inserted(parent, node);
  // Scripts run (scripts.js), only in documents that have runnable ones.
  if (doc[S].scriptCount && hooks.scripts !== null) hooks.scripts.inserted(parent, node, root, connected);
  return node;
}

// The appropriate template contents owner document (HTML): an inert
// document without a browsing context, one per document, made on first use.
export function templateContentsOwner(doc) {
  const ds = doc[S];
  if (ds.inertTemplate === true) return doc;
  if (ds.templateDoc === undefined) {
    const inert = ds.window[S].createDocument({ contentType: ds.xml ? ds.contentType : 'text/html', xml: !!ds.xml });
    inert[S].inertTemplate = true;
    ds.templateDoc = inert;
  }
  return ds.templateDoc;
}

// Moves node and its subtree to another document (DOM "adopt"), shadow
// trees included (their iframes then get their window in doc, #205).
export function adopt(node, doc) {
  const oldDoc = node[S].doc;
  adoptTree(node, oldDoc, doc);
  if (hooks.ce !== null && oldDoc !== doc) hooks.ce.adopted(node, oldDoc, doc);
}

function adoptTree(node, oldDoc, doc) {
  for (let n = node; n; n = nextInTree(n, node)) {
    const s = n[S];
    s.doc = doc;
    if ((s.tag === 'iframe' || s.tag === 'frame') && s.ns === HTML_NS) doc[S].frameCount = (doc[S].frameCount ?? 0) + 1;
    if (s.tag === 'slot' && s.ns === HTML_NS) doc[S].slotCount = (doc[S].slotCount ?? 0) + 1;
    if (s.tag === 'base' && s.ns === HTML_NS) doc[S].baseCount = (doc[S].baseCount ?? 0) + 1;
    if (s.script === 'ready') doc[S].scriptCount = (doc[S].scriptCount ?? 0) + 1;
    if (s.tag === 'input' && (s.checked === true || s.attrs.has('checked'))) doc[S].checkedRadios = true;
    if (s.type === ELEMENT_NODE) namedAttributesSet(s, doc);
    if (s.attrNodes) for (const attr of s.attrNodes.values()) attr[S].doc = doc;
    // Mutation observer registrations move with their node: observed()
    // counts them per document.
    if (s.observers !== undefined && s.observers.length !== 0 && oldDoc !== doc)
      moveObserverCount(s.observers, oldDoc, doc);
    if (s.content) adopt(s.content, templateContentsOwner(doc));
    if (s.shadowRoot) {
      // (a document with shadow roots: cascade.js ruleIndex looks up each
      // element's tree)
      doc[S].shadowHosts = true;
      // (jsdom 31: in another document, its adopted sheets are dropped,
      // cssom.js adoptedStyleSheets; the cascade reads the root's index
      // again there)
      const adopted = s.shadowRoot[S].adopted;
      if (adopted !== undefined && oldDoc !== doc && adopted.items.length !== 0) {
        adopted.items.length = 0;
        cssomChanges.rev++;
      }
      // (jsdom 31: its sheets' @property rules register for this one,
      // cascade.js ruleRegistrations31)
      if (oldDoc !== doc && doc[S].window?.[S].compat.computed31) trackShadowRoot31(doc[S], s.shadowRoot);
      adoptTree(s.shadowRoot, oldDoc, doc);
    }
  }
  // Live ranges inside the adopted subtree now follow the new document's
  // mutations.
  if (oldDoc !== doc && hasRanges(oldDoc)) hooks.rangeAdopt(node, oldDoc, doc);
}

// Registrations made by observe() (not transient ones) are counted in
// their node's document.
function moveObserverCount(regs, from, to) {
  let n = 0;
  for (let i = 0; i < regs.length; i++) if (regs[i].source === undefined) n++;
  if (n === 0) return;
  from[S].observerCount -= n;
  to[S].observerCount = (to[S].observerCount ?? 0) + n;
}

export function remove(parent, node) {
  return hooks.ce === null ? removeNode(parent, node) : hooks.ce.scope(removeNode, parent, node);
}

function removeNode(parent, node, quiet) {
  const ps = state(parent);
  const ns = state(node);
  if (ns.parent !== parent) throw domError('The node to be removed is not a child of this node.', 'NotFoundError');
  const ownerDoc = ps.type === DOCUMENT_NODE ? parent : ps.doc;
  if (hasRanges(ownerDoc)) hooks.rangeRemove(ownerDoc, parent, node);
  if (hooks.nodeIteratorRemove !== null) {
    const its = ownerDoc[S].iterators;
    if (its !== undefined && its.size !== 0) hooks.nodeIteratorRemove(ownerDoc, node);
  }
  // Connected matters only for the id index and frames: skip the walk to the
  // root when the document has neither.
  const ods = ownerDoc[S];
  const parentRoot = (ods.ids !== undefined && ods.ids.size !== 0) || ods.frameCount ? rootOf(parent) : null;
  const connected = parentRoot !== null && parentRoot[S].type === DOCUMENT_NODE;
  const wasConnected = hooks.ce !== null && shadowIncludingRoot(parent)[S].type === DOCUMENT_NODE;
  const prev = ns.prev;
  const next = ns.next;
  if (ns.prev) ns.prev[S].next = ns.next;
  else ps.first = ns.next;
  if (ns.next) ns.next[S].prev = ns.prev;
  else ps.last = ns.prev;
  ns.prev = ns.next = ns.parent = null;
  ps.count--;
  changed(parent);
  if (ps.tag === 'style' && isText(ns)) styleTextChanged(parent);
  const named = ods.namedBy !== undefined && ods.namedBy.size !== 0;
  if (connected || named) indexIds(node, false, named, connected);
  // Focus fixup: removing the focused element (also from inside a shadow
  // tree of the removed subtree) focuses the document, without events.
  const focused = ods.focused;
  if (focused && focused !== ownerDoc) {
    if (focusAncestors(ods, focused).has(node)) ods.focused = ownerDoc;
  } else ods.focusChainOf = null;
  if (hooks.dialogs !== null) hooks.dialogs(ownerDoc);
  if (observed(parent)) {
    if (!quiet) hooks.childList(parent, [], [node], prev, next);
    hooks.removed(parent, node);
  }
  if (hooks.ce !== null) hooks.ce.removed(node, wasConnected);
  if (ods.frameCount && hooks.frames !== null && (connected || connectedShadowRoot(parentRoot)))
    hooks.frames.removed(node);
  if (ods.slotCount && hooks.slots !== null) hooks.slots.removed(parent, node);
  return node;
}

// The focused element's shadow-including inclusive ancestors, cached per
// document. They cannot change while it stays focused: any change removes one
// of them from its parent, which runs the focus fixup above and unfocuses it.
// A removal without a focused element drops the cache, so changes made while
// the element was not focused are never missed (reset.js drops it too).
function focusAncestors(ds, focused) {
  if (ds.focusChainOf === focused) return ds.focusChain;
  const chain = new Set();
  let light = true;
  for (let n = focused; n;) {
    chain.add(n);
    const s = n[S];
    if (s.parent === null && s.shadow) light = false;
    n = s.parent ?? (s.shadow ? s.host : null);
  }
  ds.focusChain = chain;
  ds.focusChainOf = focused;
  ds.focusChainLight = light;
  return chain;
}

// contains(ancestor, node) for removal hooks, in O(1) when node is the
// focused element with its ancestors cached and outside shadow trees (the
// usual place of the selection after focus).
export function containsFromDoc(ds, ancestor, node) {
  if (node === ds.focused && ds.focusChainOf === node && ds.focusChainLight) return ds.focusChain.has(ancestor);
  return contains(ancestor, node);
}

// --- id index -----------------------------------------------------------------

// Add or remove the ids of node and its element descendants.
// named: also update document named properties (document-named.js) for
// embed, form, iframe, img and object elements; ids: update the id index.
function indexIds(node, add, named, ids = true) {
  for (let n = node; n; n = nextInTree(n, node)) {
    const s = n[S];
    if (s.type === ELEMENT_NODE) {
      if (add && s.tag === 'style') sheetCreated(s, n);
      if (add && s.shadowRoot != null && shadowSheets(s.doc)) stampStyles(s.shadowRoot, s.shadowRoot);
      if (ids) {
        const id = s.attrs.get('id');
        if (id !== undefined && id !== '') updateId(s.doc, id, n, add);
      }
      if (named && s.ns === HTML_NS && isNamedTag(s.tag)) hooks.named.update(s.doc, n, add);
    }
  }
}

function updateId(doc, id, element, add) {
  const ds = doc[S];
  const ids = ds.ids ?? (ds.ids = new Map());
  const list = ids.get(id);
  if (add) {
    if (!list) ids.set(id, [element]);
    else if (!list.includes(element)) list.push(element);
  } else if (list) {
    const i = list.indexOf(element);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) ids.delete(id);
  }
}

// Attribute changes can change live collections (getElementsByClassName).
export function attributesChanged(element) {
  const ds = element[S].doc[S];
  ds.treeRev = (ds.treeRev ?? 0) + 1;
  if (tracking.detached) keptRefresh(ds, element);
}

// Changes in the document's connected tree, counted once a disconnected
// element's computed style was read (cascade.js, cascaded): jsdom 21 and
// later keep such an element's computed values until the connected tree
// or the style sheets change; changes in its own detached tree, its style
// attribute included, do not refresh them. From 21 to 30.1.1 (keptTree:
// compat.keptComputedStyle) every element's values are kept so, and only
// changes in the document's own tree count, not in its shadow trees
// (black box, 21.1.2 to 29.1.1).
// tracking.detached: whether any document counts them (a module flag,
// cheaper on the insertion path than a missing field of every document).
// detachedRead: whether a kept value was read since the last counted
// change; until one is, a change refreshes nothing more, and the walk to
// the node's root (keptChange) is skipped: a test that reads styles once
// and then renders pays it once, not on every mutation.
const tracking = { detached: false };
export const trackDetachedStyles = (ds, keptTree) => {
  if (ds.detachedRev === undefined) {
    ds.detachedRev = 0;
    ds.keptTree = keptTree;
    tracking.detached = true;
  }
  ds.detachedRead = true;
};
const keptChange = (ds, node, root) => (ds.keptTree === true ? (root ?? rootOf(node))[S] === ds : connected(node));
function keptRefresh(ds, node, root) {
  if (ds.detachedRead === true && keptChange(ds, node, root)) {
    ds.detachedRev++;
    ds.detachedRead = false;
  }
}

// Called when an element's id attribute changes.
export function idChanged(element, oldId, newId) {
  if (oldId === newId || !isConnected(element)) return;
  const doc = element[S].doc;
  if (oldId) updateId(doc, oldId, element, false);
  if (newId) updateId(doc, newId, element, true);
}

// The first connected element in tree order with this id: O(1) unless the
// id is (invalidly) shared.
export function elementById(doc, id) {
  const list = doc[S].ids?.get(id);
  if (!list) return null;
  if (list.length === 1) return list[0];
  let first = list[0];
  for (const el of list) if (precedes(el, first)) first = el;
  return first;
}

function precedes(a, b) {
  for (let n = a; n; n = nextInTree(n, null)) if (n === b) return true;
  return false;
}

// --- traversal ------------------------------------------------------------------

// Next node in tree order within root (pre-order), without allocation.
export function nextInTree(node, root) {
  const s = node[S];
  if (s.first) return s.first;
  for (let n = node; n && n !== root; n = n[S].parent) {
    if (n[S].next) return n[S].next;
  }
  return null;
}

// Child nodes as an array, cached until the child list changes.
export function childArray(node) {
  const s = node[S];
  if (s.childCache && s.childCacheRev === s.rev) return s.childCache;
  const arr = new Array(s.count);
  let i = 0;
  for (let c = s.first; c; c = c[S].next) arr[i++] = c;
  s.childCache = arr;
  s.childCacheRev = s.rev;
  return arr;
}

// Element children as an array, cached until the child list changes.
export function elementChildArray(node) {
  const s = node[S];
  if (s.elementCache && s.elementCacheRev === s.rev) return s.elementCache;
  const arr = [];
  for (let c = s.first; c; c = c[S].next) if (c[S].type === ELEMENT_NODE) arr.push(c);
  s.elementCache = arr;
  s.elementCacheRev = s.rev;
  return arr;
}

// Elements below root in tree order that satisfy test; one pass.
export function collectElements(root, test, first = false) {
  const out = [];
  for (let n = root[S].first; n; n = nextInTree(n, root)) {
    if (n[S].type === ELEMENT_NODE && test(n)) {
      out.push(n);
      if (first) break;
    }
  }
  return out;
}

// The one path for changing text or comment data.
// Replace data (DOM): the one path for changing text, comment and other
// character data. Offsets are UTF-16 code units, as in the standard.
export function replaceData(node, offset, count, data) {
  const s = node[S];
  const old = s.data;
  const length = old.length;
  if (offset > length)
    throw domError(`The offset ${offset} is greater than the node's length (${length}).`, 'IndexSizeError');
  if (offset + count > length) count = length - offset;
  if (observed(node)) hooks.characterData(node, old);
  s.data = old.slice(0, offset) + data + old.slice(offset + count);
  // Text can change selector matches (:dir(auto), a textarea's validity),
  // so computed styles (cascade.js cascaded) are made again, as in jsdom.
  const ds = s.doc[S];
  ds.textRev = (ds.textRev ?? 0) + 1;
  // Text set in the connected tree refreshes kept computed styles too.
  if (tracking.detached) keptRefresh(ds, node);
  // A style element's text: its style sheet changes.
  if (s.parent && s.parent[S].tag === 'style') {
    s.doc[S].styleRev = (s.doc[S].styleRev ?? 0) + 1;
    if (isText(s)) styleTextChanged(s.parent);
  }
  if (hasRanges(s.doc)) hooks.rangeReplaceData(s.doc, node, offset, count, data.length);
}

// When a <style> element's style sheet is made again from its text, as
// jsdom makes it (black box, 20.0.3 to 30.1.3): on the element's insertion
// into a document (indexIds walks the inserted subtree then) and when a
// text child is inserted, removed or its data set (to the same data too;
// not a comment or an element). The new sheet has none of the old one's
// CSSOM edits (sheetRev: cssom.js styleElementSheet). Before jsdom 30.1.2
// document.styleSheets is in that order (cssom.js).
let sheetStamps = 0;
// From jsdom 30.1.2 a <style> in a shadow tree has a sheet too, made when
// it becomes connected: inserted into a connected shadow tree, or its
// host inserted into a document (cssom.js documentStyleSheets orders the
// sheets by then).
const shadowSheets = (doc) => doc[S].window?.[S].compat?.shadowSheets === true;
function stampStyles(node, root) {
  for (let n = node; n; n = nextInTree(n, root)) {
    const s = n[S];
    if (s.type !== ELEMENT_NODE) continue;
    if (s.tag === 'style') sheetCreated(s, n);
    if (s.shadowRoot != null) stampStyles(s.shadowRoot, s.shadowRoot);
  }
}
const isText = (s) => s.type === TEXT_NODE || s.type === CDATA_SECTION_NODE;
// Before jsdom 30.1.2 a <style> in a shadow tree has a sheet only once its
// text changes while it is connected (black box, 20.0.3 to 29.1.1: a text
// set or a text node appended then; not its insertion, nor a text set
// before), and that sheet is the document's as from 30.1.2 (cssom.js
// styleElementSheet). From jsdom 29 a sheet made so refreshes kept
// computed styles, as insertRule() does (ruleListsChanged); a text change
// in a disconnected shadow tree makes no sheet and refreshes nothing.
function styleTextChanged(node) {
  const s = node[S];
  sheetCreated(s, node);
  if (rootOf(node)[S].shadow === true) {
    s.textSheet = connected(node);
    if (s.textSheet) ruleListsChanged(s.doc[S].window?.[S].protos);
  }
}
function sheetCreated(s, node) {
  if (s.ns !== HTML_NS) return;
  // (jsdom 31: its sheet is made when read, and may register @property
  // rules; cascade.js registration31)
  s.doc[S].styles31 = true;
  s.sheetStamp = ++sheetStamps;
  s.sheetRev = -1;
  if (s.doc[S].sheetOrder !== undefined || shadowSheets(s.doc)) orderSheet(s, node);
}

// From jsdom 30.1.2 document.styleSheets is a list each sheet is put in
// when it is made (connected), after the last sheet of its own tree there
// then that precedes it in tree order, else first, and taken out when it
// goes (black box, 30.1.2 and 30.1.3): with sheets of shadow trees the
// order depends on what was there when each was made. sheetOrder (made
// with the first shadow tree's sheet; before it the order is tree order)
// keeps that list as { el, stamp } records (cssom.js documentStyleSheets);
// a record whose element got another sheet or left is skipped, and
// dropped once the list doubles.
function orderSheet(s, node) {
  const doc = s.doc;
  const ds = doc[S];
  const root = rootOf(node);
  let list = ds.sheetOrder;
  if (list === undefined) {
    if (root[S].shadow !== true || !connected(node)) return;
    list = ds.sheetOrder = [];
    for (let n = ds.first; n; n = nextInTree(n, doc)) {
      const t = n[S];
      if (t.type === ELEMENT_NODE && t.tag === 'style' && t.ns === HTML_NS && t.sheetStamp !== undefined && n !== node)
        list.push({ el: n, stamp: t.sheetStamp });
    }
  } else if ((root[S].shadow === true ? shadowIncludingRoot(root) : root) !== doc) return;
  if (list.length > 2 * (ds.sheetOrderKept ?? 0) + 8) {
    let j = 0;
    for (const r of list) if (r.el[S].sheetStamp === r.stamp && connected(r.el)) list[j++] = r;
    list.length = ds.sheetOrderKept = j;
  }
  // (a record of the new sheet's tree: one of a sheet there now)
  let i = list.length;
  for (; i > 0; i--) {
    const r = list[i - 1];
    if (r.el[S].sheetStamp === r.stamp && rootOf(r.el) === root && treePrecedes(r.el, node)) break;
  }
  list.splice(i, 0, { el: node, stamp: s.sheetStamp });
}

// Whether a comes before b in tree order (same root, a !== b).
function treePrecedes(a, b) {
  const ancestors = new Set();
  for (let n = a; n; n = n[S].parent) ancestors.add(n);
  if (ancestors.has(b)) return false;
  let childB = b;
  while (!ancestors.has(childB[S].parent)) childB = childB[S].parent;
  const common = childB[S].parent;
  if (common === a) return true;
  let childA = a;
  while (childA[S].parent !== common) childA = childA[S].parent;
  for (let n = childA[S].next; n; n = n[S].next) if (n === childB) return true;
  return false;
}

// Changes to style rules (insertRule, deleteRule, a rule's declarations,
// a sheet's disabled flag), for computed style caches.
export const cssomChanges = { rev: 0 };

// insertRule() and deleteRule() calls (and the sheets styleTextChanged
// makes) per window, keyed by its protos, which its style sheets and rules
// carry: from jsdom 29 they refresh kept computed styles (cascade.js
// cascaded), of that window's documents only (black box, 29.1.1: a read
// in one window stays after insertRule() on another window's sheet).
const ruleListRevs = new WeakMap();
export function ruleListRev(protos) {
  let box = ruleListRevs.get(protos);
  if (box === undefined) ruleListRevs.set(protos, (box = { rev: 0 }));
  return box;
}
export function ruleListsChanged(protos) {
  const box = protos === undefined ? undefined : ruleListRevs.get(protos);
  if (box !== undefined) box.rev++;
}

export const setData = (node, value) => replaceData(node, 0, node[S].data.length, value);

// The index of node among its parent's children (O(siblings)).
export function indexOf(node) {
  let i = 0;
  for (let n = node[S].prev; n; n = n[S].prev) i++;
  return i;
}

// The DOM "length" of a node: data length, child count, or 0 for doctypes.
export function nodeLength(node) {
  const s = node[S];
  if (s.data !== undefined) return s.data.length;
  return s.type === 10 ? 0 : s.count;
}

// Character data: Text, CDATASection, ProcessingInstruction, Comment.
export const isCharacterData = (type) =>
  type === TEXT_NODE || type === COMMENT_NODE || type === CDATA_SECTION_NODE || type === PROCESSING_INSTRUCTION_NODE;

// Text nodes include CDATA sections (CDATASection inherits from Text).
export function textOf(node) {
  const s = state(node);
  if (isCharacterData(s.type)) return s.data;
  let out = '';
  for (let n = s.first; n; n = nextInTree(n, node)) {
    const t = n[S].type;
    if (t === TEXT_NODE || t === CDATA_SECTION_NODE) out += n[S].data;
  }
  return out;
}

// CSS input preprocessing (CSS Syntax 3.3): CR LF, CR and FF become LF,
// NUL becomes U+FFFD.
// (includes, not a regular expression: this runs on every style write.)
export const preprocessCss = (text) =>
  text.includes('\r') || text.includes('\f') || text.includes('\0')
    ? text.replace(/\r\n?|\f/g, '\n').replace(/\0/g, '\uFFFD')
    : text;
// Where each character of preprocessCss(text) is in text (one more for
// its end): a CR LF is one character there.
export function preprocessMap(text) {
  const map = [];
  for (let i = 0; i < text.length; i++) {
    map.push(i);
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
  }
  map.push(text.length);
  return map;
}
