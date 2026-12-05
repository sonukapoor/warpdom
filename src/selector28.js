// Style rule selectors as jsdom 27.1 to 28 read them in a sheet and in
// insertRule() (black box 27.4.0 and 28.1.0, #380): the selector is
// checked, and partly rewritten. Written from those measurements; the
// checks are looser than Selectors 4 in places (p:, a>, :nth-child(x)
// are taken) and stricter in others (an undeclared namespace prefix).
import { escapeIdentifier, readEscapes, readEscapesRaw } from './css-values.js';

// :is(), :where(), :not() and :has() with nothing in them, wherever they
// are (also after another pseudo-class, where they are otherwise kept as
// written; :IS() is not one).
const EMPTY_LOGICAL = /:(?:is|where|not|has)\(\s*\)/;
const LOGICAL = new Set(['is', 'where', 'not', 'has']);
// A selector that is only escapes (\70, \70\70) is not taken.
const ONLY_ESCAPES = /^(?:\\(?:[0-9a-fA-F]{1,6}[ \t]?|[^0-9a-fA-F\r\n]))+$/;
// (a form feed is none: p\fq stays; #384 review)
const LINE_BREAK = /[\r\n]/;
const LINE_BREAKS = /\r\n|[\r\n]/g;
const OPERATORS = ['=', '~=', '|=', '^=', '$=', '*='];
const FLAG = /^\s+([iIsS])\s*$/;

// Selectors the rewrite leaves as they are, read without it: type, class
// and id names with no escapes and no digit first, pseudo-classes and
// elements without (), [name] and [name="value"], one combinator between
// compounds, items joined with ", ".
const N = '-?[_a-zA-Z][\\w-]*';
const VALUE = '"[^"\\\\\\r\\n\\]]*"';
const COMPOUND = `(?:\\*|${N})?(?:[.#]${N}|::?${N}|\\[${N}(?:[~|^$*]?=${VALUE})?\\]|&)*`;
// (an attribute selector already written so)
const PLAIN_ATTRIBUTE = new RegExp(`^${N}[~|^$*]?=${VALUE}$`);
const COMPLEX = `(?=[^ \\t>+~,])${COMPOUND}(?:(?:[ \\t]*[>+~][ \\t]*|[ \\t]+)(?=[^ \\t>+~,])${COMPOUND})*`;
const PLAIN = new RegExp(`^${COMPLEX}(?:, ${COMPLEX})*$`);
// (results by text, for the sheets a test suite parses again and again;
// those with a namespace prefix are not kept, as they depend on the sheet)
const results = new Map();

// The selector to keep, or null for one dropped. hasPrefix(prefix): the
// sheet declares that namespace prefix.
export function ruleSelector28(text, hasPrefix) {
  text = String(text);
  const trimmed = text.trim();
  // (an empty :is() drops the selector also in an attribute value:
  // [title=":is()"]; #384 review)
  if (PLAIN.test(trimmed) && !(trimmed.includes(')') && EMPTY_LOGICAL.test(trimmed))) return trimmed;
  if (text.includes('|')) return checked(text, hasPrefix);
  let result = results.get(text);
  if (result === undefined) {
    if (results.size >= 1000) results.clear();
    result = checked(text, hasPrefix);
    results.set(text, result);
  }
  return result;
}

// (a selector nested too deeply for the stack is dropped, as jsdom drops
// one: its limit is its stack's too, 1,999 :is() in 27.4.0 and 28.1.0;
// #384 review)
function checked(text, hasPrefix) {
  try {
    return check(text, hasPrefix);
  } catch (e) {
    if (e instanceof RangeError) return null;
    throw e;
  }
}

function check(text, hasPrefix) {
  // (comments gone, outside strings; each line break a space)
  let source = withoutComments(text);
  if (LINE_BREAK.test(source)) {
    // (one in a string, not escaped, drops the selector: [a="x
    // y"]; #384 review)
    if (lineBreakInString(source)) return null;
    source = source.replace(LINE_BREAKS, ' ');
  }
  const trimmed = source.trim();
  if (trimmed[0] === '\\' && ONLY_ESCAPES.test(trimmed)) return null;
  if (source.includes(')') && EMPTY_LOGICAL.test(source)) return null;
  if (!prefixesDeclared(source, hasPrefix)) return null;
  return selectorList(source);
}

function withoutComments(text) {
  if (!text.includes('/*')) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      out += text.slice(i, i + 2);
      i++;
    } else if (c === '"' || c === "'") {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      i = end - 1;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
    } else out += c;
  }
  return out;
}

function lineBreakInString(text) {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      const end = stringEnd(text, i);
      for (let j = i + 1; j < end; j++) {
        // (an escaped line break continues the string, CR LF too)
        if (text[j] === '\\') j += text[j + 1] === '\r' && text[j + 2] === '\n' ? 2 : 1;
        else if (text[j] === '\r' || text[j] === '\n') return true;
      }
      i = end - 1;
    }
  }
  return false;
}

// The index after the string starting at i (its end when not closed).
function stringEnd(text, i) {
  const quote = text[i];
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === '\\') j++;
    else if (text[j] === quote) return j + 1;
  }
  return text.length;
}

// Namespace prefixes as jsdom 27.1 to 28 check them, per item of the
// list: one at the start (read with its escapes: \6e s|p is ns|p) must be
// declared, *| and | are always taken, and the rest of that item is not
// looked at; an item that does not start with one drops the selector when
// it has one anywhere else (a ns|p, :is(ns|p), even declared; #384
// review). Attribute selectors are not looked at ([a|b=c] is kept).
function prefixesDeclared(text, hasPrefix) {
  if (!text.includes('|')) return true;
  for (const part of topLevelParts(text)) {
    const item = part.trim();
    if (item[0] === '*' && item[1] === '|' && item[2] !== '=') continue;
    if (item[0] === '|' && item[1] !== '|' && item[1] !== '=') continue;
    const m = LEADING_PREFIX.exec(item);
    if (m !== null) {
      if (!hasPrefix(readEscapes(m[1]))) return false;
    } else if (hasNamespaceBar(item)) return false;
  }
  return true;
}

// (a hex escape takes all its digits, up to six: read one way only, so a
// prefix rejected is rejected in bounded time; #387 review)
const ESCAPE = '\\\\(?:(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \\t\\n\\f]?|[^\\n\\r\\f0-9a-fA-F])';
const LEADING_PREFIX = new RegExp(
  `^(-?(?:[_a-zA-Z\\u0080-\\uffff]|${ESCAPE})(?:[\\w\\u0080-\\uffff-]|${ESCAPE})*)\\|(?![=|])`,
);

// A | that is a namespace separator: not escaped, not in a string or an
// attribute selector, not || or |=.
function hasNamespaceBar(item) {
  let depth = 0;
  for (let i = 0; i < item.length; i++) {
    const c = item[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = stringEnd(item, i) - 1;
    else if (c === '[') depth++;
    else if (c === ']' && depth > 0) depth--;
    else if (c === '|' && depth === 0) {
      if (item[i + 1] === '|' || item[i + 1] === '=') i++;
      else return true;
    }
  }
  return false;
}

// A list: its items trimmed, empty ones left out, joined with ", " (each
// item trimmed again once written, where there is more than one: #1,b is
// #\31, b, #1 alone #\31 ).
function selectorList(text) {
  const items = [];
  const parts = topLevelParts(text);
  for (const part of parts) {
    const item = part.trim();
    if (item === '') continue;
    const complex = complexSelector(item);
    if (complex === null) return null;
    items.push(parts.length > 1 ? complex.trimEnd() : complex);
  }
  return items.length === 0 ? null : items.join(', ');
}

function topLevelParts(text) {
  if (!text.includes(',')) return [text];
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = stringEnd(text, i) - 1;
    else if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

// (character codes: letters, _, -, non-ASCII; and digits after the first)
function isNameStart(c) {
  return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 95 || c === 45 || c >= 0x80;
}
const isNameChar = (c) => isNameStart(c) || (c >= 48 && c <= 57);

// The end of the name starting at i (escapes in it); -1 for a name that
// ends with a lone backslash.
function nameEnd(text, i) {
  let j = i;
  while (j < text.length) {
    if (text[j] === '\\') {
      if (j + 1 >= text.length) return -1;
      const hex = /^[0-9a-fA-F]{1,6}[ \t]?/.exec(text.slice(j + 1, j + 8));
      j += hex ? hex[0].length + 1 : 2;
    } else if (isNameChar(text.charCodeAt(j))) j++;
    else break;
  }
  return j;
}

// A name as jsdom writes it: its escapes read, then as CSS.escape() (a
// lone - stays as it is), without the space that ends an escape where a
// :, . or # follows (#1:hover is #\31:hover, #1[a] #\31 [a]).
function writeName(raw, next) {
  if (raw === '-') return raw;
  // (most need nothing: no escapes, no digit first)
  if (!raw.includes('\\')) {
    const first = raw.charCodeAt(0);
    const digit = (c) => c >= 48 && c <= 57;
    if (!digit(first) && !(first === 45 && digit(raw.charCodeAt(1)))) return raw;
  }
  const name = readEscapesRaw(raw);
  // (a control character escaped in, p\fq, is no name, nor NUL, .x\0 y;
  // #393)
  if (/[\x00-\x1f\x7f]/.test(name)) return null;
  const out = escapeIdentifier(name);
  return (next === ':' || next === '.' || next === '#') && out.endsWith(' ') ? out.slice(0, -1) : out;
}

// One complex selector; null when it is not one. Whitespace and
// combinators are kept as written; a combinator may start or end it, but
// two may not follow each other. (What is kept as written is copied in
// slices, from last.)
function complexSelector(text) {
  let out = '';
  let last = 0;
  let combinator = false; // a combinator since the last compound
  let compound = false; // in a compound
  let named = false; // one of its parts more than an empty # or .
  for (let i = 0; i < text.length;) {
    const c = text[i];
    // (a form feed whitespace too, kept as written: p\fq; #384 review)
    if (c === ' ' || c === '\t' || c === '\f' || c === '>' || c === '+' || c === '~') {
      if (compound && !named) return null;
      compound = false;
      named = false;
      if (c === '>' || c === '+' || c === '~') {
        if (combinator) return null;
        combinator = true;
      }
      i++;
      continue;
    }
    combinator = false;
    compound = true;
    let end;
    let written;
    if (c === '*' || c === '|' || c === '\\' || isNameStart(text.charCodeAt(i))) {
      const type = typeSelector(text, i);
      if (type === null) return null;
      ({ end, text: written } = type);
      named = true;
    } else if (c === '#' || c === '.') {
      end = nameEnd(text, i + 1);
      if (end < 0) return null;
      if (end === i + 1) {
        i = end;
        continue;
      }
      const name = writeName(text.slice(i + 1, end), text[end]);
      if (name === null) return null;
      written = c + name;
      named = true;
    } else if (c === '[') {
      const close = attributeEnd(text, i + 1);
      if (close < 0) return null;
      written = attributeSelector(text.slice(i + 1, close));
      if (written === null) return null;
      end = close + 1;
      named = true;
    } else if (c === ':') {
      const part = pseudo(text, i);
      if (part === null) return null;
      ({ end, text: written } = part);
      named = true;
    } else if (c === '&') {
      named = true;
      i++;
      continue;
    } else return null;
    if (written.length !== end - i || !text.startsWith(written, i)) {
      out += text.slice(last, i) + written;
      last = end;
    }
    i = end;
  }
  if (compound && !named) return null;
  return last === 0 ? text : out + text.slice(last);
}

// A type selector or *, with a namespace prefix or not; its name written
// as jsdom writes names. A name before ( is a function: not one.
function typeSelector(text, i) {
  let out = '';
  let j = i;
  const part = () => {
    if (text[j] === '*') {
      out += '*';
      j++;
      return true;
    }
    if (text[j] !== '\\' && !isNameStart(text.charCodeAt(j))) return false;
    const end = nameEnd(text, j);
    if (end < 0 || end === j) return false;
    const name = writeName(text.slice(j, end), text[end]);
    if (name === null) return false;
    out += name;
    j = end;
    return true;
  };
  if (text[j] === '|') {
    if (text[j + 1] === '|') return null;
    out += '|';
    j++;
    if (!part()) return null;
  } else {
    if (!part()) return null;
    if (text[j] === '|' && text[j + 1] !== '=') {
      out += '|';
      j++;
      if (!part()) return null;
    }
  }
  if (text[j] === '(') return null;
  return { text: out, end: j };
}

// The index of the ] that ends an attribute selector: the first one not
// escaped, also in a string ([a="]"] ends at the first).
function attributeEnd(text, i) {
  for (let j = i; j < text.length; j++) {
    if (text[j] === '\\') j++;
    else if (text[j] === ']') return j;
  }
  return -1;
}

// An attribute selector: [name op value flag] written [name op "value"
// flag], the name as written. Kept as written when the name is not right
// after the [, has a namespace, or there is no value.
function attributeSelector(content) {
  const raw = `[${content}]`;
  if (PLAIN_ATTRIBUTE.test(content)) return raw;
  const end = nameEnd(content, 0);
  // (a | in the name, escaped too, is a namespace: [a\|b=c] as written)
  const prefixed = (content[end] === '|' && content[end + 1] !== '=') || content.slice(0, end).includes('|');
  if (end <= 0 || prefixed) {
    return /^\s|^\*?\|/.test(content) || prefixed ? raw : null;
  }
  const name = content.slice(0, end);
  let i = end;
  while (content[i] === ' ' || content[i] === '\t' || content[i] === '\f') i++;
  if (i === content.length) return raw;
  const op = OPERATORS.find((o) => content.startsWith(o, i));
  if (op === undefined) return null;
  i += op.length;
  while (content[i] === ' ' || content[i] === '\t' || content[i] === '\f') i++;
  let value;
  let flag = '';
  if (content[i] === '"' || content[i] === "'") {
    const close = stringEnd(content, i);
    if (content[close - 1] !== content[i] || close - 1 === i) return null;
    value = readEscapesRaw(content.slice(i + 1, close - 1));
    const rest = content.slice(close);
    if (rest.trim() !== '') {
      const m = FLAG.exec(rest);
      if (m === null) return null;
      flag = m[1];
    }
  } else {
    let rest = content.slice(i).trimEnd();
    const m = /^(.+?)\s+([iIsS])$/.exec(rest);
    if (m !== null) {
      rest = m[1];
      flag = m[2];
    }
    if (rest === '' || unescapedSpace(rest) || /(^|[^\\])(\\\\)*\\$/.test(rest)) return null;
    value = readEscapesRaw(rest);
    // (an unquoted value is written with its backslashes escaped,
    // [a=x\\y] as [a="x\\y"]; #384 review)
    if (value.includes('\n')) return null;
    return `[${name}${op}"${value.replace(/["\\]/g, '\\$&')}"${flag ? ` ${flag}` : ''}]`;
  }
  // (a quoted one with them as read, [a='x\\y'] as [a="x\\y"], and
  // dropped where that would end in one or put one before a ": [a='a\\'],
  // [a='\\"']; #384 review)
  if (value.includes('\n') || BACKSLASH_BEFORE_QUOTE.test(value)) return null;
  return `[${name}${op}"${value.replace(/"/g, '\\"')}"${flag ? ` ${flag}` : ''}]`;
}

const BACKSLASH_BEFORE_QUOTE = /\\(?:"|$)/;

// Whitespace in an unquoted value outside an escape (the one ending a hex
// escape is part of it: x\5c y is x\y; #384 review).
function unescapedSpace(text) {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      let j = i + 1;
      while (j < text.length && j < i + 7 && /[0-9a-fA-F]/.test(text[j])) j++;
      if (j === i + 1) j++;
      else if (/[ \t\n\f]/.test(text[j] ?? '')) j++;
      i = j - 1;
    } else if (/\s/.test(c)) return true;
  }
  return false;
}

// A pseudo-class or element from the : at i. Its name takes in later
// colons (p:hover:is(...) is one name), so the lists of :is(), :where(),
// :not() and :has() are read and rewritten only where no pseudo-class
// without () comes right before them; other arguments are kept as
// written, their brackets matched.
function pseudo(text, i) {
  let j = i + 1;
  while (j < text.length) {
    if (text[j] === '\\') j += 2;
    else if (text[j] === ':' || isNameChar(text.charCodeAt(j))) j++;
    else break;
  }
  const name = text.slice(i + 1, j);
  if (text[j] !== '(') return { text: text.slice(i, j), end: j };
  const close = argumentsEnd(text, j);
  if (close < 0) return null;
  const args = text.slice(j + 1, close);
  if (!LOGICAL.has(name)) return { text: text.slice(i, close + 1), end: close + 1 };
  const list = selectorList(args);
  if (list === null) return null;
  return { text: `:${name}(${list})`, end: close + 1 };
}

// The ) that closes the ( at i, brackets inside matched; -1 for none.
function argumentsEnd(text, i) {
  const open = [];
  for (let j = i; j < text.length; j++) {
    const c = text[j];
    if (c === '\\') j++;
    else if (c === '"' || c === "'") j = stringEnd(text, j) - 1;
    else if (c === '(' || c === '[') open.push(c === '(' ? ')' : ']');
    else if (c === ')' || c === ']') {
      if (open.pop() !== c) return -1;
      if (open.length === 0) return j;
    }
  }
  return -1;
}
