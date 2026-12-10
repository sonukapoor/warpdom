// A nested style rule's selector list as jsdom 29 and 30 read it (black
// box, 29.1.1 and 30.1.3): checked, then made relative. The check is loose
// about structure (combinators anywhere: > > .b and .b > are taken;
// unknown pseudo-classes with any arguments: :hover(.b!!)) and strict
// about what a compound holds (.b!!, 1.b, "s", [x!=y], .b: are refused),
// and reads the arguments of the logical, nth and language
// pseudo-classes. Written from those measurements.

const WHITESPACE = new Set([' ', '\t', '\n', '\r', '\f']);
const isSpace = (c) => WHITESPACE.has(c);
const SELECTOR_ARGUMENTS = new Set([
  'is',
  'where',
  'not',
  'has',
  'matches',
  'any',
  '-webkit-any',
  '-moz-any',
  'host',
  'host-context',
  'slotted',
  'current',
  'past',
  'future',
  'cue',
]);
const NTH = new Set(['nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type', 'nth-col', 'nth-last-col']);
const NTH_OF = new Set(['nth-child', 'nth-last-child']);
const WORDS = new Set(['lang', 'dir']);
const ANB = /^(?:odd|even|[+-]?\d*n(?:[ \t\n\r\f]*[+-][ \t\n\r\f]*\d+)?|[+-]?\d+)/i;

// Whether jsdom 29 and 30 take text, a nested rule's selector list (its
// prelude, CSS whitespace trimmed). A comma at its end, with only white
// space after it, is taken (.b,), an empty selector elsewhere is not.
// One nested too deeply for the call stack is refused, as jsdom refuses
// :is() nested 3,000 deep.
export function selectorList30(text) {
  const p = { text, i: 0 };
  try {
    return list(p, true) && p.i === text.length;
  } catch (err) {
    if (err instanceof RangeError) return false;
    throw err;
  }
}

// A nested selector list made relative as jsdom 29 and 30 make it: when
// it is taken, each selector without & (anywhere in its text: [x="&"]
// has one) gets & before it, with white space and comments trimmed from
// both ends of each, joined with ", " (.b ,.c is & .b, & .c); otherwise
// the whole text gets & before it (.b!!, .c is & .b!!, .c).
export function nestedSelector30(prelude) {
  if (!selectorList30(prelude)) return `& ${prelude}`;
  const selectors = splitList(prelude).map(trimEdges);
  if (selectors.length > 1 && selectors[selectors.length - 1] === '') selectors.pop();
  return selectors.map((s) => (s.includes('&') ? s : `& ${s}`)).join(', ');
}

// A taken list split at its commas outside strings, comments, escapes and
// brackets.
function splitList(text) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      const p = { text, i };
      i = string(p) ? p.i - 1 : text.length;
    } else if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      if (close < 0) break;
      i = close + 1;
    } else if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

// text without the white space and comments at its ends (read forward:
// a /* in a comment or a string is neither's start).
function trimEdges(text) {
  let from = -1;
  let to = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (isSpace(c)) continue;
    if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      if (close < 0) break;
      i = close + 1;
      continue;
    }
    if (from === -1) from = i;
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      const p = { text, i };
      if (string(p)) i = p.i - 1;
      else i = text.length - 1;
    }
    to = i + 1;
  }
  return from === -1 ? '' : text.slice(from, Math.min(to, text.length));
}

// White space and comments from p.i.
function skip(p) {
  const { text } = p;
  while (p.i < text.length) {
    if (isSpace(text[p.i])) p.i++;
    else if (text.startsWith('/*', p.i)) {
      const close = text.indexOf('*/', p.i + 2);
      p.i = close < 0 ? text.length : close + 2;
    } else break;
  }
}

// A selector list; top: the rule's own, where a comma may end it.
function list(p, top) {
  for (;;) {
    if (!complex(p)) return false;
    skip(p);
    if (p.text[p.i] !== ',') return true;
    p.i++;
    if (top) {
      let j = p.i;
      while (j < p.text.length && isSpace(p.text[j])) j++;
      if (j === p.text.length) {
        p.i = j;
        return true;
      }
    }
  }
}

// Compounds and combinators, at least one compound.
function complex(p) {
  let compounds = 0;
  for (;;) {
    skip(p);
    const c = p.text[p.i];
    if (c === '>' || c === '+' || c === '~') {
      p.i++;
      continue;
    }
    if (c === undefined || c === ',' || c === ')') return compounds > 0;
    if (!compound(p)) return false;
    compounds++;
  }
}

function compound(p) {
  const { text } = p;
  let simple = 0;
  for (;;) {
    // (comments inside a compound: .b/* c */.c)
    while (text.startsWith('/*', p.i)) {
      const close = text.indexOf('*/', p.i + 2);
      p.i = close < 0 ? text.length : close + 2;
    }
    const c = text[p.i];
    if (c === '&') p.i++;
    else if (c === '*' || c === '|' || identStart(text, p.i)) {
      if (!typeSelector(p)) return false;
    } else if (c === '.') {
      p.i++;
      if (!ident(p)) return false;
    } else if (c === '#') {
      p.i++;
      if (!name(p)) return false;
    } else if (c === '[') {
      if (!attribute(p)) return false;
    } else if (c === ':') {
      if (!pseudo(p)) return false;
    } else return simple > 0;
    simple++;
  }
}

// A type or universal selector with its namespace prefixes (a|b, *|*, |b);
// one that is nothing (|= outside an attribute) is refused.
function typeSelector(p) {
  const { text } = p;
  const from = p.i;
  if (text[p.i] === '*') p.i++;
  else if (text[p.i] !== '|' && !ident(p)) return false;
  while (text[p.i] === '|' && text[p.i + 1] !== '=') {
    p.i++;
    if (text[p.i] === '*') p.i++;
    else if (!ident(p)) return false;
  }
  return p.i > from;
}

function attribute(p) {
  const { text } = p;
  p.i++;
  skip(p);
  if (!typeSelector(p)) return false;
  skip(p);
  if (text[p.i] === ']') {
    p.i++;
    return true;
  }
  if (text[p.i] === '=') p.i++;
  else if ('~|^$*'.includes(text[p.i]) && text[p.i + 1] === '=') p.i += 2;
  else return false;
  skip(p);
  if (text[p.i] === '"' || text[p.i] === "'") {
    if (!string(p)) return false;
  } else if (!ident(p)) return false;
  skip(p);
  if (identStart(text, p.i)) {
    ident(p);
    skip(p);
  }
  if (text[p.i] !== ']') return false;
  p.i++;
  return true;
}

// :name, ::name, and :name( with its arguments ).
function pseudo(p) {
  const { text } = p;
  p.i += text[p.i + 1] === ':' ? 2 : 1;
  const from = p.i;
  if (!ident(p)) return false;
  if (text[p.i] !== '(') return true;
  const fn = text.slice(from, p.i).toLowerCase();
  p.i++;
  skip(p);
  if (SELECTOR_ARGUMENTS.has(fn)) {
    if (text[p.i] !== ')' && !list(p, false)) return false;
  } else if (NTH.has(fn)) {
    const m = ANB.exec(text.slice(p.i));
    if (m === null) return false;
    p.i += m[0].length;
    skip(p);
    if (NTH_OF.has(fn) && /^of[ \t\n\r\f]/i.test(text.slice(p.i, p.i + 3))) {
      p.i += 2;
      if (!list(p, false)) return false;
    }
  } else if (WORDS.has(fn)) {
    while (text[p.i] !== ')' && p.i < text.length) {
      if (text[p.i] === ',') p.i++;
      else if (text[p.i] === '"' || text[p.i] === "'") {
        if (!string(p)) return false;
      } else if (!ident(p)) return false;
      skip(p);
    }
  } else return balanced(p);
  skip(p);
  if (text[p.i] !== ')') return false;
  p.i++;
  return true;
}

// Anything up to the ) that closes the arguments, brackets balanced.
function balanced(p) {
  const { text } = p;
  const open = [')'];
  while (p.i < text.length) {
    const c = text[p.i];
    if (c === '/' && text[p.i + 1] === '*') {
      const close = text.indexOf('*/', p.i + 2);
      if (close < 0) return false;
      p.i = close + 2;
    } else if (c === '\\') p.i += 2;
    else if (c === '"' || c === "'") {
      if (!string(p)) return false;
    } else if (c === '(') {
      open.push(')');
      p.i++;
    } else if (c === '[') {
      open.push(']');
      p.i++;
    } else if (c === ')' || c === ']') {
      if (open.pop() !== c) return false;
      p.i++;
      if (open.length === 0) return true;
    } else p.i++;
  }
  return false;
}

function string(p) {
  const { text } = p;
  const quote = text[p.i];
  for (let k = p.i + 1; k < text.length; k++) {
    if (text[k] === '\\') {
      // (an escaped line break, CRLF one)
      if (text[k + 1] === '\r' && text[k + 2] === '\n') k++;
      k++;
    } else if (text[k] === quote) {
      p.i = k + 1;
      return true;
    } else if (text[k] === '\n' || text[k] === '\r' || text[k] === '\f') return false;
  }
  return false;
}

// Whether an identifier starts at i: a letter, _, a non-ASCII character
// or an escape, after one - or none; or --.
function identStart(text, i) {
  let k = i;
  if (text[k] === '-') {
    if (text[k + 1] === '-') return true;
    k++;
  }
  return nameStart(text, k);
}
function nameStart(text, k) {
  const c = text.charCodeAt(k);
  if (c === 92) return k + 1 < text.length && !'\n\r\f'.includes(text[k + 1]);
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c >= 128;
}
function ident(p) {
  if (!identStart(p.text, p.i)) return false;
  return name(p);
}
// Name characters from p.i, at least one (a hash's: #1 is one).
function name(p) {
  const { text } = p;
  const from = p.i;
  while (p.i < text.length) {
    const c = text.charCodeAt(p.i);
    if (c === 92) {
      if (p.i + 1 >= text.length || '\n\r\f'.includes(text[p.i + 1])) break;
      p.i++;
      const hex = /^[0-9a-fA-F]{1,6}/.exec(text.slice(p.i, p.i + 6));
      if (hex === null) p.i++;
      else {
        p.i += hex[0].length;
        if (isSpace(text[p.i])) p.i++;
      }
    } else if (
      (c >= 65 && c <= 90) ||
      (c >= 97 && c <= 122) ||
      (c >= 48 && c <= 57) ||
      c === 95 ||
      c === 45 ||
      c >= 128
    )
      p.i++;
    else break;
  }
  return p.i > from;
}
