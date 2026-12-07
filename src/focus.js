// Focus, from the HTML standard (6.6 Focus): focus()/blur(), the focused
// area of the document, document.activeElement and hasFocus(), focus
// events and tabIndex.
//
// Before jsdom 30.1.1 each document's focus is its own: the focused area
// is an element, the document's viewport, or nothing yet, so the focus
// update steps are a single blur and a single focus (an element focused in
// a frame makes the frame element its parent document's focused area).
// From 30.1.1 (compat.frameFocus) focus moves along HTML's focus chain
// through frames: focusChain.
import { S, state, ELEMENT_NODE, DOCUMENT_NODE, HTML_NS, SVG_NS, rootOf, connected } from './internal.js';
import { isDisabled, inputType } from './forms.js';
import { isDisplayNone } from './cascade.js';
import { dispatch, retarget } from './events.js';
import { writeAttribute } from './attributes.js';
import { parseInteger } from './reflect.js';
import { selectionFocused } from './ranges.js';

const isHTML = (el, tag) => el[S].ns === HTML_NS && el[S].tag === tag;
const docOf = (node) => (node[S].type === DOCUMENT_NODE ? node : node[S].doc);

// The tabindex value: the attribute parsed with the rules for parsing
// integers, or null when absent or not an integer.
function tabindexValue(el) {
  const v = el[S].attrs.get('tabindex');
  if (v === undefined) return null;
  const n = parseInteger(v);
  return n !== null && n >= -2147483648 && n <= 2147483647 ? n : null;
}

// "A summary for its parent details": the details element's first summary child.
function isDetailsSummary(el) {
  const details = el[S].parent;
  if (!details || details[S].type !== ELEMENT_NODE || !isHTML(details, 'details')) return false;
  for (let c = details[S].first; c; c = c[S].next)
    if (c[S].type === ELEMENT_NODE && isHTML(c, 'summary')) return c === el;
  return false;
}

// Elements the standard suggests are focusable areas without a tabindex.
function isSuggestedFocusable(el) {
  const s = el[S];
  if (s.ns === SVG_NS) return s.tag === 'a' && s.attrs.has('href');
  if (s.ns !== HTML_NS) return false;
  switch (s.tag) {
    case 'a':
      return s.attrs.has('href');
    case 'button':
    case 'select':
    case 'textarea':
    case 'iframe':
      return true;
    case 'input':
      return inputType(el) !== 'hidden';
    case 'summary':
      return isDetailsSummary(el);
    default:
      return s.attrs.has('contenteditable'); // editing hosts
  }
}

// formControlsOnly: only the fieldset, optgroup and option checks apply (the
// pre-30.1.1 exception for form controls with a tabindex).
function isActuallyDisabled(el, formControlsOnly = false) {
  const s = el[S];
  if (s.ns !== HTML_NS) return false;
  switch (s.tag) {
    case 'button':
    case 'input':
    case 'select':
    case 'textarea':
      return !formControlsOnly && isDisabled(el);
    case 'fieldset':
    case 'optgroup':
    case 'option':
      return s.attrs.has('disabled');
    default:
      return false;
  }
}

// "Being rendered", without layout: in a document with a browsing context,
// with no display: none on the element or an ancestor. Hidden inputs are
// not rendered. jsdom before 30.1.2 ignored display (tests rely on focusing
// a [hidden] input), so its profile does too.
function isRendered(el) {
  const doc = el[S].doc;
  if (doc[S].noView || !connected(el)) return false;
  if (isHTML(el, 'input') && inputType(el) === 'hidden') return false;
  if (doc[S].window[S].compat.focusIgnoresRendering) return true;
  // Flat-tree ancestors: through shadow roots to their hosts.
  for (let n = el; n; n = n[S].parent ?? (n[S].shadow ? n[S].host : null)) {
    if (n[S].type === ELEMENT_NODE && isDisplayNone(n)) return false;
  }
  return true;
}

// jsdom before 30.1.1 focused a disabled button, input, select or textarea
// that has a tabindex (Element Plus's focus utilities give one
// tabindex="-1" and focus it). A disabled fieldset, optgroup or option
// stays unfocusable in every profile (a deliberate difference).
export function isFocusableElement(el) {
  if (!isRendered(el)) return false;
  if (tabindexValue(el) !== null) return !isActuallyDisabled(el, el[S].doc[S].window[S].compat.disabledTabindexFocus);
  return !isActuallyDisabled(el) && isSuggestedFocusable(el);
}

// The document's viewport is a focusable area when it has a browsing context.
const isFocusableArea = (target) => (target[S].type === DOCUMENT_NODE ? !target[S].noView : isFocusableElement(target));

// The currently focused area: an element, or the viewport (the document).
const currentFocus = (doc) => doc[S].focused || doc;

function fireFocusEvent(type, target, relatedTarget, bubbles) {
  const window = target[S].doc[S].window;
  dispatch(target, new window.FocusEvent(type, { bubbles, composed: true, relatedTarget, view: window }));
}

// The focus update steps for a move from the current focused area to
// target. Old and new chains share the document, so only element entries
// remain: blur (and UI Events' focusout) on the old element, focus (and
// focusin) on the new one, each naming the other as relatedTarget.
// (blurRelated: the blur's relatedTarget when it is not the new element,
// the document before jsdom 24.1.2's unfocusing steps)
function updateFocus(doc, target, blurRelated = undefined) {
  const oldElement = doc[S].focused && doc[S].focused !== doc ? doc[S].focused : null;
  const newElement = target === doc ? null : target;
  if (oldElement) {
    // Cleared first, so activeElement is the body inside blur listeners; a
    // listener that moves focus decides where it ends up.
    doc[S].focused = null;
    const related = blurRelated === undefined ? newElement : blurRelated;
    fireFocusEvent('blur', oldElement, related, false);
    fireFocusEvent('focusout', oldElement, related, true);
    if (doc[S].focused) return;
  }
  // Focus inside a frame, where the frame's document had no element
  // focused: the frame element becomes its parent document's focused area,
  // up to the top window, the element focused there before blurred (the
  // frame element too; black box 20.0.3 to 30.1.0, #320).
  if (newElement && !oldElement) {
    for (let w = doc[S].window; w && w[S].frameElement; w = w[S].parentWindow) {
      const frame = w[S].frameElement;
      const parentDoc = frame[S].doc;
      const before = parentDoc[S].focused;
      if (before && before !== parentDoc) {
        parentDoc[S].focused = null;
        fireFocusEvent('blur', before, null, false);
        fireFocusEvent('focusout', before, null, true);
      }
      parentDoc[S].focused = frame;
    }
  }
  doc[S].focused = target;
  // Platform convention at focus: the selection collapses to the element.
  if (newElement) selectionFocused(doc, newElement);
  if (newElement) {
    fireFocusEvent('focus', newElement, oldElement, false);
    fireFocusEvent('focusin', newElement, oldElement, true);
  }
}

// --- jsdom 30.1.1 and later: the focus chain through frames (#320) --------------------
//
// Black box, 30.1.1 to 31.0.1 (HTML 6.6.4 and 6.6.6): focusing an iframe
// focuses its document's viewport, and an element in a frame makes each
// frame element above it its parent document's focused area. Moving focus
// blurs the old chain's own entries, innermost first (an element: blur and
// focusout; a frame's document: blur at its window), then focuses the new
// one's, outermost first (a frame's document: focus at its window; the
// element: focus and focusin). Frame elements and the top-level window get
// no events. A document left out of the chain has no focused area
// (hasFocus() is false, activeElement its body).

const frameWindowOf = (el) => (el[S].type === ELEMENT_NODE ? (el[S].frameWindow ?? null) : null);
const frameElementOf = (doc) => doc[S].window?.[S].frameElement ?? null;

// The chain from area (an element or a document's viewport) up to the
// top-level document: area, its document, the frame element, its
// document, and so on.
function chainOf(area) {
  const chain = [area];
  let doc = docOf(area);
  if (area !== doc) chain.push(doc);
  for (let frame = frameElementOf(doc); frame !== null; frame = frameElementOf(doc)) {
    doc = frame[S].doc;
    chain.push(frame, doc);
  }
  return chain;
}

// The focused area of the chain doc is in: from its top-level document
// down through focused frame elements (null when nothing is focused).
function deepestFocus(doc) {
  for (let frame = frameElementOf(doc); frame !== null; frame = frameElementOf(doc)) doc = frame[S].doc;
  let area = doc[S].focused;
  for (let w = area ? frameWindowOf(area) : null; w !== null; w = area ? frameWindowOf(area) : null)
    area = w.document[S].focused ?? w.document;
  return area ?? null;
}

const fireAtWindow = (type, doc, relatedTarget = null) => {
  const window = doc[S].window;
  dispatch(window, new window.FocusEvent(type, { bubbles: type === 'focusin', view: window, relatedTarget }));
};

// Each focus move along the chain counts here; a listener that starts
// another one supersedes the move it interrupts.
let operations = 0;

// Both halves set focus state before firing: listeners see what focus
// left already unfocused (a blur listener, the parent's activeElement its
// body) and what it enters already focused (the frame window's focus
// listener, the frame's hasFocus() true and activeElement its body). The
// blur events all fire; after a listener moved focus, nothing more is
// focused (black box 30.1.1 to 31.0.1, #406 review).
function focusChain(target) {
  const next = chainOf(target);
  const oldArea = deepestFocus(docOf(target));
  if (oldArea === target) return;
  const operation = ++operations;
  const old = oldArea === null ? [] : chainOf(oldArea);
  let o = old.length;
  let n = next.length;
  while (o > 0 && n > 0 && old[o - 1] === next[n - 1]) {
    o--;
    n--;
  }
  const oldElement = oldArea !== null && oldArea[S].type === ELEMENT_NODE ? oldArea : null;
  const newElement = target[S].type === ELEMENT_NODE ? target : null;
  // (relatedTarget: the other element in the same document, else null)
  const sameDoc = oldElement !== null && newElement !== null && docOf(oldElement) === docOf(newElement);
  const top = next[next.length - 1];
  for (let i = 0; i < o; i++) {
    const entry = old[i];
    if (entry[S].type === DOCUMENT_NODE) entry[S].focused = null;
    else docOf(entry)[S].focused = null;
  }
  for (let i = 0; i < o; i++) {
    const entry = old[i];
    if (entry[S].type === DOCUMENT_NODE) {
      if (entry !== top) fireAtWindow('blur', entry);
    } else if (i === 0) {
      fireFocusEvent('blur', entry, sameDoc ? newElement : null, false);
      fireFocusEvent('focusout', entry, sameDoc ? newElement : null, true);
    }
  }
  if (operation !== operations) return;
  // (a document entered focuses its viewport until the element is focused)
  for (let i = n - 1; i > 0; i--) {
    const entry = next[i];
    if (entry[S].type === DOCUMENT_NODE) entry[S].focused = entry;
    else docOf(entry)[S].focused = entry;
  }
  for (let i = n - 1; i >= 0; i--) {
    const entry = next[i];
    if (entry[S].type !== DOCUMENT_NODE || entry === top) continue;
    if (i === 0) entry[S].focused = entry;
    fireAtWindow('focus', entry);
    if (operation !== operations) return;
  }
  // (the viewport of a document already in the chain, documentElement.focus())
  if (target[S].type === DOCUMENT_NODE) target[S].focused = target;
  if (newElement) {
    docOf(newElement)[S].focused = newElement;
    selectionFocused(docOf(newElement), newElement);
    fireFocusEvent('focus', newElement, sameDoc ? oldElement : null, false);
    fireFocusEvent('focusin', newElement, sameDoc ? oldElement : null, true);
  }
}

// The focusing steps (also the dialog focusing steps' last step,
// modern-apis.js, which focuses the dialog itself when nothing in it is
// focusable: always).
export function focus(target, always = false) {
  let area = target;
  const doc = docOf(target);
  const chained = doc[S].window?.[S].compat.frameFocus === true;
  // Getting the focusable area: the document element's is the viewport
  // (before jsdom 30.1.1 it is none), an iframe's its document's.
  if (!always && !isFocusableArea(area)) area = area === doc.documentElement && !doc[S].noView && chained ? doc : null;
  if (area === null) return;
  if (!chained) {
    if (currentFocus(doc) === area) return;
    updateFocus(doc, area);
    return;
  }
  const frameWindow = frameWindowOf(area);
  if (frameWindow !== null) area = frameWindow.document;
  focusChain(area);
}

// The unfocusing steps: only the focused element (or its document) can be
// unfocused, which focuses the viewport (from jsdom 30.1.1 the top-level
// one; a frame element's blur() does nothing). Before 24.1.2, focus and
// focusin then fire at the window.
function unfocus(target) {
  const doc = docOf(target);
  const compat = doc[S].window?.[S].compat;
  if (compat?.frameFocus === true) {
    if (frameWindowOf(target) !== null || deepestFocus(doc) !== target) return;
    let top = doc;
    for (let frame = frameElementOf(top); frame !== null; frame = frameElementOf(top)) top = frame[S].doc;
    focusChain(top);
    return;
  }
  const current = currentFocus(doc);
  if (target !== current && target !== doc) return;
  if (!isFocusableArea(target)) return;
  const old = compat?.blurFocusesWindow === true ? doc[S].focused : null;
  updateFocus(doc, doc, old ? doc : null);
  // (the events naming the element blurred, it naming the document)
  if (old && old !== doc) {
    fireAtWindow('focus', doc, old);
    fireAtWindow('focusin', doc, old);
  }
}

const TABINDEX_ZERO = new Set(['a', 'area', 'button', 'frame', 'iframe', 'input', 'object', 'select', 'textarea']);

// HTMLElement and SVGElement (the HTMLOrSVGElement mixin).
export const FOCUS_MEMBERS = {
  focus() {
    state(this);
    focus(this);
  },
  blur() {
    state(this);
    unfocus(this);
  },
  get tabIndex() {
    const s = state(this);
    const value = tabindexValue(this);
    if (value !== null) return value;
    if (s.ns === HTML_NS && (TABINDEX_ZERO.has(s.tag) || (s.tag === 'summary' && isDetailsSummary(this)))) return 0;
    return s.ns === SVG_NS && s.tag === 'a' ? 0 : -1;
  },
  set tabIndex(v) {
    state(this);
    writeAttribute(this, 'tabindex', String(Number(v) | 0));
  },
};

export const DOCUMENT_FOCUS_MEMBERS = {
  // The focused element, else the body (or document element) when this
  // document's viewport is focused or nothing is.
  get activeElement() {
    const s = state(this);
    const focused = s.focused;
    if (focused && focused !== this) {
      // Retargeted against the document: a focused element in a shadow tree shows as its host.
      const candidate = retarget(focused, this);
      return rootOf(candidate) === this ? candidate : null;
    }
    return this.body ?? this.documentElement;
  },
  // From jsdom 31 the top-level window's document has focus from the
  // start, a frame's or a created document's only once something in it is
  // focused (compat.topDocumentFocused; black box, 30.1.3 and 31.0.1).
  // Before jsdom 30.1.1, only while an element is focused (black box, #320).
  hasFocus() {
    const s = state(this);
    const w = s.window;
    if (s.focused && (s.focused !== this || w?.[S].compat.frameFocus === true)) return true;
    return w != null && w[S].compat.topDocumentFocused === true && !w[S].frameElement && w.document === this;
  },
};
