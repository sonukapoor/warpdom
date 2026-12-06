// Conditions as jsdom 31 has them: media queries, then @supports
// conditions, in one module (each module adds to the load time).
//
// Media queries as jsdom 31 reads, writes and evaluates them (black box,
// 31.0.1; #269 part E4), written from Media Queries 4 and 5: a query is a
// media type with an optional condition, or a condition; a condition is
// not, and or or over parenthesized conditions, media features and
// "general enclosed" text (anything else in parentheses, or a function),
// which evaluates to unknown. Unknown is false at the end, and stays
// unknown under not (not (foo: bar) is false).
//
// jsdom 31 evaluates a 1024 x 768 screen at 1dppx with 8 bits per color,
// a fine pointer that hovers, scripting, no preferences (light, no reduced
// motion, contrast, transparency or data), the browser display mode; the
// device's width and height are 0 (device-aspect-ratio is true alone,
// matches 0 / 0 only). Lengths: 1em, 1rem, 1ch and 1ic are 16px, 1ex 8px,
// 1lh 18.4px, 1cap 14.48px, the viewport and container units from the
// 1024 x 768 window.
//
// Written: a known feature with a valid value as "name: value" (a range
// as "a < name <= b"), lowercase, the value canonical (0 is 0px, .5em
// 0.5em, 1E2px 100px, numbers to 6 significant digits, a ratio as a / b, a
// math function simplified: calc(100px + 1px) is calc(101px)); anything
// else as written, trimmed, with its whitespace collapsed ((hover:BOGUS));
// all and a condition as the condition.
// A query that does not parse is "not all".

import { sixDigits, absoluteLength } from './lengths.js';
import { simplifyMath, mathValue } from './calc31.js';
import { escapeIdentifier, tokenizeValue, readUrl } from './css-values.js';
import { serializeString31 } from './parse31.js';

const VIEWPORT = { width: 1024, height: 768 };

// Range features: [type, value].
const RANGE = {
  __proto__: null,
  width: ['length', VIEWPORT.width],
  height: ['length', VIEWPORT.height],
  'device-width': ['length', 0],
  'device-height': ['length', 0],
  'aspect-ratio': ['ratio', VIEWPORT.width / VIEWPORT.height],
  'device-aspect-ratio': ['ratio', NaN],
  resolution: ['resolution', 1],
  color: ['integer', 8],
  'color-index': ['integer', 0],
  monochrome: ['integer', 0],
};
// Discrete features: [values, value].
const DISCRETE = {
  __proto__: null,
  orientation: [['portrait', 'landscape'], 'landscape'],
  scan: [['interlace', 'progressive'], 'progressive'],
  grid: [['0', '1'], '0'],
  update: [['none', 'slow', 'fast'], 'fast'],
  'overflow-block': [['none', 'scroll', 'paged'], 'scroll'],
  'overflow-inline': [['none', 'scroll'], 'scroll'],
  'color-gamut': [['srgb', 'p3', 'rec2020'], 'srgb'],
  'dynamic-range': [['standard', 'high'], 'standard'],
  'video-dynamic-range': [['standard', 'high'], 'standard'],
  'display-mode': [['browser', 'standalone', 'fullscreen', 'minimal-ui', 'picture-in-picture'], 'browser'],
  'forced-colors': [['none', 'active'], 'none'],
  'inverted-colors': [['none', 'inverted'], 'none'],
  pointer: [['none', 'coarse', 'fine'], 'fine'],
  'any-pointer': [['none', 'coarse', 'fine'], 'fine'],
  hover: [['none', 'hover'], 'hover'],
  'any-hover': [['none', 'hover'], 'hover'],
  'prefers-color-scheme': [['light', 'dark'], 'light'],
  'prefers-reduced-motion': [['no-preference', 'reduce'], 'no-preference'],
  'prefers-contrast': [['no-preference', 'more', 'less', 'custom'], 'no-preference'],
  'prefers-reduced-transparency': [['no-preference', 'reduce'], 'no-preference'],
  'prefers-reduced-data': [['no-preference', 'reduce'], 'no-preference'],
  scripting: [['none', 'initial-only', 'enabled'], 'enabled'],
  'environment-blending': [['opaque', 'additive'], 'opaque'],
  'nav-controls': [['none', 'back'], 'back'],
};
const MATCHING_TYPES = new Set(['all', 'screen']);
const RESERVED = new Set(['and', 'not', 'only', 'or', 'layer']);
const OFF = new Set(['none', 'no-preference', '0']);

// --- components ------------------------------------------------------------------------

// A query's top-level components: { ident }, { group: inner text, at } for
// (...), { fn: text, at } for name(...) (at: where the inner text or the
// name starts in the query, base: where text starts); null when something
// else is there.
// (escapes included: \73 creen is screen; a hex escape reads its digits
// one way only, so a long run of them does not backtrack)
const IDENT =
  /^(?:--|-?(?:[a-zA-Z_\u0080-\uffff]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))(?:\r\n|[ \t\n\r\f])?|\\[^\n\r\f0-9a-fA-F]))(?:[a-zA-Z0-9_\u0080-\uffff-]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))(?:\r\n|[ \t\n\r\f])?|\\[^\n\r\f0-9a-fA-F])*/;
function components(text, base = 0) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f') {
      i++;
      continue;
    }
    if (c === '(') {
      const end = closing(text, i);
      if (end < 0 || strayCloser(text, i + 1, end)) return null;
      out.push({ group: text.slice(i + 1, end), at: base + i + 1 });
      i = end + 1;
      continue;
    }
    const ident = IDENT.exec(text.slice(i));
    if (ident === null) return null;
    const after = i + ident[0].length;
    if (text[after] === '(') {
      const end = closing(text, after);
      if (end < 0 || strayCloser(text, after + 1, end)) return null;
      out.push({ fn: text.slice(i, end + 1), at: base + i });
      i = end + 1;
      continue;
    }
    out.push({ ident: decodeEscapes(ident[0]) });
    i = after;
  }
  return out;
}

// The index of the parenthesis closing the one at open, or -1.
function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
      if (i >= text.length) return -1;
    } else if (c === '\\') i++;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

// CSS whitespace only (U+00A0 is text: (width: 1024px\u00a0) is general
// enclosed).
const cssTrim = (text) => text.replace(/^[ \t\n\r\f]+|[ \t\n\r\f]+$/g, '');
const cssTrimEnd = (text) => text.replace(/[ \t\n\r\f]+$/, '');
// Text with its comments as spaces (strings kept): a comment separates
// components (screen /* x */ and (color) is screen and (color)).
function withoutComments(text) {
  if (!text.includes('/*')) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === '\\') {
      out += text.slice(i, i + 2);
      i++;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      out += ' ';
      i = end < 0 ? text.length : end + 1;
    } else out += c;
  }
  return out;
}

// Whether text[from...to] has a ] or } that closes nothing (strings
// skipped): the query or condition does not parse (black box, 31.0.1:
// @media (]) is not all, @supports not (]) drops its rule).
function strayCloser(text, from, to) {
  // (names read only where one can be a url: url( or an escape there)
  const names = URL_OR_ESCAPE.test(text);
  let square = 0,
    curly = 0;
  for (let i = from; i < to; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < to && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (names && IDENT_START.test(c)) {
      // (a name read whole from its start, so an unquoted url, u\72l( too,
      // is one token: url(a]b) closes nothing; foo\ url( is a function)
      i = Math.min(nameEnd(text, i), to) - 1;
    } else if (c === '[') square++;
    else if (c === '{') curly++;
    else if (c === ']' && --square < 0) return true;
    else if (c === '}' && --curly < 0) return true;
  }
  // (a [ or { left open too: not ([) is false)
  return square !== 0 || curly !== 0;
}

// Whether a url( at i starts an unquoted url (CSS Syntax): not where it
// continues a name, a hash, an at-keyword or a number (#url( and 1url( are
// a ( block after a hash and a dimension; #368 review).
const URL_OR_ESCAPE = /url\(|\\/i;
const urlStart = (text, i) => i === 0 || !/[\w\u0080-\uffff#@\\-]/.test(text[i - 1]);
// The index after the name at i (an unquoted url with its text, identAt),
// or after the character or escape there when no name starts there.
function nameEnd(text, i) {
  const word = identAt(text, i);
  if (word === null) return i + (text[i] === '\\' ? 2 : 1);
  return word[1] ?? word[0];
}

// Whitespace runs as one space outside strings; strings written as
// jsdom 31 writes them ("a\tb" is "a\9 b"; #348 review). asWritten (a
// container query's, serializeMedium31): the text as it is, trimmed.
let asWritten = false;
const WHITESPACE_RUN = /[ \t\n\r\f]+/g;
const NEWLINE = new Set(['\n', '\r', '\f']);
// keepSpace (a supported @supports declaration's): only its strings
// rewritten, its white space and comments kept.
const collapse = (text, keepSpace = false) => {
  const trimmed = keepSpace ? text : cssTrim(text);
  if (asWritten) return trimmed;
  const runs = keepSpace ? (t) => t : (t) => t.replace(WHITESPACE_RUN, ' ');
  if (!/["'\\]/.test(trimmed)) return runs(trimmed);
  // An escape outside a string stays as written (foo(a\"b) is no string;
  // #348 review); in a string, a backslash before a newline is dropped.
  let out = '';
  let run = 0;
  for (let i = 0; i < trimmed.length;) {
    const c = trimmed[i];
    // (a name as written, read whole: an unquoted url is one token, a /* in
    // it no comment, url(/*) "a\tb"; #368 review)
    const word = IDENT_START.test(c) ? identAt(trimmed, i) : null;
    if (word !== null) {
      const end = word[1] ?? word[0];
      out += runs(trimmed.slice(run, i)) + trimmed.slice(i, end);
      i = run = end;
    } else if (c === '\\') {
      out += runs(trimmed.slice(run, i)) + trimmed.slice(i, i + 2);
      i = run = i + 2;
    } else if (c === '/' && trimmed[i + 1] === '*') {
      // (a quote in a comment starts no string)
      const end = trimmed.indexOf('*/', i + 2);
      i = end < 0 ? trimmed.length : end + 2;
    } else if (c === '"' || c === "'") {
      out += runs(trimmed.slice(run, i));
      let value = '';
      let from = i + 1;
      let j = from;
      while (j < trimmed.length && trimmed[j] !== c && !NEWLINE.has(trimmed[j])) {
        if (trimmed[j] !== '\\') j++;
        else if (NEWLINE.has(trimmed[j + 1])) {
          value += decodeEscapes(trimmed.slice(from, j));
          j += trimmed[j + 1] === '\r' && trimmed[j + 2] === '\n' ? 3 : 2;
          from = j;
        } else j += 2;
      }
      out += serializeString31(value + decodeEscapes(trimmed.slice(from, Math.min(j, trimmed.length))));
      if (trimmed[j] === c) j++;
      i = run = j;
    } else i++;
  }
  return out + runs(trimmed.slice(run));
};

// --- the grammar -------------------------------------------------------------------------

// A node: { kind: 'type', not, only, type, condition }, { kind: 'not', of },
// { kind: 'and' | 'or', of: [...] }, { kind: 'parens', of }, { kind:
// 'feature', text, test }, { kind: 'enclosed', text }.
function query(text) {
  const parts = components(text);
  if (parts === null || parts.length === 0) return null;
  const word = (i) => parts[i]?.ident?.toLowerCase();
  if (parts[0].ident === undefined || (word(0) === 'not' && parts[1]?.ident === undefined))
    return condition(parts, 0, true);
  let i = 0;
  let not = false,
    only = false;
  if (word(0) === 'not' || word(0) === 'only') {
    not = word(0) === 'not';
    only = !not;
    i++;
  }
  const type = word(i);
  if (type === undefined || RESERVED.has(type)) return null;
  i++;
  if (i === parts.length) return { kind: 'type', not, only, type, condition: null };
  if (word(i) !== 'and') return null;
  const rest = condition(parts, i + 1, false);
  return rest === null ? null : { kind: 'type', not, only, type, condition: rest };
}

// parts[from...] as a condition (allowOr: or allowed), or null.
function condition(parts, from, allowOr) {
  const word = (i) => parts[i]?.ident?.toLowerCase();
  if (word(from) === 'not') {
    const of = inParens(parts[from + 1]);
    return of !== null && from + 2 === parts.length ? { kind: 'not', of } : null;
  }
  const first = inParens(parts[from]);
  if (first === null) return null;
  if (from + 1 === parts.length) return first;
  const op = word(from + 1);
  if (op !== 'and' && !(allowOr && op === 'or')) return null;
  const of = [first];
  for (let i = from + 1; i < parts.length; i += 2) {
    if (word(i) !== op) return null;
    const next = inParens(parts[i + 1]);
    if (next === null) return null;
    of.push(next);
  }
  return { kind: op, of };
}

// General enclosed text at rawQuery[at...at + length]: as written in a
// container query (comments and white space kept: ( x:a/**/b ); jsdom
// 31), from its tokens otherwise.
function enclosedText(at, length) {
  const text = rawQuery.slice(at, at + length);
  return asWritten ? text : tokenText(text);
}

function inParens(part) {
  if (part === undefined) return null;
  if (part.fn !== undefined) {
    // (an unquoted url is a url token, no function: url(a) and u\72l(a)
    // do not parse, url("a") does; #369 review)
    if (identAt(part.fn, 0)?.[1] !== undefined) return null;
    if (rawQuery !== null) return { kind: 'enclosed', text: enclosedText(part.at, part.fn.length) };
    const open = part.fn.indexOf('(');
    return { kind: 'enclosed', text: `${part.fn.slice(0, open)}(${collapse(part.fn.slice(open + 1, -1))})` };
  }
  if (part.group === undefined) return null;
  const inner = part.group;
  const parts = components(inner, part.at);
  if (parts !== null && parts.length > 0) {
    const first = parts[0];
    if (first.group !== undefined || first.fn !== undefined || first.ident?.toLowerCase() === 'not') {
      const nested = condition(parts, 0, true);
      if (nested !== null) return { kind: 'parens', of: nested };
    }
  }
  // (read with its comments blanked: a comment ends a token, so
  // (min-width: 1/**/px) is no feature but general enclosed text: written
  // (min-width: 1px) in a media query, matching nothing (CSSMediaRule
  // matches; #369 review), and as written in a container query)
  const read = feature(inner);
  if (read !== null) return read;
  const enclosed = rawQuery === null ? collapse(inner) : enclosedText(part.at, inner.length);
  return { kind: 'enclosed', text: `(${enclosed})` };
}

// --- features ------------------------------------------------------------------------------

const OPS = /(<=|>=|<|>|=)/;
function feature(inner) {
  const text = cssTrim(inner);
  const colon = text.indexOf(':');
  if (colon >= 0 && !/[<>=]/.test(text)) {
    let name = cssTrim(text.slice(0, colon)).toLowerCase();
    if (!IDENT_ONLY.test(name)) return null;
    name = decodeEscapes(name).toLowerCase();
    let prefix = '';
    if ((name.startsWith('min-') || name.startsWith('max-')) && RANGE[name.slice(4)] !== undefined) {
      prefix = name.slice(0, 3);
      name = name.slice(4);
    }
    const v = value(name, cssTrim(text.slice(colon + 1)), prefix === '');
    if (v === null) return null;
    const actual = actualOf(name);
    let test = v.value === null ? UNKNOWN : compare(actual, PREFIX_OPS[prefix], v.value, name);
    if (name === 'prefers-color-scheme') {
      usesScheme = true;
      test = v.value === 'dark' ? DARK : LIGHT;
    }
    return { kind: 'feature', text: `(${prefix ? `${prefix}-` : ''}${name}: ${v.text})`, test };
  }
  if (IDENT_ONLY.test(text)) {
    const name = decodeEscapes(text).toLowerCase();
    if (RANGE[name] === undefined && DISCRETE[name] === undefined) return null;
    return { kind: 'feature', text: `(${name})`, test: booleanOf(name) };
  }
  // A range: value op name, name op value, value op name op value.
  const pieces = text.split(OPS).map(cssTrim);
  if (pieces.length !== 3 && pieces.length !== 5) return null;
  let nameAt = 2;
  if (pieces.length === 3 && IDENT_ONLY.test(pieces[0]) && RANGE[decodeEscapes(pieces[0]).toLowerCase()]) nameAt = 0;
  const name = decodeEscapes(pieces[nameAt]).toLowerCase();
  if (RANGE[name] === undefined) return null;
  if (pieces.length === 5) {
    const a = pieces[1],
      b = pieces[3];
    const less = a[0] === '<' && b[0] === '<',
      greater = a[0] === '>' && b[0] === '>';
    if (!less && !greater) return null;
  }
  const actual = actualOf(name);
  let test = TRUE;
  const out = [];
  for (let i = 0; i < pieces.length; i += 2) {
    if (i === nameAt) {
      out.push(name);
      if (i + 1 < pieces.length) out.push(pieces[i + 1]);
      continue;
    }
    const v = value(name, pieces[i], false);
    if (v === null) return null;
    out.push(v.text);
    if (v.value === null) test = UNKNOWN;
    else if (test !== UNKNOWN) {
      const op = i < nameAt ? pieces[i + 1] : pieces[i - 1];
      const result = i < nameAt ? compare(v.value, op, actual, name) : compare(actual, op, v.value, name);
      if (result === FALSE) test = FALSE;
    }
    if (i + 1 < pieces.length) out.push(pieces[i + 1]);
  }
  return { kind: 'feature', text: `(${out.join(' ')})`, test };
}
const IDENT_ONLY =
  /^-?(?:[a-zA-Z_\u0080-\uffff]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n\r\f]?|\\[^\n\r\f0-9a-fA-F])(?:[a-zA-Z0-9_\u0080-\uffff-]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n\r\f]?|\\[^\n\r\f0-9a-fA-F])*$/;
const PREFIX_OPS = { '': '=', min: '>=', max: '<=' };

const TRUE = 1,
  FALSE = 0,
  UNKNOWN = 2,
  // prefers-color-scheme: the document's (evaluate: dark)
  DARK = 3,
  LIGHT = 4;
// Whether the query being read uses prefers-color-scheme.
let usesScheme = false;

// The viewport the query being read is evaluated in: jsdom 31's 1024 x 768,
// or a window's size (matchMedia, viewportMatches31). Features of the
// viewport's size are evaluated as the query is read.
let viewport = VIEWPORT;
function actualOf(name) {
  if (viewport !== VIEWPORT) {
    if (name === 'width') return viewport.width;
    if (name === 'height') return viewport.height;
    if (name === 'aspect-ratio') return viewport.width / viewport.height;
    // (Media Queries 4: portrait when the height is at least the width)
    if (name === 'orientation') return viewport.height >= viewport.width ? 'portrait' : 'landscape';
  }
  return RANGE[name] !== undefined ? RANGE[name][1] : DISCRETE[name][1];
}

function booleanOf(name) {
  if (name === 'device-aspect-ratio') return TRUE;
  if (RANGE[name] !== undefined) {
    const actual = actualOf(name);
    return actual !== 0 && !Number.isNaN(actual) ? TRUE : FALSE;
  }
  return OFF.has(actualOf(name)) ? FALSE : TRUE;
}

function compare(a, op, b, name) {
  // (the device's ratio, 0 / 0, equals 0 / 0 only)
  if (Number.isNaN(a) || Number.isNaN(b)) {
    if (typeof a === 'string' || typeof b === 'string') return op === '=' && a === b ? TRUE : FALSE;
    return Number.isNaN(a) && Number.isNaN(b) && (op === '=' || op.length === 2) && name === 'device-aspect-ratio'
      ? TRUE
      : FALSE;
  }
  if (typeof a === 'string') return op === '=' && a === b ? TRUE : FALSE;
  switch (op) {
    case '<':
      return a < b ? TRUE : FALSE;
    case '<=':
      return a <= b ? TRUE : FALSE;
    case '>':
      return a > b ? TRUE : FALSE;
    case '>=':
      return a >= b ? TRUE : FALSE;
    default:
      return a === b ? TRUE : FALSE;
  }
}

// A feature's value: { text, value } (value null: it evaluates to unknown),
// or null when it is not one of the feature's (the parentheses are then
// general enclosed). discreteOk: a discrete feature takes it (not with
// min-, max- or in a range).
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i;
const MATH = /^(?:calc|min|max|clamp)\(/i;
const LENGTH_CONTEXT = {
  em: () => 16,
  rem: () => 16,
  lh: () => 18.4,
  rlh: () => 18.4,
  capRatio: 0.905,
  allViewport: true,
};
function value(name, text, discreteOk) {
  if (text === '') return null;
  const discrete = DISCRETE[name];
  if (discrete !== undefined) {
    if (!discreteOk) return null;
    const v = decodeEscapes(text).toLowerCase();
    return discrete[0].includes(v) ? { text: v, value: v } : null;
  }
  const type = RANGE[name]?.[0];
  if (type === undefined) return null;
  if (type === 'ratio') {
    const slash = topLevelSlash(text);
    const a = number(slash < 0 ? text : cssTrim(text.slice(0, slash)));
    const b = slash < 0 ? { text: '1', value: 1 } : number(cssTrim(text.slice(slash + 1)));
    if (a === null || b === null || a.value < 0 || b.value < 0) return null;
    const ratio = a.value === 0 && b.value === 0 ? NaN : a.value / b.value;
    return { text: `${a.text} / ${b.text}`, value: ratio };
  }
  if (type === 'integer') {
    const n = number(text);
    if (n === null) return null;
    return { text: n.text, value: n.integer ? n.value : null };
  }
  if (MATH.test(text)) {
    const tok = oneToken(text);
    if (tok === null) return null;
    const simplified = simplifyMath(tok, type);
    // (no percentages: a media feature has nothing they are of)
    if (typeof simplified !== 'string' || simplified.includes('%')) return null;
    let v = null;
    // (from the calculation as written: its text keeps 6 digits)
    if (type === 'length')
      v = absoluteLength(fontUnits(text), LENGTH_CONTEXT) ?? absoluteLength(fontUnits(simplified), LENGTH_CONTEXT);
    else {
      const m = mathValue(tok);
      v = m !== null && RESOLUTION[m.unit] !== undefined ? m.v * RESOLUTION[m.unit] : null;
    }
    return { text: simplified, value: v };
  }
  const n = NUMBER.exec(text);
  if (n === null) return null;
  // (a unit's escapes decoded: 100\70 x is 100px)
  const unit = decodeEscapes(text.slice(n[0].length)).toLowerCase();
  const num = Number(n[0]);
  if (type === 'length') {
    if (unit === '') return num === 0 ? { text: '0px', value: 0 } : null;
    if (!/^[a-z]+$/.test(unit)) return null;
    const px = absoluteLength(`${num}${fontUnit(unit)}`, LENGTH_CONTEXT);
    return px === null ? null : { text: `${sixDigits(num)}${unit}`, value: px };
  }
  const factor = RESOLUTION[unit];
  return factor === undefined ? null : { text: `${sixDigits(num)}${unit}`, value: num * factor };
}
// A value of one token (a math function alone), or null.
function oneToken(text) {
  const tokens = tokenizeValue(text);
  return tokens?.length === 1 ? tokens[0] : null;
}

function topLevelSlash(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '/' && depth === 0) return i;
  }
  return -1;
}
const RESOLUTION = { __proto__: null, dppx: 1, x: 1, dpi: 1 / 96, dpcm: 2.54 / 96 };

// A number, or a math function of numbers: { text, value, integer }.
function number(text) {
  if (MATH.test(text)) {
    const tok = oneToken(text);
    const simplified = tok === null ? undefined : simplifyMath(tok, 'number');
    if (typeof simplified !== 'string') return null;
    const m = mathValue(tok);
    return m === null || m.unit !== '' ? null : { text: simplified, value: m.v, integer: Number.isInteger(m.v) };
  }
  const n = NUMBER.exec(text);
  if (n === null || n[0].length !== text.length) return null;
  const value = Number(text);
  return { text: sixDigits(value), value, integer: /^[+-]?\d+$/.test(text) };
}

// ch and rch are an em in jsdom 31's media queries (half an em in its
// computed values, lengths.js).
const FONT_UNITS = { __proto__: null, ch: 'ic', rch: 'ric' };
const fontUnit = (unit) => FONT_UNITS[unit] ?? unit;
const fontUnits = (text) => text.replace(/(\d)(r?)ch\b/gi, '$1$2ic');

// --- evaluation and serialization ------------------------------------------------------------

function evaluate(node, dark) {
  switch (node.kind) {
    case 'type': {
      let result = MATCHING_TYPES.has(node.type) ? TRUE : FALSE;
      if (node.condition !== null && result === TRUE) result = evaluate(node.condition, dark);
      if (result === UNKNOWN) return UNKNOWN;
      return node.not ? 1 - result : result;
    }
    case 'not': {
      const r = evaluate(node.of, dark);
      return r === UNKNOWN ? UNKNOWN : 1 - r;
    }
    case 'and': {
      let result = TRUE;
      for (const n of node.of) {
        const r = evaluate(n, dark);
        if (r === FALSE) return FALSE;
        if (r === UNKNOWN) result = UNKNOWN;
      }
      return result;
    }
    case 'or': {
      let result = FALSE;
      for (const n of node.of) {
        const r = evaluate(n, dark);
        if (r === TRUE) return TRUE;
        if (r === UNKNOWN) result = UNKNOWN;
      }
      return result;
    }
    case 'parens':
      return evaluate(node.of, dark);
    case 'feature':
      if (node.test === DARK) return dark() ? TRUE : FALSE;
      if (node.test === LIGHT) return dark() ? FALSE : TRUE;
      return node.test;
    default:
      return UNKNOWN;
  }
}

function serialize(node) {
  switch (node.kind) {
    case 'type': {
      // (all and a condition is the condition)
      if (node.type === 'all' && !node.not && !node.only && node.condition !== null) return serialize(node.condition);
      // (a type written as an identifier: x\  and \31 a stay escaped)
      let head = escapeIdentifier(node.type);
      if (node.not) head = `not ${head}`;
      else if (node.only) head = `only ${head}`;
      return node.condition === null ? head : `${head} and ${serialize(node.condition)}`;
    }
    case 'not':
      return `not ${serialize(node.of)}`;
    case 'and':
    case 'or':
      return node.of.map(serialize).join(` ${node.kind} `);
    case 'parens':
      return `(${serialize(node.of)})`;
    default:
      return node.text;
  }
}

// The query being read as written, its comments kept (null for a
// container query given without it): general enclosed text is taken from
// it (enclosedText; #366).
let rawQuery = null;
// A query read: { node, scheme } (node null when it does not parse;
// scheme: whether it uses prefers-color-scheme). Text nested too deep to
// read here (thousands of parentheses; jsdom 31 drops a style sheet nested
// over 128 deep, cssom.js) is general enclosed text. raw: the text as
// written, when text is it with its comments blanked (a container
// query's, serializeMedium31).
function read(text, raw = null) {
  usesScheme = false;
  let node = null;
  try {
    if (raw !== null) {
      if (!badUrlIn(raw)) {
        rawQuery = raw;
        node = query(text);
      }
    } else if (asWritten) node = query(withoutComments(text));
    else if (!badUrlIn(text)) {
      rawQuery = text;
      node = query(blankComments(text));
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    node = { kind: 'enclosed', text: collapse(text) };
  } finally {
    rawQuery = null;
  }
  return { node, scheme: usesScheme };
}

// One query as jsdom 31 writes it ("not all" when it does not parse).
// written: a container query's, general enclosed text as written; raw:
// its text as written when text is that with its comments blanked
// (blankComments, the same offsets).
export function serializeMedium31(text, written = false, raw = null) {
  asWritten = written;
  try {
    const { node } = read(String(text), raw);
    return node === null ? 'not all' : serialize(node);
  } finally {
    asWritten = false;
  }
}

// Whether a query matches, read as written (jsdom 31 evaluates the
// values given, not the 6 digits it writes: (width: 1024.0000001px) is
// written (width: 1024px) and does not match). dark(): whether the
// document's color scheme is dark (its first meta color-scheme), asked
// only by prefers-color-scheme. Read queries are kept by text: a page has
// few; the result too where it is the same in every document.
const queries = new Map();
const NO_DARK = () => false;
export function mediumMatches31(text, dark = NO_DARK) {
  let entry = queries.get(text);
  if (entry === undefined) {
    entry = read(text);
    entry.result = entry.node === null || entry.scheme ? null : evaluate(entry.node, NO_DARK) === TRUE;
    if (queries.size > 1000) queries.clear();
    queries.set(text, entry);
  }
  if (entry.result !== null) return entry.result;
  return entry.node !== null && evaluate(entry.node, dark) === TRUE;
}

// Whether one query matches in a viewport of the given size (matchMedia:
// the window's innerWidth and innerHeight), otherwise as mediumMatches31.
// Viewport units in the query's values stay those of 1024 x 768. Read
// queries are kept by size and text.
const sized = new Map();
export function viewportMatches31(text, dark, width, height) {
  if (width === VIEWPORT.width && height === VIEWPORT.height) return mediumMatches31(text, dark);
  const key = `${width} ${height} ${text}`;
  let entry = sized.get(key);
  if (entry === undefined) {
    viewport = { width, height };
    try {
      entry = read(text);
    } finally {
      viewport = VIEWPORT;
    }
    if (sized.size > 1000) sized.clear();
    sized.set(key, entry);
  }
  return entry.node !== null && evaluate(entry.node, dark) === TRUE;
}

// --- @supports ---------------------------------------------------------------------------

// @supports conditions as jsdom 31 reads, writes and evaluates them (black
// box, 31.0.1; #269 part E4), written from CSS Conditional Rules 5: not,
// and or or (not mixed) over parenthesized conditions, declarations and
// the selector(), font-tech(), font-format() and at-rule() functions;
// anything else (general enclosed) is false. A rule whose prelude does not
// parse is dropped (parseSupports31 null). Written: keywords in lowercase
// with one space around them, a declaration as written, a function's
// argument trimmed (lowercase in font-tech() and font-format()).
//
// A declaration is supported when its value is valid for the property,
// !important allowed; a custom property's when it has no ; (--x: is
// supported). selector() takes one complex selector the engine knows.

const FONT_TECH = new Set([
  'features-opentype',
  'features-aat',
  'features-graphite',
  'color-colrv0',
  'color-colrv1',
  'color-svg',
  'color-sbix',
  'color-cbdt',
  'variations',
  'palettes',
  'incremental',
]);
const FONT_FORMAT = new Set(['collection', 'embedded-opentype', 'opentype', 'svg', 'truetype', 'woff', 'woff2']);
const AT_RULES = new Set([
  'media',
  'supports',
  'layer',
  'container',
  'scope',
  'import',
  'namespace',
  'font-face',
  'keyframes',
  'page',
  'counter-style',
  'font-feature-values',
  'property',
  'starting-style',
  'font-palette-values',
  'view-transition',
  'position-try',
  'function',
  // page margin boxes and @font-feature-values blocks
  'top-left-corner',
  'top-left',
  'top-center',
  'top-right',
  'top-right-corner',
  'bottom-left-corner',
  'bottom-left',
  'bottom-center',
  'bottom-right',
  'bottom-right-corner',
  'left-top',
  'left-middle',
  'left-bottom',
  'right-top',
  'right-middle',
  'right-bottom',
  'stylistic',
  'historical-forms',
  'styleset',
  'character-variant',
  'swash',
  'ornaments',
  'annotation',
]);

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

// Top-level components: { ident }, { group: inner, raw }, { fn: name,
// inner, rawInner }. text: raw with its comments blanked (blankComments),
// so the two have the same offsets; raw: as written.
function supportsComponents(text, raw) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    if (isSpace(text[i])) {
      i++;
      continue;
    }
    if (text[i] === '(') {
      const end = supportsClosing(text, i);
      if (end < 0) return null;
      out.push({ group: text.slice(i + 1, end), raw: raw.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const ident = IDENT.exec(text.slice(i));
    if (ident === null) return null;
    const after = i + ident[0].length;
    if (text[after] === '(') {
      const end = supportsClosing(text, after);
      if (end < 0 || strayCloser(text, after + 1, end)) return null;
      out.push({ fn: decodeEscapes(ident[0]), inner: text.slice(after + 1, end), rawInner: raw.slice(after + 1, end) });
      i = end + 1;
      continue;
    }
    out.push({ ident: decodeEscapes(ident[0]) });
    i = after;
  }
  return out;
}

// The index of the parenthesis closing the one at open (strings and
// escapes skipped), or -1. Read with comments blanked (blankComments), so
// a /* left is an unquoted url's: (--x:url(/*)) closes (#368 review).
function supportsClosing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (c === '\\') i++;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i;
  }
  return -1;
}

// A condition: { kind: 'not', of } | { kind: 'and' | 'or', of: [...] } |
// { kind: 'parens', of } | { kind: 'decl', text } | { kind: 'fn', name,
// arg } | { kind: 'enclosed', text }; null when it does not parse.
function supportsCondition(parts) {
  if (parts === null || parts.length === 0) return null;
  const word = (i) => parts[i]?.ident?.toLowerCase();
  if (word(0) === 'not') {
    if (parts.length !== 2) return null;
    const of = supportsInParens(parts[1]);
    return of === null ? null : { kind: 'not', of };
  }
  const first = supportsInParens(parts[0]);
  if (first === null) return null;
  if (parts.length === 1) return first;
  const op = word(1);
  if (op !== 'and' && op !== 'or') return null;
  const of = [first];
  for (let i = 1; i < parts.length; i += 2) {
    if (word(i) !== op) return null;
    const next = supportsInParens(parts[i + 1]);
    if (next === null) return null;
    of.push(next);
  }
  return { kind: op, of };
}

function supportsInParens(part) {
  if (part === undefined || part.ident !== undefined) return null;
  if (part.fn !== undefined)
    return { kind: 'fn', name: part.fn.toLowerCase(), fn: part.fn, arg: part.inner, rawArg: part.rawInner };
  if (strayCloser(part.group, 0, part.group.length)) return null;
  const nested = supportsComponents(part.group, part.raw);
  // (a condition in parentheses: one that starts with a group, not or a
  // function, (selector(div)) too)
  if (
    nested !== null &&
    nested.length > 0 &&
    (nested[0].group !== undefined || nested[0].fn !== undefined || nested[0].ident?.toLowerCase() === 'not')
  ) {
    const of = supportsCondition(nested);
    if (of !== null) return { kind: 'parens', of };
  }
  return { kind: 'decl', text: part.group, raw: part.raw };
}

// A prelude's condition, or null when the rule is dropped. Read with its
// comments as white space; the text as written kept for writing it.
export function parseSupports31(text) {
  const raw = String(text);
  if (badUrlIn(raw)) return null;
  return supportsCondition(supportsComponents(blankComments(raw), raw));
}

// A condition as jsdom 31 writes it (black box, 31.0.1; #366): a supported
// declaration as written, comments and white space too ((color:/**/red));
// anything else from its tokens (tokenText: (foo/**/bar) is (foobar)). A
// supported selector() is written as a style rule's selector
// (writeSelector: selector(a>b) is selector(a > b)). declaration and
// selector as supportsHold31 takes them.
export function serializeSupports31(node, declaration, selector, writeSelector) {
  const write = (n) => serializeSupports31(n, declaration, selector, writeSelector);
  switch (node.kind) {
    case 'not':
      return `not ${write(node.of)}`;
    case 'and':
    case 'or':
      return node.of.map(write).join(` ${node.kind} `);
    case 'parens':
      return `(${write(node.of)})`;
    case 'decl':
      if (!supportsHold31(node, declaration, selector)) return `(${tokenText(node.raw)})`;
      // (a custom property's as written, its strings too: (--x:"a\tb"),
      // (\2d -x:"a\tb"))
      return customProperty(node.text) ? `(${node.raw})` : `(${collapse(node.raw, true)})`;
    default: {
      const arg = tokenText(node.rawArg);
      if (node.name === 'font-tech' || node.name === 'font-format' || node.name === 'env')
        return `${node.name}(${arg.toLowerCase()})`;
      if (node.name === 'selector') {
        const written = supportsHold31(node, declaration, selector) ? writeSelector(cssTrim(node.rawArg)) : null;
        return `selector(${written ?? arg})`;
      }
      if (node.name === 'at-rule') return `at-rule(${arg})`;
      return `${node.fn}(${arg})`;
    }
  }
}

// Comments and unquoted urls, for reading a condition as jsdom 31 does: a
// comment is white space between tokens and nothing inside an unquoted url
// (url(a/**/b) is the url a/**/b) or a string.
const IDENT_AT = new RegExp(IDENT.source.slice(1), 'y');
const IDENT_START = /[A-Za-z_\u0080-\uffff\\-]/;
// The index after the string that starts at i (or the text's end).
function stringEnd(text, i) {
  const q = text[i];
  let j = i + 1;
  while (j < text.length && text[j] !== q) j += text[j] === '\\' ? 2 : 1;
  return j + 1;
}
// For an identifier at i: [its end], or [its end, the end of the unquoted
// url it starts (after its ")", or the text's end), the url as it reads
// (escapes decoded; null for a bad url: url(a b)), whether its ")" is
// there]; null when no identifier starts at i.
function identAt(text, i) {
  IDENT_AT.lastIndex = i;
  const m = IDENT_AT.exec(text);
  if (m === null) return null;
  const end = i + m[0].length;
  if (text[end] !== '(' || !urlStart(text, i) || decodeEscapes(m[0]).toLowerCase() !== 'url') return [end];
  let from = end + 1;
  while (isSpace(text[from])) from++;
  if (text[from] === '"' || text[from] === "'") return [end];
  let close = from;
  // (a NUL reads as U+FFFD, as CSS Syntax's input; looked for in this url
  // only, in the same pass, so many urls are no quadratic scan)
  let nul = false;
  while (close < text.length && text[close] !== ')') {
    if (text[close] === '\0' || text[close + 1] === '\0') nul = true;
    close += text[close] === '\\' ? 2 : 1;
  }
  const read = nul ? readUrl(text.slice(end + 1, close + 1).replace(/\0/g, '\uFFFD'), 0) : readUrl(text, end + 1);
  return [end, Math.min(close + 1, text.length), read === null ? null : read.url, close < text.length];
}
// A url's text as jsdom 31 writes an unquoted url (black box, 31.0.1):
// \, a quote, a parenthesis and a space escaped with a backslash (a\ ), a
// control character as a hex escape (a\9 ), the rest as it is (a\62  is
// ab).
function urlText31(url) {
  let out = '';
  for (let i = 0; i < url.length; i++) {
    const c = url[i];
    const code = url.charCodeAt(i);
    if (code < 32 || code === 127) out += `\\${code.toString(16)} `;
    else if (c === '\\' || c === '"' || c === "'" || c === '(' || c === ')' || c === ' ') out += `\\${c}`;
    else out += c;
  }
  return out;
}
// Whether text has a bad url (url(a b)): jsdom 31 drops a rule whose
// condition has one, and does not support such a condition.
function badUrlIn(text) {
  if (!URL_OR_ESCAPE.test(text)) return false;
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '"' || c === "'") i = stringEnd(text, i);
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 2;
    } else if (IDENT_START.test(c)) {
      const word = identAt(text, i);
      if (word === null) i += c === '\\' ? 2 : 1;
      else if (word[1] !== undefined && word[2] === null) return true;
      else i = word[1] ?? word[0];
    } else i++;
  }
  return false;
}
// Whether a declaration's text (comments blanked) names a custom property,
// its name read with its escapes (\2d -x is --x).
function customProperty(text) {
  const colon = text.indexOf(':');
  const name = text.slice(0, colon).trim();
  return name.includes('\\') ? decodeEscapes(name).startsWith('--') : name.startsWith('--');
}
// text with each comment as spaces of its length (the offsets kept).
export function blankComments(text) {
  if (!text.includes('/*')) return text;
  let out = '';
  let from = 0;
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '"' || c === "'") i = stringEnd(text, i);
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(from, i) + ' '.repeat(stop - i);
      i = from = stop;
    } else if (IDENT_START.test(c)) {
      const word = identAt(text, i);
      if (word === null) i += c === '\\' ? 2 : 1;
      else i = word[1] ?? word[0];
    } else i++;
  }
  return out + text.slice(from);
}
// A condition's text from its tokens, as jsdom 31 writes what it does not
// read as a supported declaration: comments dropped ((foo/**/bar) is
// (foobar)), white space runs as one space and trimmed, strings as jsdom
// writes them, an unquoted url as url(text) (URL( a ) is url(a)), no white
// space just inside a block (a( b ) is a(b), [ a ] is [a]), a name as it
// reads (a\31  is a1, u\72l( a url; #368 review).
// A number as jsdom 31 writes one from its token: a JavaScript number of
// six significant digits (1E3 is 1000, 1.23456789 is 1.23457, 1e21 is
// 1e+21, 1e400 is Infinity, +1 is 1, -0 is 0; black box, 31.0.1; #366).
const numberText31 = (text) => String(Number(Number(text).toPrecision(6)));
const NUMBER_START = /[\d+.-]/;
// (CSS Syntax: a sign, digits with a fraction, an exponent with digits)
const NUMBER_AT = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/y;
// The index after the number at i, or -1.
function numberEnd(text, i) {
  if (!NUMBER_START.test(text[i])) return -1;
  NUMBER_AT.lastIndex = i;
  return NUMBER_AT.test(text) ? NUMBER_AT.lastIndex : -1;
}
const NAME_CHAR = /[\w\u0080-\uffff-]/;
// The index after the name characters and escapes from i (CSS Syntax: an
// escape's hex digits and the white space after them; a backslash before
// a newline ends it).
const HASH_ESCAPE = /\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\n\r\f])?|[^\n\r\f])/y;
function hashEnd(text, i) {
  while (i < text.length) {
    if (NAME_CHAR.test(text[i])) i++;
    else if (text[i] === '\\') {
      HASH_ESCAPE.lastIndex = i;
      if (!HASH_ESCAPE.test(text)) break;
      i = HASH_ESCAPE.lastIndex;
    } else break;
  }
  return i;
}
function tokenText(raw) {
  let out = '';
  // (out up to keep ends in a token, whose white space is its own: a\ )
  let keep = 0;
  let from = 0;
  // (white space between tokens as one space; none after a run of it)
  const flush = (to) => {
    let piece = raw.slice(from, to).replace(WHITESPACE_RUN, ' ');
    if (piece[0] === ' ' && out.length > keep && out[out.length - 1] === ' ') piece = piece.slice(1);
    out += piece;
  };
  const token = (text, end) => {
    out += text;
    keep = out.length;
    from = end;
  };
  for (let i = 0; i < raw.length;) {
    const c = raw[i];
    if (c === '"' || c === "'") {
      flush(i);
      const end = stringEnd(raw, i);
      // (as jsdom writes strings; at the token, so a quote decoded in a
      // hash's name starts none: #1\"ab is #1"ab; #369 review)
      token(collapse(raw.slice(i, end), true), end);
      i = end;
    } else if (c === '/' && raw[i + 1] === '*') {
      flush(i);
      const end = raw.indexOf('*/', i + 2);
      i = from = end < 0 ? raw.length : end + 2;
    } else if (c === '(' || c === '[' || c === '{') {
      flush(i);
      i++;
      // (white space and comments after the opener dropped)
      while (i < raw.length && (isSpace(raw[i]) || (raw[i] === '/' && raw[i + 1] === '*'))) {
        if (raw[i] === '/') {
          const end = raw.indexOf('*/', i + 2);
          i = end < 0 ? raw.length : end + 2;
        } else i++;
      }
      token(c, i);
    } else if (c === ')' || c === ']' || c === '}') {
      flush(i);
      out = out.slice(0, keep) + cssTrimEnd(out.slice(keep));
      i++;
      token(c, i);
    } else if (c === '#' && hashEnd(raw, i + 1) > i + 1 && identAt(raw, i + 1) === null) {
      // (a hash whose name is no identifier: its name written as it
      // reads, no number in it, #1\31 1E3 is #111E3; one that is, as a
      // name, #a\31  is #a1; #369 review)
      flush(i);
      const end = hashEnd(raw, i + 1);
      token(`#${decodeEscapes(raw.slice(i + 1, end))}`, end);
      i = end;
    } else if (numberEnd(raw, i) !== -1) {
      flush(i);
      const end = numberEnd(raw, i);
      // (a unit: a name right after it, lowercased: 1PX is 1px, 1URL( is
      // 1url( and a ( block)
      const unit = raw[end] === '%' ? null : identAt(raw, end);
      if (raw[end] === '%') token(`${numberText31(raw.slice(i, end))}%`, end + 1);
      else if (unit === null) token(numberText31(raw.slice(i, end)), end);
      else
        token(
          numberText31(raw.slice(i, end)) + escapeIdentifier(decodeEscapes(raw.slice(end, unit[0])).toLowerCase()),
          unit[0],
        );
      i = from;
    } else if (IDENT_START.test(c)) {
      const word = identAt(raw, i);
      if (word === null) {
        i += c === '\\' ? 2 : 1;
        continue;
      }
      flush(i);
      // (a name written from what it reads: a\31 is a1, a\  stays)
      // (one without escapes reads as itself)
      if (word[1] === undefined) {
        const name = raw.slice(i, word[0]);
        let written = name.includes('\\') ? escapeIdentifier(decodeEscapes(name)) : name;
        // (a url( function, its argument a string, in lowercase: URL("a")
        // is url("a"); other names as written; #369 review)
        // (not a hash's or an at-keyword's name: #URL( stays)
        if (raw[word[0]] === '(' && written.length === 3 && written.toLowerCase() === 'url' && urlStart(raw, i))
          written = 'url';
        token(written, word[0]);
      } else token(`url(${urlText31(word[2])})`, word[1]);
      i = from;
    } else i++;
  }
  flush(raw.length);
  out = out.slice(0, keep) + cssTrimEnd(out.slice(keep));
  return out.replace(/^[ \t\n\r\f]+/, '');
}

// Whether a condition holds. declaration(name, value): whether a property
// takes the value; selector(text): whether the engine knows the selector.
export function supportsHold31(node, declaration, selector) {
  switch (node.kind) {
    case 'not':
      return !supportsHold31(node.of, declaration, selector);
    case 'and':
      return node.of.every((n) => supportsHold31(n, declaration, selector));
    case 'or':
      return node.of.some((n) => supportsHold31(n, declaration, selector));
    case 'parens':
      return supportsHold31(node.of, declaration, selector);
    case 'decl': {
      const colon = node.text.indexOf(':');
      if (colon < 0) return false;
      const name = node.text.slice(0, colon).trim();
      if (!IDENT_ONLY.test(name) && !name.startsWith('--')) return false;
      // (an escaped name is read decoded: \64 isplay is display)
      return supportedDeclaration31(
        name.startsWith('--') ? name : decodeEscapes(name),
        node.text.slice(colon + 1),
        declaration,
        true,
      );
    }
    default: {
      const arg = node.arg.trim();
      switch (node.name) {
        case 'selector':
          // (the selector read as written: a comment ends a token, so
          // selector(a/**/b) is two type selectors, not a b; #366)
          return arg !== '' && !hasTopLevelComma(arg) && knownPseudoElements(arg) && selector(cssTrim(node.rawArg));
        case 'env':
          return ENV.has(arg.toLowerCase());
        case 'font-tech':
          return FONT_TECH.has(arg.toLowerCase());
        case 'font-format':
          return FONT_FORMAT.has(arg.toLowerCase());
        case 'at-rule':
          return arg.startsWith('@') && AT_RULES.has(arg.slice(1).toLowerCase());
        default:
          return false;
      }
    }
  }
}

// A declaration (name, value) as a condition holds it: a custom property
// with no ; in its value, another property with a valid value (!important
// allowed where it is a condition's).
export function supportedDeclaration31(name, value, declaration, important) {
  // (-- alone is no property name; a bad url is no value: url(a b))
  if (name === '--' || badUrlIn(value)) return false;
  // (comments are not the value's: --x: /* ; */ is fine; one in an
  // unquoted url is: url(a/**/b); #366)
  value = blankComments(value);
  // (no ! at its top level but a priority where a condition has the
  // declaration, and no closer of nothing: --x, a !important, --x, a)b
  // and (--x: a!b) are unsupported, (--x: a !important) is)
  if (name.startsWith('--')) {
    const own = important ? value.replace(/!\s*important\s*$/i, '') : value;
    return !topLevelSemicolon(own) && !strayTopLevel(own);
  }
  let text = value.trim();
  if (important) text = text.replace(/!\s*important\s*$/i, '').trim();
  return text !== '' && !topLevelSemicolon(text) && declaration(name, text);
}

// Whether a custom property's value has a ! outside blocks, or a closer
// that closes nothing or not the last opener ((a] and a) are unsupported;
// strings and unquoted urls skipped: "a]", url(a]b)).
function strayTopLevel(text) {
  // (names read only where one can be a url: url( or an escape there)
  const names = URL_OR_ESCAPE.test(text);
  const open = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (names && IDENT_START.test(c)) {
      // (a name read whole from its start: an unquoted url is one token,
      // url(a]b); foo\ url( is a function)
      i = nameEnd(text, i) - 1;
    } else if (c === '(') open.push(')');
    else if (c === '[') open.push(']');
    else if (c === '{') open.push('}');
    else if (c === ')' || c === ']' || c === '}') {
      // (a closer that matches no opener, or not the last one: (a] and
      // f(] are unsupported, black box 31.0.1)
      if (open.pop() !== c) return true;
    } else if (c === '!' && open.length === 0) return true;
  }
  return false;
}

// CSS.supports(condition): what is left open at the end (a string, a
// block, a function) closed there, as CSS Syntax reads input (black box,
// 31.0.1: (display: grid is supported).
export function closedAtEnd31(text) {
  // (names read only where one can be a url: url( or an escape there)
  const names = URL_OR_ESCAPE.test(text);
  const open = [];
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      if (j >= text.length) {
        quote = c;
        break;
      }
      i = j;
    } else if (names && IDENT_START.test(c)) {
      // (an unquoted url is one token: (--x:url(a[b)) has nothing open;
      // one open at the end is closed there)
      const word = identAt(text, i);
      if (word === null) i += c === '\\' ? 1 : 0;
      else if (word[1] === undefined) i = word[0] - 1;
      else if (word[3]) i = word[1] - 1;
      else {
        open.push(')');
        break;
      }
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
    } else if (c === '(') open.push(')');
    else if (c === '[') open.push(']');
    else if (c === '{') open.push('}');
    else if ((c === ')' || c === ']' || c === '}') && open[open.length - 1] === c) open.pop();
  }
  if (open.length === 0 && quote === '') return text;
  return text + quote + open.reverse().join('');
}

function topLevelSemicolon(text) {
  // (names read only where one can be a url: url( or an escape there)
  const names = URL_OR_ESCAPE.test(text);
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (names && IDENT_START.test(c)) {
      // (a name read whole from its start: an unquoted url is one token,
      // url(a]b); foo\ url( is a function)
      i = nameEnd(text, i) - 1;
    } else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ';' && depth <= 0) return true;
  }
  return false;
}

// selector(): the pseudo-elements jsdom 31 knows (black box, 31.0.1;
// ::-webkit-scrollbar, ::cue and made-up names are not).
export const PSEUDO_ELEMENTS = new Set([
  'before',
  'after',
  'first-line',
  'first-letter',
  'marker',
  'placeholder',
  'selection',
  'backdrop',
  'file-selector-button',
  'part(',
  'slotted(',
  'highlight(',
  'grammar-error',
  'spelling-error',
  'target-text',
  'details-content',
  'view-transition',
  'view-transition-group(',
  'view-transition-image-pair(',
  'view-transition-old(',
  'view-transition-new(',
  'column',
  'scroll-marker',
  'scroll-marker-group',
  'scroll-button(',
  'picker(',
  'picker-icon',
  'checkmark',
  'search-text',
]);
const STRING = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g;
const PSEUDO_ELEMENT =
  /::((?:-?[a-zA-Z_]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n\r\f]?|\\[^\n\r\f0-9a-fA-F])(?:[a-zA-Z0-9_\u0080-\uffff-]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n\r\f]?|\\[^\n\r\f0-9a-fA-F])*)(\()?/g;
// A name with its escapes decoded (::b\65 fore is ::before).
// An escape's code point: U+FFFD for zero, a surrogate or one past
// U+10FFFF (CSS Syntax, consume an escaped code point).
const escapedCodePoint = (cp) => (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? 0xfffd : cp);
export const decodeEscapes = (name) =>
  name.replace(/\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\n\r\f])?|\\(.)/g, (m, hex, ch) =>
    hex === undefined ? ch : String.fromCodePoint(escapedCodePoint(parseInt(hex, 16))),
  );
function knownPseudoElements(text) {
  // (::x in a string is no pseudo-element)
  for (const m of text.replace(STRING, '""').matchAll(PSEUDO_ELEMENT))
    if (!PSEUDO_ELEMENTS.has(decodeEscapes(m[1]).toLowerCase() + (m[2] ?? ''))) return false;
  return true;
}

// env(): the names jsdom 31 knows, alone (no fallback).
const ENV = new Set([
  'preferred-text-scale',
  ...['top', 'right', 'bottom', 'left'].flatMap((s) => [`safe-area-inset-${s}`, `safe-area-max-inset-${s}`]),
  ...['width', 'height', 'top', 'right', 'bottom', 'left'].map((s) => `viewport-segment-${s}`),
]);

function hasTopLevelComma(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) return true;
  }
  return false;
}
