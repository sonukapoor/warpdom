// CSS selector engine. Each selector string is parsed once into a tree of
// small matching functions (compound selectors checked right to left through
// the combinators) and cached, so querySelector, matches and closest never
// re-parse. Walks use the linked tree directly.
import { matchesChecked, matchesValidity } from './forms.js';
import { directionality } from './directionality.js';
import {
  S,
  domError,
  ELEMENT_NODE,
  DOCUMENT_NODE,
  HTML_NS,
  SVG_NS,
  nextInTree,
  rootOf,
  preprocessCss as preprocess,
} from './internal.js';
import { XML_NS, valueByName } from './attributes.js';
import { urlOf } from './hyperlinks.js';
import { serializeName31, serializeString31 } from './parse31.js';

// --- tokens and parsing --------------------------------------------------------

const WS = /[ \t\n\r\f]/;
const HEX_DIGIT = /[0-9a-fA-F]/;
// (by code unit: a letter, _, or anything from U+0080; a name also takes
// digits and -; '' past the end is neither)
const isNameStart = (c) => {
  const k = c.charCodeAt(0);
  return (k >= 97 && k <= 122) || (k >= 65 && k <= 90) || k === 95 || k >= 0x80;
};
const isName = (c) => {
  const k = c.charCodeAt(0);
  return isNameStart(c) || (k >= 48 && k <= 57) || k === 45;
};

// jsdom 31 reads a selector as CSS tokens, where a comment separates
// tokens and is then gone (black box, 31.0.1): p /**/ b is p b, :/**/is(p)
// is :is(p), but p/**/b two names with nothing between, no selector. The
// text with its comments dropped, or where dropping one would join two
// tokens (after a name or #, before a name, an escape or a parenthesis), a
// NUL, which no selector has (preprocessing makes NUL U+FFFD) and the
// parser refuses. parser.map: where each character came from.
function decomment31(source, parser) {
  let out = '';
  const map = [];
  let named = false; // (the last character copied ends a name or a #)
  for (let i = 0; i < source.length;) {
    const c = source[i];
    if (c === '/' && source[i + 1] === '*') {
      const at = i;
      while (source[i] === '/' && source[i + 1] === '*') {
        const close = source.indexOf('*/', i + 2);
        i = close < 0 ? source.length : close + 2;
      }
      const next = source[i] ?? '';
      if (named && (isName(next) || next === '\\' || next === '(')) {
        out += '\0';
        map.push(at);
      }
      named = false;
      continue;
    }
    let to = i + 1;
    if (c === '\\') {
      // (a hex escape with the whitespace that ends it: .\61 /**/b is two
      // names, #348 review)
      to = Math.min(i + 2, source.length);
      if (HEX_DIGIT.test(source[i + 1] ?? '')) {
        to = i + 1;
        while (to < source.length && to - i <= 6 && HEX_DIGIT.test(source[to])) to++;
        if (source[to] === '\r' && source[to + 1] === '\n') to += 2;
        else if (to < source.length && WS.test(source[to])) to++;
      }
    } else if (c === '"' || c === "'") {
      while (to < source.length && source[to] !== c && source[to] !== '\n') to += source[to] === '\\' ? 2 : 1;
      to = Math.min(to + 1, source.length);
    }
    for (let k = i; k < to; k++) map.push(k);
    out += source.slice(i, to);
    named = c === '\\' || isName(source[to - 1]) || c === '#';
    if (c === '"' || c === "'") named = false;
    i = to;
  }
  map.push(source.length);
  parser.map = map;
  return out;
}

// An invalid selector's SyntaxError, in the words of the profile's jsdom
// (black box): 31 says only Invalid selector; 27 to 30 Invalid selector
// and the selector as given; 20 to 26 quote it, with no period (#397). A
// style rule's selector (RULE) is never shown: the browsers' words.
// The selector is written as preprocessed (CR, CR LF and FF as LF); 20 to
// 26 also make each run of spaces and line breaks one space and trim it
// (a\r[ is 'a [', #\r is '#'; tabs stay; #399 review).
function invalid(selector) {
  if (grammar31) return domError('Invalid selector', 'SyntaxError');
  const text = preprocess(selector);
  if (pseudoMode === API30) return domError(`Invalid selector ${text}`, 'SyntaxError');
  if (pseudoMode === API26)
    return domError(`'${text.replace(SPACES26, ' ').trim()}' is not a valid selector`, 'SyntaxError');
  return domError(`'${text}' is not a valid selector.`, 'SyntaxError');
}
const SPACES26 = /[ \n]+/g;

// The text without its comments (strings and escapes kept; one left open
// runs to the end).
function withoutComments(text) {
  let out = '';
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      out += text.slice(i, i + 2);
      i++;
    } else if (quote !== '') {
      if (c === quote) quote = '';
      out += c;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
    } else {
      if (c === '"' || c === "'") quote = c;
      out += c;
    }
  }
  return out;
}

// The selector with what is left open at its end closed, as CSS Syntax
// closes it at the end of the input: a[b is a[b], :not(a is :not(a), a
// string its quote (every jsdom profile; black box 20.0.3 to 31.0.1,
// #397). The text itself when nothing is open.
function closedAtEnd(text) {
  let closers = '';
  let quote = '';
  // (jsdom 23 closes neither a string nor an attribute selector with no
  // operator yet: a[b="c, a[b; black box 23.2.0, #401)
  let operator = true;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (quote !== '') {
      if (c === quote) quote = '';
    } else if (c === '/' && text[i + 1] === '*') {
      // (a comment's text closes nothing: a/*[*/ is a; #399 review)
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') closers = `)${closers}`;
    else if (c === '[') {
      closers = `]${closers}`;
      operator = false;
    } else if (c === '=') operator = true;
    else if ((c === ')' || c === ']') && closers[0] === c) {
      if (c === ']') operator = true;
      closers = closers.slice(1);
    }
  }
  if (quote === '' && closers === '') return text;
  if (strict23 && (quote !== '' || (closers[0] === ']' && !operator))) return text;
  return text + quote + closers;
}

// jsdom 31's cascade (compileRuleSelector's scoping, black box, 31.0.1;
// CSS Scoping 3): :host-context(), a host compound of :host, :host() and
// :host-context() alone (any other selector in it matches nothing), their
// argument's specificity. Elsewhere (the DOM API, and the cascade of jsdom
// 30 and before, which applies every sheet everywhere) :host( ) is a test
// of the element itself and :host-context() is invalid.
let hostScoping = false;
// jsdom 31's grammar (black box, 31.0.1; #269 part F3a): set while a
// selector is parsed for a jsdom 31 window (compile's spec31, and the
// cascade's rule selectors, compileRuleSelector's scoping). Its own names
// (SIMPLE31, FUNCTIONAL31, ELEMENTS31), a pseudo-element only at the end
// of its compound, the column combinator and & (nesting's, the scope).
let grammar31 = false;
// How the DOM API checks a pseudo-element or an unknown pseudo-class
// before jsdom 31 (#333): API26 (jsdom 20 to 26), API30 (27 to 30), or
// RULE: a style rule's selector, where all are taken (the cascade decides).
const RULE = 0;
const API26 = 1;
const API30 = 2;
let pseudoMode = RULE;
// jsdom 23's DOM API (#401; black box, 23.2.0): 27 to 30's (API30), but
// an empty :is() or :where() is invalid, and closedAtEnd closes less.
let strict23 = false;
// A style rule's unknown pseudo-class before jsdom 31, as each generation's
// cascade reads it (#397; black box, 20.0.3 to 31.0.1): UNKNOWN_FAILS
// drops the rule (the browsers, jsdom 31, and the DOM API); UNKNOWN_NEVER
// matches no element, so :not() of one matches every element (jsdom 20 to
// 22, 24 to 26, 29 and 30); UNKNOWN_THROWS stops matching where it is
// reached (UNKNOWN_REACHED): the rule then applies to that element through
// none of its selectors (jsdom 23, 27 and 28). An item of :is() or :where()
// with one in its own compounds is dropped in all of them.
const UNKNOWN_FAILS = 0;
const UNKNOWN_NEVER = 1;
const UNKNOWN_THROWS = 2;
let unknownRule = UNKNOWN_FAILS;
// Pseudo-class names read case-sensitively (:HOVER is unknown): jsdom 27
// to 30's DOM API, and the cascade of jsdom 23, 27, 28 and 29.
let casedNames = false;
export const UNKNOWN_REACHED = Object.freeze({ unknownPseudoClass: true });
const reachUnknown = () => {
  throw UNKNOWN_REACHED;
};
// jsdom 31's selector() in @supports and CSS.supports: :is() and :where()
// read unforgivingly, without pseudo-elements (supportsSelector31).
let unforgiving31 = false;

// A pseudo-element jsdom 27 to 30 know (#333): name as written, functional
// when an argument follows.
const knownElement30 = (name, functional) =>
  ELEMENTS30.has(name) || name.startsWith('-webkit-') || (functional && FUNCTIONAL_ELEMENTS30.has(name));

class Parser {
  // shown: the selector its errors name, as given (closers may have been
  // added at text's end; closedAtEnd).
  constructor(text, shown = text) {
    this.shown = shown;
    const source = preprocess(text);
    // (jsdom 31: comments separate tokens, decomment31; map: where each
    // character of text is in source, null where they are the same)
    this.source = source;
    this.map = null;
    this.text = grammar31 && source.includes('/*') ? decomment31(source, this) : source;
    this.i = 0;
    this.depth = 0; // selector lists open: 1 at the top level
    // (in an item of :is() or :where(): an unknown pseudo-class drops it;
    // unknownRule)
    this.forgiving = false;
    this.sawUnknown = false;
    this.empty23 = false;
  }

  // Where position i of text is in source.
  origin(i) {
    return this.map === null ? i : this.map[i];
  }

  peek(offset = 0) {
    return this.text[this.i + offset] ?? '';
  }

  fail() {
    throw invalid(this.shown);
  }

  skipWs() {
    let skipped = false;
    while (WS.test(this.peek())) {
      this.i++;
      skipped = true;
    }
    return skipped;
  }

  escape() {
    // After a backslash: hex escape (up to 6 digits, optional whitespace) or literal.
    const hex = /^[0-9a-fA-F]{1,6}/.exec(this.text.slice(this.i));
    if (hex) {
      this.i += hex[0].length;
      if (WS.test(this.peek())) this.i++;
      const code = parseInt(hex[0], 16);
      return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '�' : String.fromCodePoint(code);
    }
    if (this.i >= this.text.length) return '�';
    return this.text[this.i++];
  }

  ident() {
    let out = '';
    const start = this.i;
    if (this.peek() === '-') {
      out += '-';
      this.i++;
    }
    if (this.peek() === '-') {
      out += '-';
      this.i++;
    } else if (this.peek() === '\\') {
      this.i++;
      out += this.escape();
    } else if (isNameStart(this.peek())) out += this.text[this.i++];
    else if (out !== '--') {
      this.i = start;
      return null;
    }
    for (;;) {
      const c = this.peek();
      if (c === '\\') {
        this.i++;
        out += this.escape();
      } else if (c && isName(c)) {
        out += c;
        this.i++;
      } else break;
    }
    return out;
  }

  string() {
    const quote = this.text[this.i++];
    let out = '';
    for (;;) {
      const c = this.text[this.i++];
      if (c === undefined) return out; // unterminated: accepted at end, as in CSS
      if (c === quote) return out;
      if (c === '\\') {
        if (this.peek() === '\n') {
          this.i++;
          continue;
        }
        out += this.escape();
      } else out += c;
    }
  }

  // selector-list := complex ( ',' complex )*
  list(relative = false) {
    const items = [];
    this.depth++;
    try {
      do {
        this.skipWs();
        items.push(this.complex(relative));
        this.skipWs();
      } while (this.peek() === ',' && ++this.i);
    } finally {
      this.depth--;
    }
    return items;
  }

  // complex := [combinator] compound ( combinator compound )*
  complex(relative) {
    const parts = [];
    const combinators = [];
    this.skipWs();
    if (relative && /[>+~]/.test(this.peek())) {
      combinators.push(this.text[this.i++]);
      this.skipWs();
    } else if (relative) combinators.push(' ');
    parts.push(this.compound());
    for (;;) {
      const ws = this.skipWs();
      const c = this.peek();
      const column = grammar31 && c === '|' && this.peek(1) === '|';
      // (jsdom 31: nothing after a pseudo-element's compound: a::before b)
      const next = column || c === '>' || c === '+' || c === '~' || (ws && c && c !== ',' && c !== ')');
      if (next && grammar31 && parts[parts.length - 1].element !== null) this.fail();
      if (column) {
        // (the column combinator: no element is a table cell's column here)
        this.i += 2;
        this.skipWs();
        combinators.push('||');
        parts.push(this.compound());
      } else if (c === '>' || c === '+' || c === '~') {
        this.i++;
        this.skipWs();
        combinators.push(c);
        parts.push(this.compound());
      } else if (ws && c && c !== ',' && c !== ')') {
        combinators.push(' ');
        parts.push(this.compound());
      } else break;
    }
    return { parts, combinators, relative };
  }

  compound() {
    const tests = [];
    let type = null;
    // A type selector's namespace: *| (any, as without one) or | (none).
    // Declared prefixes need @namespace, which the DOM API cannot have.
    let ns;
    // (jsdom 31: *||td is * and a column combinator)
    const column = grammar31 && this.peek(2) === '|';
    if (this.peek() === '*' && this.peek(1) === '|' && this.peek(2) !== '=' && !column) {
      this.i += 2;
      ns = '*';
    } else if (this.peek() === '|' && this.peek(1) !== '=') {
      this.i++;
      ns = '';
    }
    // (named: jsdom 31's \*, a type named *, not the universal selector)
    let named = false;
    if (this.peek() === '*') {
      this.i++;
      type = '*';
    } else {
      const name = this.ident();
      if (name !== null) type = name;
      named = grammar31 && name === '*';
    }
    if (ns !== undefined && type === null) this.fail();
    if (ns === undefined && type !== null && this.peek() === '|' && this.peek(1) !== '=' && this.peek(1) !== '|')
      this.fail();
    if (ns === '') {
      type = type ?? '*';
      tests.push({ kind: 'noNamespace' });
    }
    // (jsdom 31: the compound's last pseudo-element, which only some
    // pseudo-classes and pseudo-elements may follow)
    let element = null;
    for (;;) {
      const c = this.peek();
      if (grammar31 && element !== null && (c === '#' || c === '.' || c === '[' || c === '&')) this.fail();
      if (grammar31 && c === '&') {
        this.i++;
        tests.push({ kind: 'pseudo', name: 'scope', nesting: true });
      } else if (grammar31 && c === ':') {
        this.i++;
        const element31 = this.peek() === ':';
        if (element31) this.i++;
        const test = element31 ? this.pseudoElement31() : this.pseudo31();
        if (test.kind === 'never' || test.kind === 'slotted') {
          if (element !== null && !followsElement31(element, test.element)) this.fail();
          element = test.element;
        } else if (element !== null && !afterElement31(element, test)) this.fail();
        tests.push(test);
      } else if (c === '#') {
        this.i++;
        const name = this.ident();
        if (name === null) this.fail();
        tests.push({ kind: 'id', value: name });
      } else if (c === '.') {
        this.i++;
        const name = this.ident();
        if (name === null) this.fail();
        tests.push({ kind: 'class', value: name });
      } else if (c === '[') {
        this.i++;
        tests.push(this.attribute());
      } else if (c === ':') {
        const start = this.i;
        this.i++;
        if (this.peek() === ':') {
          this.i++;
          const nameStart = this.i;
          const name = this.ident();
          if (name === null) this.fail();
          if (pseudoMode !== RULE) this.checkElement(name, this.text.slice(nameStart, this.i), start);
          // (jsdom 23's cascade drops a rule with one 27 to 30 do not know,
          // ::foo, ::BEFORE; #397. 27 and 28's drop any written with ::.)
          else if (unknownRule === UNKNOWN_THROWS && !knownElement30(name, this.peek() === '(')) this.fail();
          // (::slotted(<compound>): jsdom 31's cascade's, in a shadow
          // tree's rules, shadowRule; no element matches it here either.
          // In a pseudo-class's argument, and before jsdom 31, it is a
          // pseudo-element like the others: no specificity, #342 review.)
          const slotted =
            hostScoping && this.depth === 1 && name.toLowerCase() === 'slotted' && this.peek() === '('
              ? this.slotted()
              : null;
          if (slotted !== null) tests.push(slotted);
          else {
            if (this.peek() === '(') this.skipBalanced();
            // (pseudo-elements match no element; double: written with ::,
            // which jsdom 27 to 30's cascade drops the rule for)
            tests.push({ kind: 'never', double: true });
          }
        } else tests.push(this.pseudo(start));
      } else break;
    }
    if (type === null && tests.length === 0) this.fail();
    return { type, tests, element, named };
  }

  attribute() {
    this.skipWs();
    // A namespace: *| (any) or | (none); declared prefixes need @namespace,
    // which selectors in the DOM API cannot have.
    let ns;
    if (this.peek() === '*' && this.peek(1) === '|' && this.peek(2) !== '=') {
      ns = '*';
      this.i += 2;
    } else if (this.peek() === '|' && this.peek(1) !== '=') {
      ns = '';
      this.i++;
    }
    const name = this.ident();
    if (name === null) this.fail();
    this.skipWs();
    let op = null;
    let value = null;
    let insensitive = false;
    const c = this.peek();
    if (c === ']') {
      this.i++;
      return { kind: 'attr', name, op, value, insensitive, ns };
    }
    if (c === '=') {
      op = '=';
      this.i++;
    } else if (/[~|^$*]/.test(c) && this.peek(1) === '=') {
      op = c + '=';
      this.i += 2;
    } else this.fail();
    this.skipWs();
    const quoted = this.peek() === '"' || this.peek() === "'";
    if (quoted) value = this.string();
    else {
      value = this.ident();
      if (value === null) this.fail();
    }
    this.skipWs();
    let flag = this.peek().toLowerCase();
    if (flag === 'i' || flag === 's') {
      insensitive = flag === 'i';
      this.i++;
      this.skipWs();
    } else flag = null;
    if (this.peek() !== ']') this.fail();
    this.i++;
    return { kind: 'attr', name, op, value, insensitive, ns, quoted, flag };
  }

  // A forgiving selector list (:is, :where): an invalid item is dropped.
  forgivingList() {
    if (unforgiving31) {
      const items = this.list();
      if (items.some((c) => c.parts.some((part) => part.element !== null))) this.fail();
      return items;
    }
    const items = [];
    // (jsdom 31 writes the items it cannot read as they are, empty ones
    // too: :is(1x, , b); black box, 31.0.1. order31: all of them, in order,
    // those it cannot read as text)
    const order = grammar31 ? [] : null;
    // (jsdom 23: an empty one is invalid, :is(), in an item of another too,
    // :is(:is(), a); #401, #402 review)
    if (strict23) {
      this.skipWs();
      if (this.peek() === ')') {
        this.empty23 = true;
        this.fail();
      }
    }
    this.depth++;
    try {
      for (;;) {
        this.skipWs();
        const start = this.i;
        this.forgiving = true;
        try {
          const item = this.complex(false);
          this.skipWs();
          if (this.peek() !== ',' && this.peek() !== ')') this.fail();
          items.push(item);
          order?.push(item);
        } catch (e) {
          if (this.empty23) throw e;
          this.i = start;
          this.skipItem();
          if (order !== null) {
            order.push(this.itemText31(start));
            items.order31 = order;
          }
        }
        if (this.peek() !== ',') return items;
        this.i++;
      }
    } finally {
      this.depth--;
      this.forgiving = false;
    }
  }

  // An item of a forgiving list jsdom 31 cannot read, from start to here,
  // as written: whitespace and comments at its end trimmed, though
  // whitespace before a comma makes the whole list invalid (:is(1x , b);
  // an escaped space is trimmed and kept the item; black box, 31.0.1).
  itemText31(start) {
    const { source } = this;
    const from = this.origin(start);
    const to = this.origin(this.i);
    // (read forward, as tokens: strings and escapes are the item's, a
    // comment runs to its first */ and may hold /* or quotes; what follows
    // the last of the item's own text is trimmed, its unescaped
    // whitespace noted; #348 review)
    let end = from;
    let spaced = false;
    for (let i = from; i < to;) {
      const c = source[i];
      if (c === '/' && source[i + 1] === '*') {
        const close = source.indexOf('*/', i + 2);
        i = close < 0 || close + 2 > to ? to : close + 2;
      } else if (WS.test(c)) {
        spaced = true;
        i++;
      } else if (c === '\\') {
        // (an escaped space: the backslash kept, the space trimmed, as
        // jsdom 31 does: :is(1x\ , b) is :is(1x\, b))
        end = i + 1;
        spaced = false;
        i += 2;
        if (HEX_DIGIT.test(source[i - 1] ?? '')) {
          // (a hex escape with its digits, the whitespace that ends it
          // trimmed with no other; #348 review: :is(1x\61 , b))
          while (i < to && i - end < 6 && HEX_DIGIT.test(source[i])) i++;
          end = i;
          if (source[i] === '\r' && source[i + 1] === '\n') i += 2;
          else if (i < to && WS.test(source[i])) i++;
        } else if (!WS.test(source[i - 1] ?? '')) end = i;
      } else if (c === '"' || c === "'") {
        i++;
        while (i < to && source[i] !== c && source[i] !== '\n') i += source[i] === '\\' ? 2 : 1;
        i = Math.min(i + 1, to);
        end = i;
        spaced = false;
      } else {
        i++;
        end = i;
        spaced = false;
      }
    }
    if (spaced && this.peek() === ',') this.fail();
    return source.slice(from, end);
  }

  // Skips to the next top-level comma or the closing parenthesis.
  skipItem() {
    let depth = 0;
    for (;;) {
      const c = this.peek();
      if (c === '') this.fail();
      if (depth === 0 && (c === ',' || c === ')')) return;
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      if (c === '"' || c === "'") this.string();
      else if (c === '\\') this.i += 2;
      else this.i++;
    }
  }

  // ::slotted('s argument, a compound (null: something else, skipped
  // as the argument of any other pseudo-element)
  slotted() {
    const open = this.i;
    try {
      this.i++;
      this.skipWs();
      const list = this.list();
      this.skipWs();
      if (this.peek() === ')' && list.length === 1 && list[0].parts.length === 1) {
        this.i++;
        return { kind: 'slotted', arg: list[0].parts[0] };
      }
    } catch {
      // (an argument that is no selector)
    }
    this.i = open;
    return null;
  }

  // A pseudo-element's name in the DOM API before jsdom 31 (#333): raw,
  // as written; start, the index of its first colon.
  checkElement(name, raw, start) {
    const functional = this.peek() === '(';
    if (pseudoMode === API26) {
      // (an escaped hex digit in the name, or a known one with an
      // argument, is an invalid selector; an unknown name the message)
      // (one at its start only: ::\66oo; ::foo\61 bar is unknown; #398
      // review)
      if (/^-?\\[0-9a-fA-F]/.test(raw)) this.fail();
      const lower = name.toLowerCase();
      if (ELEMENTS26.has(lower) || lower.startsWith('-webkit-')) {
        if (functional) this.fail();
        return;
      }
      this.unknown('', start);
    }
    if (knownElement30(name, functional)) return;
    throw domError(`Unknown pseudo-element ::${name}`, 'SyntaxError');
  }

  // An unknown pseudo-class or pseudo-element in the DOM API before jsdom
  // 31, in that generation's words: jsdom 20 to 26 quote the selector from
  // its colon to the end of its compound (::foo::bar, ::foo(x)); 27 to 30
  // name it (text: :foo, :foo() for a functional one). In a style rule
  // before jsdom 31, a test of its own (unknownRule; functional: its
  // argument follows, skipped). Elsewhere, an invalid selector.
  unknown(text, start, functional = false) {
    if (pseudoMode === API26) {
      const end = compoundEnd(this.text, start);
      throw domError(`unknown pseudo-class selector '${this.text.slice(start, end)}'`, 'SyntaxError');
    }
    if (pseudoMode === API30 && text !== '') throw domError(`Unknown pseudo-class ${text}`, 'SyntaxError');
    if (unknownRule === UNKNOWN_FAILS || this.forgiving) this.fail();
    if (functional) this.skipBalanced();
    this.sawUnknown = true;
    return { kind: 'unknown', throws: unknownRule === UNKNOWN_THROWS };
  }

  skipBalanced() {
    let depth = 0;
    do {
      const c = this.text[this.i++];
      if (c === undefined) this.fail();
      if (c === '(') depth++;
      else if (c === ')') depth--;
    } while (depth > 0);
  }

  // start: the index of its colon.
  pseudo(start) {
    const name = this.ident();
    if (name === null) this.fail();
    const lower = name.toLowerCase();
    // (jsdom 27 to 30's DOM API, and some cascades, know only the names in
    // lower case: casedNames)
    const cased = name !== lower && (casedNames || pseudoMode === API30);
    if (this.peek() !== '(') {
      // (the legacy pseudo-elements with one colon, :before; from jsdom 27
      // case-sensitively, and :-webkit-* too; #333)
      if (LEGACY_ELEMENTS.has(pseudoMode === API30 ? name : lower)) return { kind: 'never' };
      if (pseudoMode !== API26 && name.startsWith('-webkit-')) return { kind: 'never' };
      if (cased || !SIMPLE_PSEUDOS.has(lower)) {
        // (jsdom 20 to 26: one named as a known one, then a hyphen, is an
        // invalid selector: :hover-x, :target-text)
        if (pseudoMode === API26 && knownPrefix(lower)) this.fail();
        return this.unknown(`:${name}`, start);
      }
      return { kind: 'pseudo', name: lower };
    }
    if (cased || !FUNCTIONAL_PSEUDOS.has(lower)) return this.unknown(`:${name}()`, start, true);
    this.i++;
    this.skipWs();
    let arg;
    // (an unknown pseudo-class in the argument of any other is no item of
    // :is() or :where(): :is(:not(:foo)); forgivingList sets it again)
    const forgiving = this.forgiving;
    this.forgiving = false;
    if (lower === 'is' || lower === 'where') arg = this.forgivingList();
    else if (['not', 'matches', '-webkit-any', 'host'].includes(lower) || (lower === 'host-context' && hostScoping))
      arg = this.list();
    else if (lower === 'has') arg = this.list(true);
    else if (['nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type'].includes(lower))
      arg = this.nth(lower.endsWith('child'));
    else if (lower === 'lang' || lower === 'dir') {
      arg = this.ident() ?? (this.peek() === '"' || this.peek() === "'" ? this.string() : null);
      if (arg === null) this.fail();
    } else this.fail();
    this.forgiving = forgiving;
    this.skipWs();
    if (this.peek() !== ')') this.fail();
    this.i++;
    return { kind: 'pseudo', name: lower === 'matches' || lower === '-webkit-any' ? 'is' : lower, arg };
  }

  // jsdom 31's pseudo-classes (after the colon): the legacy pseudo-elements
  // (:before), -webkit-autofill as autofill, its functional ones.
  pseudo31() {
    const name = this.ident();
    if (name === null) this.fail();
    const lower = name.toLowerCase();
    if (this.peek() !== '(') {
      if (LEGACY_ELEMENTS.has(lower)) return { kind: 'never', element: lower, arg: null };
      if (lower === '-webkit-autofill') return { kind: 'pseudo', name: 'autofill' };
      if (!SIMPLE31.has(lower)) this.fail();
      return { kind: 'pseudo', name: lower };
    }
    if (!FUNCTIONAL31.has(lower)) this.fail();
    this.i++;
    this.skipWs();
    let arg;
    if (lower === 'is' || lower === 'where') arg = this.forgivingList();
    else if (lower === 'not' || lower === 'current') {
      arg = this.list();
      // (no pseudo-element in :not(): :not(::before))
      if (lower === 'not' && arg.some((c) => c.parts.some((part) => part.element !== null))) this.fail();
    } else if (lower === 'has') arg = this.list(true);
    else if (lower === 'host' || lower === 'host-context') {
      arg = this.list();
      if (arg.some((c) => c.parts.length !== 1)) this.fail();
    } else if (lower.startsWith('nth-')) arg = this.nth(lower.endsWith('child'));
    else if (lower === 'heading') arg = this.items31(() => this.integer31());
    else if (lower === 'lang') arg = this.items31(() => this.langRange31());
    else if (lower === 'active-view-transition-type') arg = this.items31(() => this.ident() ?? this.fail());
    else arg = this.ident() ?? this.fail(); // dir, state
    this.skipWs();
    if (this.peek() !== ')') this.fail();
    this.i++;
    return { kind: 'pseudo', name: lower, arg };
  }

  // A comma-separated list of one or more items.
  items31(item) {
    const items = [];
    for (;;) {
      items.push(item());
      this.skipWs();
      if (this.peek() !== ',') return items;
      this.i++;
      this.skipWs();
    }
  }

  integer31() {
    const m = /^[+-]?\d+(?![\d.eE\w])/.exec(this.text.slice(this.i));
    if (!m) this.fail();
    this.i += m[0].length;
    return Number(m[0]);
  }

  // (an identifier or a string; written back as it was)
  langRange31() {
    if (this.peek() === '"' || this.peek() === "'") return { string: this.string() };
    const ident = this.ident();
    if (ident === null) this.fail();
    return { ident };
  }

  // jsdom 31's pseudo-elements (after the two colons): its names,
  // ::-webkit- and any name, part(), slotted(), highlight() and the other
  // functional ones; each matches no element.
  pseudoElement31() {
    const name = this.ident();
    if (name === null) this.fail();
    const lower = name.toLowerCase();
    if (this.peek() !== '(') {
      if (!ELEMENTS31.has(lower) && !lower.startsWith('-webkit-')) this.fail();
      return { kind: 'never', element: lower, arg: null };
    }
    if (lower === 'slotted') {
      // (::slotted(<compound>): jsdom 31's cascade's, in a shadow tree's
      // rules; elsewhere it matches nothing)
      const slotted = hostScoping && this.depth === 1 ? this.slotted() : null;
      if (slotted !== null) return { ...slotted, element: 'slotted' };
      this.i++;
      this.skipWs();
      const arg = this.compound();
      this.skipWs();
      if (this.peek() !== ')') this.fail();
      this.i++;
      return { kind: 'never', element: 'slotted', arg };
    }
    if (!ELEMENT_FUNCTIONS31.has(lower)) this.fail();
    this.i++;
    this.skipWs();
    const arg = [];
    // (part(): names separated by whitespace; the others one name, or *
    // for the view transition ones)
    do {
      if (this.peek() === '*' && lower.startsWith('view-transition-')) {
        this.i++;
        arg.push(null); // (the wildcard; an escaped \* is a name)
      } else arg.push(this.ident() ?? this.fail());
    } while (lower === 'part' && this.skipWs() && this.peek() !== ')');
    this.skipWs();
    if (this.peek() !== ')') this.fail();
    this.i++;
    return { kind: 'never', element: lower, arg };
  }

  // an+b [of S]
  nth(allowOf) {
    const rest = this.text.slice(this.i);
    const m = /^(?:([+-]?\d*)n\s*(?:([+-])\s*(\d+))?|([+-]?\d+)|(odd)|(even))/i.exec(rest);
    if (!m || m[0] === '') this.fail();
    this.i += m[0].length;
    let a = 0,
      b = 0;
    if (m[5]) {
      a = 2;
      b = 1;
    } else if (m[6]) {
      a = 2;
      b = 0;
    } else if (m[4] !== undefined) {
      b = parseInt(m[4], 10);
    } else {
      a = m[1] === '' || m[1] === '+' ? 1 : m[1] === '-' ? -1 : parseInt(m[1], 10);
      b = m[3] ? parseInt(m[3], 10) * (m[2] === '-' ? -1 : 1) : 0;
    }
    this.skipWs();
    let of = null;
    if (allowOf && /^of\s/i.test(this.text.slice(this.i))) {
      this.i += 2;
      of = this.list();
    }
    return { a, b, of };
  }
}

// jsdom 31's names (black box, 31.0.1): the pseudo-classes, the
// functional ones, the pseudo-elements (and ::-webkit-<any name>), and
// the four written with one colon too.
const SIMPLE31 = new Set([
  'active',
  'active-view-transition',
  'any-link',
  'autofill',
  'blank',
  'buffering',
  'checked',
  'current',
  'default',
  'defined',
  'disabled',
  'empty',
  'enabled',
  'first-child',
  'first-of-type',
  'focus',
  'focus-visible',
  'focus-within',
  'fullscreen',
  'future',
  'has-slotted',
  'heading',
  'host',
  'hover',
  'in-range',
  'indeterminate',
  'interest-source',
  'interest-target',
  'invalid',
  'last-child',
  'last-of-type',
  'link',
  'local-link',
  'modal',
  'muted',
  'only-child',
  'only-of-type',
  'open',
  'optional',
  'out-of-range',
  'past',
  'paused',
  'picture-in-picture',
  'placeholder-shown',
  'playing',
  'popover-open',
  'read-only',
  'read-write',
  'required',
  'root',
  'scope',
  'seeking',
  'stalled',
  'target',
  'target-current',
  'user-invalid',
  'user-valid',
  'valid',
  'visited',
  'volume-locked',
  'xr-overlay',
]);
const FUNCTIONAL31 = new Set([
  'active-view-transition-type',
  'current',
  'dir',
  'has',
  'heading',
  'host',
  'host-context',
  'is',
  'lang',
  'not',
  'nth-child',
  'nth-col',
  'nth-last-child',
  'nth-last-col',
  'nth-last-of-type',
  'nth-of-type',
  'state',
  'where',
]);
const ELEMENTS31 = new Set([
  'after',
  'backdrop',
  'before',
  'checkmark',
  'column',
  'details-content',
  'file-selector-button',
  'first-letter',
  'first-line',
  'grammar-error',
  'marker',
  'picker-icon',
  'placeholder',
  'scroll-marker',
  'scroll-marker-group',
  'search-text',
  'selection',
  'spelling-error',
  'target-text',
  'view-transition',
]);
const ELEMENT_FUNCTIONS31 = new Set([
  'highlight',
  'part',
  'picker',
  'scroll-button',
  'view-transition-group',
  'view-transition-image-pair',
  'view-transition-new',
  'view-transition-old',
]);
const LEGACY_ELEMENTS = new Set(['before', 'after', 'first-line', 'first-letter']);
// The pseudo-elements the DOM API takes before jsdom 31, besides ::-webkit-*
// (#333): 20 to 26 (any case, none with an argument) and 27 to 30
// (case-sensitive, any of them with an argument, and ::part(), ::slotted()).
const ELEMENTS26 = new Set([...LEGACY_ELEMENTS, 'placeholder', 'selection']);
const ELEMENTS30 = new Set([
  ...ELEMENTS26,
  'backdrop',
  'cue',
  'cue-region',
  'file-selector-button',
  'marker',
  'target-text',
]);
const FUNCTIONAL_ELEMENTS30 = new Set(['part', 'slotted']);
// The pseudo-classes taken with an argument before jsdom 31.
const FUNCTIONAL_PSEUDOS = new Set([
  'is',
  'where',
  'not',
  'matches',
  '-webkit-any',
  'host',
  'host-context',
  'has',
  'nth-child',
  'nth-last-child',
  'nth-of-type',
  'nth-last-of-type',
  'lang',
  'dir',
]);
const HEX_ESCAPE = /[0-9a-fA-F]{1,6}(?:\r\n|[ \t\n\r\f])?/y;
const CSS_SPACE = /[ \t\n\r\f]/;
const knownPrefix = (name) => {
  const hyphen = name.indexOf('-', 1);
  for (let i = hyphen; i > 0; i = name.indexOf('-', i + 1)) if (SIMPLE_PSEUDOS.has(name.slice(0, i))) return true;
  return false;
};
// The end of the compound from i (at depth 0, before CSS white space, a
// comma or a combinator), skipping escapes (a hex one with the white
// space ending it: :foo\61 bar is one name), strings and brackets.
// (U+00A0 is no white space: ::foo\u00a0bar is one name; #398 review)
function compoundEnd(text, i) {
  let depth = 0;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      HEX_ESCAPE.lastIndex = i + 1;
      const hex = HEX_ESCAPE.exec(text);
      i = hex === null ? i + 1 : i + hex[0].length;
    } else if (c === '"' || c === "'") {
      const quote = c;
      for (i++; i < text.length && text[i] !== quote; i++) if (text[i] === '\\') i++;
    } else if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (depth === 0 && (c === ',' || c === '>' || c === '+' || c === '~' || CSS_SPACE.test(c))) break;
  }
  return i;
}
// What may follow a pseudo-element in its compound: after ::part() any
// pseudo-class, after the others the user action ones; :is() and :where()
// (forgiving) always, :not() of such pseudo-classes only (::before:not(.a)
// is invalid); after ::before and ::after ::marker, after ::part() and
// ::slotted() any pseudo-element.
const USER_ACTION = new Set(['hover', 'active', 'focus', 'focus-visible', 'focus-within']);
const afterElement31 = (element, test) => {
  if (test.name === 'is' || test.name === 'where') return true;
  const allowed = (t) =>
    t.kind === 'pseudo' && (element === 'part' ? t.name !== 'not' || notOf(t) : USER_ACTION.has(t.name));
  const notOf = (t) =>
    t.arg.every((c) => c.parts.length === 1 && c.parts[0].type === null && c.parts[0].tests.every(allowed));
  return test.name === 'not' ? notOf(test) : allowed(test);
};
const followsElement31 = (element, next) =>
  element === 'part' || element === 'slotted' || ((element === 'before' || element === 'after') && next === 'marker');

const SIMPLE_PSEUDOS = new Set([
  'first-child',
  'last-child',
  'only-child',
  'first-of-type',
  'last-of-type',
  'only-of-type',
  'empty',
  'root',
  'scope',
  'checked',
  'disabled',
  'enabled',
  'focus',
  'focus-within',
  'focus-visible',
  'hover',
  'active',
  'visited',
  'link',
  'any-link',
  'target',
  'required',
  'optional',
  'read-only',
  'read-write',
  'placeholder-shown',
  'defined',
  'indeterminate',
  'default',
  'valid',
  'invalid',
  'in-range',
  'out-of-range',
  'autofill',
  'modal',
  'open',
  'closed',
  'popover-open',
  'fullscreen',
  'playing',
  'paused',
  'user-invalid',
  'user-valid',
  'host',
]);

// --- compiling ---------------------------------------------------------------------

const parentElement = (el) => {
  const p = el[S].parent;
  return p && p[S].type === ELEMENT_NODE ? p : null;
};
const shadowIncludingParent = (el) => {
  const p = el[S].parent;
  if (p === null) return null;
  if (p[S].type === ELEMENT_NODE) return p;
  return p[S].shadow === true ? p[S].host : null;
};
const prevElement = (el) => {
  for (let n = el[S].prev; n; n = n[S].prev) if (n[S].type === ELEMENT_NODE) return n;
  return null;
};
const nextElement = (el) => {
  for (let n = el[S].next; n; n = n[S].next) if (n[S].type === ELEMENT_NODE) return n;
  return null;
};
const isHTML = (el) => el[S].ns === HTML_NS;

const FORM_DISABLE = new Set(['button', 'input', 'select', 'textarea', 'optgroup', 'option', 'fieldset']);
const FORM_REQUIRED = new Set(['input', 'select', 'textarea']);

// jsdom 31's selector engine follows the standard where jsdom 30's did
// not (compat.specSelectors; black box, 30.1.3 and 31.0.1): an attribute
// selector without a namespace takes only an attribute in no namespace, an
// empty text child is not content to :empty, and an SVG a with an
// xlink:href is a link. Read when matching: compiled selectors are shared
// by every window.
const specSelectors = (el) => el[S].doc[S].window[S].compat.specSelectors === true;
// xlink:href's attribute key (attributes.js attrKey).
const XLINK_HREF = '\0http://www.w3.org/1999/xlink\0href';

// Form-associated custom elements take :disabled and :enabled from jsdom
// 27.0.0 (custom-elements.js sets disableable from that version).
const disableableCustom = (s) => s.ceState === 'custom' && s.ceDefinition?.disableable === true;

function isDisabled(el) {
  const s = el[S];
  if (!isHTML(el) || (!FORM_DISABLE.has(s.tag) && !disableableCustom(s))) return false;
  if (s.attrs.has('disabled')) return true;
  if (s.tag === 'option') {
    const p = parentElement(el);
    return !!p && p[S].tag === 'optgroup' && p[S].attrs.has('disabled');
  }
  // Inside a disabled fieldset, except within its first legend.
  for (let p = parentElement(el), child = el; p; child = p, p = parentElement(p)) {
    if (p[S].tag === 'fieldset' && p[S].attrs.has('disabled')) {
      let legend = null;
      for (let c = p[S].first; c; c = c[S].next)
        if (c[S].type === ELEMENT_NODE && c[S].tag === 'legend') {
          legend = c;
          break;
        }
      return child !== legend;
    }
  }
  return false;
}

// Element positions among siblings, computed for all children at once and
// cached on the parent until its child list changes (rev), so :nth-* and
// *-of-type checks are O(1) amortized.
const typeKey = (cs) => (cs.ns === HTML_NS ? cs.tag : `${cs.ns} ${cs.tag}`);

function positions(parent) {
  const ps = parent[S];
  if (ps.posRev === ps.rev) return;
  const counts = new Map();
  let i = 0;
  for (let c = ps.first; c; c = c[S].next) {
    const cs = c[S];
    if (cs.type !== ELEMENT_NODE) continue;
    cs.pos = ++i;
    const key = typeKey(cs);
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    cs.typePos = n;
  }
  for (let c = ps.first; c; c = c[S].next) if (c[S].type === ELEMENT_NODE) c[S].typeTotal = counts.get(typeKey(c[S]));
  ps.elementTotal = i;
  ps.posRev = ps.rev;
}

function nthIndex(el, fromEnd, ofType, ofTest) {
  const s = el[S];
  if (!ofTest) {
    if (!s.parent) return 1;
    positions(s.parent);
    if (ofType) return fromEnd ? s.typeTotal - s.typePos + 1 : s.typePos;
    return fromEnd ? s.parent[S].elementTotal - s.pos + 1 : s.pos;
  }
  let i = 1;
  const step = fromEnd ? (n) => n[S].next : (n) => n[S].prev;
  for (let n = step(el); n; n = step(n)) {
    if (n[S].type !== ELEMENT_NODE) continue;
    if (ofType && (n[S].tag !== s.tag || n[S].ns !== s.ns)) continue;
    if (!ofTest(n)) continue;
    i++;
  }
  return i;
}

const nthMatches = (index, a, b) => (a === 0 ? index === b : (index - b) / a >= 0 && (index - b) % a === 0);

function compileTest(t) {
  switch (t.kind) {
    case 'noNamespace':
      return (el) => el[S].ns === null;
    case 'id':
      return (el) => el[S].attrs.get('id') === t.value;
    case 'class': {
      const v = t.value;
      return (el) => {
        const cls = el[S].attrs.get('class');
        if (cls === undefined) return false;
        if (cls === v) return true;
        const i = cls.indexOf(v);
        if (i < 0) return false;
        return ` ${cls} `.replace(/[\t\n\f\r]/g, ' ').includes(` ${v} `);
      };
    }
    case 'never':
    case 'slotted':
      return () => false;
    case 'unknown':
      return t.throws ? reachUnknown : () => false;
    case 'attr':
      return compileAttribute(t);
    case 'pseudo':
      return compilePseudo(t);
    default:
      throw new Error(`unknown selector test ${t.kind}`);
  }
}

function compileAttribute({ name, op, value, insensitive, ns }) {
  const norm = insensitive ? (s) => s.toLowerCase() : (s) => s;
  const v = value === null ? null : norm(value);
  const check = {
    null: () => true,
    '=': (a) => a === v,
    '~=': (a) => v !== '' && !/\s/.test(v) && a.split(/[\t\n\f\r ]+/).includes(v),
    '|=': (a) => a === v || a.startsWith(`${v}-`),
    '^=': (a) => v !== '' && a.startsWith(v),
    '$=': (a) => v !== '' && a.endsWith(v),
    '*=': (a) => v !== '' && a.includes(v),
  }[op];
  const lower = name.toLowerCase();
  // [|name]: the attribute in no namespace; [*|name]: an attribute with
  // that local name in any namespace.
  if (ns === '') {
    return (el) => {
      const a = el[S].attrs.get(isHTML(el) ? lower : name);
      return a !== undefined && check(insensitive ? a.toLowerCase() : a);
    };
  }
  if (ns === '*') {
    return (el) => {
      const s = el[S];
      const local = isHTML(el) ? lower : name;
      for (const [key, a] of s.attrs) {
        const k = key.charCodeAt(0) === 0 ? s.attrNS.get(key).local : key;
        if (k === local && check(insensitive ? a.toLowerCase() : a)) return true;
      }
      return false;
    };
  }
  // By qualified name, as jsdom matches before 31 (an element with
  // namespaced attributes looks for the first attribute with the name);
  // from 31 in no namespace, as [|name].
  return (el) => {
    const s = el[S];
    const key = isHTML(el) ? lower : name;
    const a = s.attrNS == null || specSelectors(el) ? s.attrs.get(key) : valueByName(s, key);
    return a !== undefined && check(insensitive ? a.toLowerCase() : a);
  };
}

// Pseudo-classes whose result can change without a tree or attribute change
// (form state, focus, text data): selectors using them are never result-cached.
// :empty is one from jsdom 31, where an empty text child is not content;
// compiled selectors are shared by every profile, so it is one in all.
const DYNAMIC = new Set([
  'dir',
  'checked',
  'focus',
  'focus-visible',
  'focus-within',
  'indeterminate',
  'placeholder-shown',
  'defined',
  'read-only',
  'read-write',
  'valid',
  'invalid',
  'empty',
  'blank',
  'local-link',
]);
let compilingDynamic = false;
// Pseudo-classes whose result can change with text data alone (a dir=auto
// element's text, a textarea's or an option's text as their value): rule
// selectors using them make computed styles follow text changes
// (cascade.js buildIndex, textDependent). :empty from jsdom 31, where an
// empty text child is not content.
const TEXT_DEPENDENT = new Set(['dir', 'valid', 'invalid', 'placeholder-shown', 'empty', 'blank']);
let compilingText = false;
// :local-link reads the document's URL, which pushState and replaceState
// change with the tree as it was: rule selectors using it make computed
// styles follow the URL (cascade.js cascadeCache, urlDependent).
let compilingURL = false;

function compilePseudo({ name, arg }) {
  if (DYNAMIC.has(name)) {
    compilingDynamic = true;
    if (TEXT_DEPENDENT.has(name)) compilingText = true;
    else if (name === 'local-link') compilingURL = true;
  }
  switch (name) {
    case 'not': {
      const m = compileList(arg);
      return (el, ctx) => !m(el, ctx);
    }
    case 'is':
    case 'where': {
      if (arg.length === 0) return () => false;
      const m = compileList(arg);
      return (el, ctx) => m(el, ctx);
    }
    // :host and :host(<compound>): reached only from the shadow tree's
    // top-level elements through a combinator (compileComplex).
    case 'host': {
      if (!arg) return () => true;
      // (one compound: :host(.a, .b) matches nothing, black box, jsdom 31.0.1)
      if (hostScoping && (arg.length !== 1 || arg[0].parts.length !== 1)) return () => false;
      const m = compileList(arg);
      return (el, ctx) => m(el, ctx);
    }
    // The host, or an element above it (shadow-including), matching it.
    case 'host-context': {
      // (the DOM API's, jsdom 31's: no element is a host there)
      if (!hostScoping || arg.length !== 1 || arg[0].parts.length !== 1) return () => false;
      const m = compileList(arg);
      return (el, ctx) => {
        for (let n = el; n !== null; n = shadowIncludingParent(n)) if (m(n, ctx)) return true;
        return false;
      };
    }
    case 'has': {
      const rel = arg.map(compileRelative);
      return (el, ctx) => rel.some((r) => r(el, ctx));
    }
    case 'first-child':
      return (el) => !prevElement(el);
    case 'last-child':
      return (el) => !nextElement(el);
    case 'only-child':
      return (el) => !prevElement(el) && !nextElement(el);
    case 'first-of-type':
      return (el) => nthIndex(el, false, true) === 1;
    case 'last-of-type':
      return (el) => nthIndex(el, true, true) === 1;
    case 'only-of-type':
      return (el) => nthIndex(el, false, true) === 1 && nthIndex(el, true, true) === 1;
    case 'nth-child':
    case 'nth-last-child':
    case 'nth-of-type':
    case 'nth-last-of-type': {
      const { a, b, of } = arg;
      const ofTest = of ? compileList(of) : null;
      const fromEnd = name.includes('last');
      const ofType = name.endsWith('of-type');
      return (el, ctx) => {
        if (ofTest && !ofTest(el, ctx)) return false;
        return nthMatches(nthIndex(el, fromEnd, ofType, ofTest && ((n) => ofTest(n, ctx))), a, b);
      };
    }
    // As jsdom (black box, 20.0.3 to 30.1.3): a text child, even an empty
    // one, is content; comments, processing instructions and CDATA
    // sections are not. From 31 (specSelectors) a text child or CDATA
    // section is content when it has data, so text data changes can change
    // :empty there.
    case 'empty':
      return (el) => {
        let spec = null;
        for (let c = el[S].first; c; c = c[S].next) {
          const t = c[S].type;
          if (t === ELEMENT_NODE) return false;
          if (t === 3) {
            if (c[S].data !== '' || !(spec ??= specSelectors(el))) return false;
          } else if (t === 4 && c[S].data !== '' && (spec ??= specSelectors(el))) return false;
        }
        return true;
      };
    case 'root':
      return (el) => {
        const p = el[S].parent;
        return !!p && p[S].type === DOCUMENT_NODE;
      };
    case 'scope':
      return (el, ctx) => (ctx?.scope ? el === ctx.scope : !!el[S].parent && el[S].parent[S].type === DOCUMENT_NODE);
    case 'checked':
      return matchesChecked;
    case 'valid':
      return (el) => matchesValidity(el, false);
    case 'invalid':
      return (el) => matchesValidity(el, true);
    case 'disabled':
      return isDisabled;
    case 'enabled':
      return (el) => isHTML(el) && (FORM_DISABLE.has(el[S].tag) || disableableCustom(el[S])) && !isDisabled(el);
    case 'required':
      return (el) => isHTML(el) && FORM_REQUIRED.has(el[S].tag) && el[S].attrs.has('required');
    case 'optional':
      return (el) => isHTML(el) && FORM_REQUIRED.has(el[S].tag) && !el[S].attrs.has('required');
    case 'read-only':
      return (el) => !isReadWrite(el);
    case 'read-write':
      return isReadWrite;
    case 'placeholder-shown':
      return (el) =>
        isHTML(el) &&
        (el[S].tag === 'input' || el[S].tag === 'textarea') &&
        el[S].attrs.has('placeholder') &&
        (el[S].value ?? el[S].attrs.get('value') ?? '') === '';
    case 'focus':
      return (el) => el[S].doc[S].focused === el;
    case 'focus-visible':
      return (el) => el[S].doc[S].focused === el;
    case 'focus-within':
      return (el) => {
        const f = el[S].doc[S].focused;
        for (let n = f; n; n = n[S].parent) if (n === el) return true;
        return false;
      };
    // As in jsdom (black box, 20 to 30.1.3): an SVG a with an href too (not
    // xlink:href); from 31 with an xlink:href too (specSelectors).
    case 'link':
    case 'any-link':
      return (el) => {
        const s = el[S];
        if (isHTML(el)) return (s.tag === 'a' || s.tag === 'area') && s.attrs.has('href');
        if (s.ns !== SVG_NS || s.tag !== 'a') return false;
        return s.attrs.has('href') || (s.attrNS != null && s.attrs.has(XLINK_HREF) && specSelectors(el));
      };
    // Defined: uncustomized (no state) or custom.
    case 'defined':
      return (el) => {
        const st = el[S].ceState;
        return st === undefined || st === 'custom';
      };
    case 'indeterminate':
      return (el) => !!el[S].indeterminate;
    case 'open':
      return (el) => isHTML(el) && (el[S].tag === 'details' || el[S].tag === 'dialog') && el[S].attrs.has('open');
    // jsdom 31's (black box, 31.0.1): :blank an input (but a button, submit,
    // reset or image one) or a textarea with an empty value (a checkbox's
    // and a radio button's own, not "on"); :paused any media element, as
    // none plays; :local-link a link to the document's URL (its fragment
    // aside); :heading h1 to h6, :heading() those of the levels given.
    case 'blank':
      return isBlank;
    case 'paused':
    case 'playing':
      return grammar31 && name === 'paused' ? (el) => isHTML(el) && MEDIA.has(el[S].tag) : () => false;
    case 'local-link':
      return isLocalLink;
    case 'heading': {
      const levels = arg ?? [1, 2, 3, 4, 5, 6];
      return (el) => isHTML(el) && HEADINGS.has(el[S].tag) && levels.includes(HEADINGS.get(el[S].tag));
    }
    case 'lang': {
      // (jsdom 31: a list of ranges)
      if (Array.isArray(arg)) {
        const tests = arg.map(({ ident, string }) => compilePseudo({ name: 'lang', arg: ident ?? string }));
        return (el) => {
          for (let i = 0; i < tests.length; i++) if (tests[i](el)) return true;
          return false;
        };
      }
      const lang = String(arg).toLowerCase();
      return (el) => {
        const l = languageOf(el)?.toLowerCase();
        return l !== undefined && (l === lang || l.startsWith(`${lang}-`));
      };
    }
    case 'dir': {
      const dir = String(arg).toLowerCase();
      return dir === 'ltr' || dir === 'rtl' ? (el) => directionality(el) === dir : () => false;
    }
    default:
      return () => false; // hover, active, visited, target, ...
  }
}

const MEDIA = new Set(['video', 'audio']);
const HEADINGS = new Map([
  ['h1', 1],
  ['h2', 2],
  ['h3', 3],
  ['h4', 4],
  ['h5', 5],
  ['h6', 6],
]);
const NOT_BLANK = new Set(['button', 'submit', 'reset', 'image']);
function isBlank(el) {
  const s = el[S];
  if (!isHTML(el)) return false;
  if (s.tag === 'textarea') return el.value === '';
  if (s.tag !== 'input') return false;
  const type = (s.attrs.get('type') ?? '').toLowerCase();
  if (NOT_BLANK.has(type)) return false;
  const own = type === 'checkbox' || type === 'radio';
  return (own ? (s.value ?? s.attrs.get('value') ?? '') : el.value) === '';
}
const withoutFragment = (href) => {
  const hash = href.indexOf('#');
  return hash < 0 ? href : href.slice(0, hash);
};
function isLocalLink(el) {
  const s = el[S];
  if (!isHTML(el) || (s.tag !== 'a' && s.tag !== 'area')) return false;
  const url = urlOf(el);
  if (url === null) return false;
  // (the document's own URL: an about:blank iframe's is about:blank, not
  // the base it takes from its creator)
  return withoutFragment(url.href) === withoutFragment(documentURL(s.doc[S]));
}
// A document's own URL (its state's; a window's document has none and
// takes the window's).
export function documentURL(ds) {
  const doc = ds.url ?? ds.window[S].url.href;
  return typeof doc === 'string' ? doc : doc.href;
}

// The language of an element (HTML 3.2.6.2): its lang attribute in the XML
// namespace, else (HTML and SVG elements) its lang attribute in no
// namespace, else its parent element's, through a shadow root to its host;
// undefined when unknown.
function languageOf(element) {
  for (let n = element; ;) {
    const s = n[S];
    if (s.attrNS)
      for (const [name, info] of s.attrNS) if (info.ns === XML_NS && info.local === 'lang') return s.attrs.get(name);
    if (s.ns === HTML_NS || s.ns === SVG_NS) {
      const lang = s.attrs.get('lang');
      if (lang !== undefined) return lang;
    }
    const p = s.parent;
    if (!p) return undefined;
    if (p[S].type === ELEMENT_NODE) n = p;
    else if (p[S].shadow === true) n = p[S].host;
    else return undefined;
  }
}

function isReadWrite(el) {
  const s = el[S];
  if (!isHTML(el)) return false;
  if (s.tag === 'textarea') return !s.attrs.has('readonly') && !isDisabled(el);
  if (s.tag === 'input') {
    const type = (s.attrs.get('type') ?? 'text').toLowerCase();
    const textual = [
      'text',
      'search',
      'url',
      'tel',
      'email',
      'password',
      'date',
      'month',
      'week',
      'time',
      'datetime-local',
      'number',
    ].includes(type);
    return textual && !s.attrs.has('readonly') && !isDisabled(el);
  }
  const ce = s.attrs.get('contenteditable');
  return ce !== undefined && ce.toLowerCase() !== 'false';
}

// A compound made of :host alone: matches the shadow host, as the parent of
// its shadow tree's top-level elements (CSS Scoping 3.1.1).
// (made of :host, :host() and :host-context() only: the host is
// featureless, any other selector in the compound matches nothing; black
// box, jsdom 31.0.1: b:host, :host.a, :host:not(.z) match nothing)
const isHostTest = (t) => t.kind === 'pseudo' && (t.name === 'host' || t.name === 'host-context');
const isHostCompound = ({ type, tests }) =>
  type === null &&
  (hostScoping
    ? tests.length > 0 && tests.every(isHostTest)
    : tests.length === 1 && tests[0].kind === 'pseudo' && tests[0].name === 'host');
const shadowHostOfParent = (el) => {
  const p = el[S].parent;
  return p !== null && p[S].shadow === true ? p[S].host : null;
};
const shadowHostAbove = (el) => {
  let n = el;
  while (n[S].parent) n = n[S].parent;
  return n[S].shadow === true ? n[S].host : null;
};

function compileCompound(compound) {
  const { type, tests, named } = compound;
  if (hostScoping && tests.some(isHostTest) && !isHostCompound(compound)) return () => false;
  const checks = tests.map(compileTest);
  const lower = type && (type !== '*' || named) ? type.toLowerCase() : null;
  const typeCheck = lower === null ? null : (el) => (isHTML(el) ? el[S].tag === lower : el[S].tag === type);
  const all = typeCheck ? [typeCheck, ...checks] : checks;
  if (all.length === 1) return all[0];
  return (el, ctx) => {
    for (let i = 0; i < all.length; i++) if (!all[i](el, ctx)) return false;
    return true;
  };
}

// Right to left: the last compound must match el, then each combinator
// leads to the candidates for the compound before it. A relative selector
// (inside :has) ends at the anchor, related by its leading combinator.
function compileComplex({ parts, combinators, relative }) {
  const compounds = parts.map(compileCompound);
  const host = parts.map(isHostCompound);
  // The host is featureless outside its shadow tree: :host as the subject
  // matches nothing.
  if (host[host.length - 1]) return () => false;
  // One compound (div, .a, [x]): its test alone.
  if (compounds.length === 1 && !relative) return compounds[0];
  const anyHost = host.includes(true);
  const combs = relative ? combinators.slice(1) : combinators;
  const lead = relative ? combinators[0] : null;
  const atAnchor = (el, anchor) => {
    switch (lead) {
      case '>':
        return parentElement(el) === anchor;
      case ' ':
        for (let p = parentElement(el); p; p = parentElement(p)) if (p === anchor) return true;
        return false;
      case '+':
        return prevElement(el) === anchor;
      case '~':
        for (let p = prevElement(el); p; p = prevElement(p)) if (p === anchor) return true;
        return false;
      default:
        return false;
    }
  };
  const matchFrom = (el, i, ctx) => {
    if (i === 0) return !relative || atAnchor(el, ctx.anchor);
    const prev = compounds[i - 1];
    if (anyHost && host[i - 1]) {
      const h = combs[i - 1] === '>' ? shadowHostOfParent(el) : combs[i - 1] === ' ' ? shadowHostAbove(el) : null;
      return h !== null && prev(h, ctx) && matchFrom(h, i - 1, ctx);
    }
    switch (combs[i - 1]) {
      case '>': {
        const p = parentElement(el);
        return !!p && prev(p, ctx) && matchFrom(p, i - 1, ctx);
      }
      case ' ':
        for (let p = parentElement(el); p; p = parentElement(p))
          if (prev(p, ctx) && matchFrom(p, i - 1, ctx)) return true;
        return false;
      case '+': {
        const p = prevElement(el);
        return !!p && prev(p, ctx) && matchFrom(p, i - 1, ctx);
      }
      case '~':
        for (let p = prevElement(el); p; p = prevElement(p)) if (prev(p, ctx) && matchFrom(p, i - 1, ctx)) return true;
        return false;
      default:
        return false;
    }
  };
  const last = compounds.length - 1;
  return (el, ctx) => compounds[last](el, ctx) && matchFrom(el, last, ctx);
}

// :has(<relative>): some element in the anchor's subtree (or, for sibling
// combinators, after it under the same parent) matches, related to the anchor.
function compileRelative(complex) {
  const match = compileComplex(complex);
  const siblings = complex.combinators[0] === '+' || complex.combinators[0] === '~';
  return (anchor, ctx) => {
    const inner = { scope: ctx?.scope ?? null, anchor };
    const root = siblings ? anchor[S].parent : anchor;
    if (!root) return false;
    const start = siblings ? anchor[S].next : anchor[S].first;
    if (!start) return false;
    for (let n = start; n; n = nextInTree(n, root)) {
      if (n[S].type === ELEMENT_NODE && match(n, inner)) return true;
    }
    return false;
  };
}

function compileList(list) {
  const matchers = list.map(compileComplex);
  if (matchers.length === 1) return matchers[0];
  return (el, ctx) => matchers.some((m) => m(el, ctx));
}

const hasDoubleColon = (part) => part.tests.some((t) => t.double === true);

// --- cache and queries ----------------------------------------------------------

const CACHE_LIMIT = 2000;
const cache = new Map();
// (jsdom 31's grammar: its own compiled selectors)
const cache31 = new Map();
// (jsdom 20 to 26's pseudo-elements: their own compiled selectors, #333)
const cache26 = new Map();

// (jsdom 23's, #401)
const cache23 = new Map();
// A window's reading before jsdom 27 (legacyWindow): jsdom 20 to 22 and 24
// to 26 (LEGACY26), or 23 (LEGACY23).
const LEGACY26 = 1;
const LEGACY23 = 2;

// spec31: a jsdom 31 window's (compat.specSelectors). legacy: a jsdom 20
// to 26 window's (its pseudo-elements and messages, #333): LEGACY26, or
// LEGACY23; 0 or false for others.
export function compile(selector, spec31 = false, legacy = 0) {
  const text = String(selector);
  let entries = cache;
  if (spec31) entries = cache31;
  else if (legacy === LEGACY26) entries = cache26;
  else if (legacy === LEGACY23) entries = cache23;
  return entries.get(text) ?? compileEntry(text, spec31, entries, legacy);
}

function compileEntry(text, spec31, entries, legacy) {
  grammar31 = spec31;
  pseudoMode = API30;
  if (spec31) pseudoMode = RULE;
  else if (legacy === LEGACY26) pseudoMode = API26;
  else strict23 = legacy === LEGACY23;
  let list, match;
  try {
    // (jsdom 27 to 30 take a comment as nothing: a/*x*/b is ab, a/* is a;
    // black box 27.4.0 to 30.1.3, #399 review)
    const source = pseudoMode === API30 && text.includes('/*') ? withoutComments(text) : text;
    const parser = new Parser(closedAtEnd(source), text);
    list = parser.list();
    if (parser.i < parser.text.length) throw invalid(text);
    compilingDynamic = false;
    match = compileList(list);
  } finally {
    grammar31 = false;
    pseudoMode = RULE;
    strict23 = false;
  }
  const simpleId =
    list.length === 1 &&
    list[0].parts.length === 1 &&
    list[0].parts[0].type === null &&
    list[0].parts[0].tests.length === 1 &&
    list[0].parts[0].tests[0].kind === 'id'
      ? list[0].parts[0].tests[0].value
      : null;
  const entry = { match, simpleId, dynamic: compilingDynamic };
  if (entries.size >= CACHE_LIMIT) entries.clear();
  entries.set(text, entry);
  return entry;
}

// --- specificity (Selectors 4, 17) -----------------------------------------------------
// As one number: ids * 1e6 + classes, attributes and pseudo-classes * 1e3 + types.

const listSpecificity = (list) => Math.max(0, ...list.map(complexSpecificity));

function complexSpecificity({ parts }) {
  let total = 0;
  for (const { type, tests, named } of parts) {
    if (type !== null && (type !== '*' || named)) total += 1;
    for (const t of tests) {
      switch (t.kind) {
        case 'id':
          total += 1e6;
          break;
        case 'class':
        case 'attr':
          total += 1e3;
          break;
        case 'never':
          total += 1;
          break; // a pseudo-element
        case 'slotted':
          total += 1 + complexSpecificity({ parts: [t.arg] });
          break;
        case 'pseudo':
          if (t.name === 'where') break;
          // (:host() and :host-context(): their argument's too)
          if (hostScoping && (t.name === 'host' || t.name === 'host-context')) {
            total += 1e3 + (t.arg ? listSpecificity(t.arg) : 0);
            break;
          }
          if (t.name === 'is' || t.name === 'not' || t.name === 'has') total += listSpecificity(t.arg);
          else total += 1e3 + (t.arg?.of ? listSpecificity(t.arg.of) : 0);
          break;
        default:
          total += 1e3;
      }
    }
  }
  return total;
}

// A selector list as the cascade uses it: each complex selector compiled on
// its own, with its specificity. Throws on an invalid selector.
const ruleCache = new Map();

// How the cascade of a jsdom version (compat.jsdom) reads an unknown
// pseudo-class (#397): compileRuleSelector's unknownPseudo, unknownRule
// and casedNames together; 0 for the browsers and jsdom 31.
export function unknownPseudoRule(jsdom) {
  if (jsdom === undefined || jsdom >= 31) return 0;
  if (jsdom === 23 || jsdom === 27 || jsdom === 28) return 3;
  return jsdom === 29 ? 2 : 1;
}

// (scoping: jsdom 31's cascade, hostScoping; spec31: jsdom 31's grammar,
// without scoping for @scope's selectors; unknownPseudo, before jsdom 31:
// unknownPseudoRule's. entries.throwing: a selector may throw
// UNKNOWN_REACHED.)
export function compileRuleSelector(selector, scoping = false, spec31 = scoping, unknownPseudo = 0) {
  const text = String(selector);
  let key = text;
  if (scoping) key = `\0${text}`;
  else if (spec31) key = `\u0001${text}`;
  else if (unknownPseudo !== 0) key = `\u0002${unknownPseudo}${text}`;
  let entries = ruleCache.get(key);
  if (!entries) {
    hostScoping = scoping;
    grammar31 = spec31;
    if (!spec31 && unknownPseudo !== 0) {
      unknownRule = unknownPseudo === 3 ? UNKNOWN_THROWS : UNKNOWN_NEVER;
      casedNames = unknownPseudo >= 2;
    }
    try {
      const parser = new Parser(text);
      const list = parser.list();
      if (parser.i < parser.text.length) throw invalid(text);
      entries = list.map((complex) => {
        compilingText = false;
        compilingURL = false;
        const match = compileComplex(complex);
        return { match, specificity: complexSpecificity(complex), text: compilingText, url: compilingURL };
      });
      // (a pseudo-element written with :: in the list, which jsdom 27 to
      // 30's cascade drops the rule for; #333)
      entries.doubleColon = list.some((complex) => complex.parts.some(hasDoubleColon));
      entries.throwing = parser.sawUnknown && unknownRule === UNKNOWN_THROWS;
    } finally {
      hostScoping = false;
      grammar31 = false;
      unknownRule = UNKNOWN_FAILS;
      casedNames = false;
    }
    if (ruleCache.size >= CACHE_LIMIT) ruleCache.clear();
    ruleCache.set(key, entries);
  }
  return entries;
}

// A style rule's selector in jsdom 31 (#269 part F3a): its selectorText
// (serializeList31, below), or null when jsdom 31 refuses it, which drops
// the rule.
const textCache31 = new Map();
export function ruleSelector31(selector) {
  let text = textCache31.get(selector);
  if (text === undefined) {
    hostScoping = true;
    grammar31 = true;
    lossy31 = false;
    try {
      const parser = new Parser(selector);
      const list = parser.list();
      text = parser.i < parser.text.length ? null : serializeList31(list);
      if (lossy31 && text !== null) {
        // (the texts cached with them go too: a text kept without its mark
        // would be matched by its serialization, #346 review)
        if (lossyTexts31.size >= CACHE_LIMIT) {
          lossyTexts31.clear();
          textCache31.clear();
        }
        lossyTexts31.add(text);
      }
    } catch {
      text = null;
    } finally {
      hostScoping = false;
      grammar31 = false;
    }
    if (textCache31.size >= CACHE_LIMIT) textCache31.clear();
    textCache31.set(selector, text);
  }
  return text;
}

// An @scope rule's start or end in jsdom 31 (black box, 31.0.1): a
// selector list without pseudo-elements, an end's relative (to (> p)),
// written as its engine serializes it (text), and the text the cascade
// matches by (match: :scope before a relative selector's combinator,
// every digit of a :heading() level); false where it takes none.
const scopeCache31 = new Map();
export function scopeSelector31(selector, relative) {
  const key = `${relative ? 1 : 0}${selector}`;
  let entry = scopeCache31.get(key);
  if (entry === undefined) {
    grammar31 = true;
    try {
      const parser = new Parser(selector);
      const list = parser.list(relative);
      if (parser.i < parser.text.length || list.some((c) => c.parts.some((part) => part.element !== null)))
        entry = false;
      else {
        const text = serializeList31(list);
        exact31 = true;
        const match = list
          .map((c) => (c.relative && c.combinators[0] !== ' ' ? `:scope ${serializeComplex(c)}` : serializeComplex(c)))
          .join(', ');
        entry = { text, match };
      }
    } catch {
      entry = false;
    } finally {
      grammar31 = false;
      exact31 = false;
    }
    if (scopeCache31.size >= CACHE_LIMIT) scopeCache31.clear();
    scopeCache31.set(key, entry);
  }
  return entry;
}

// Whether jsdom 31's selector() takes a selector (black box, 31.0.1):
// valid as its cascade reads a shadow tree's rules (:host-context() too),
// with :is() and :where() unforgiving: an invalid or empty list, or a
// pseudo-element in it, makes it false (:is(::before), :is(a, b:foo)).
const supportsCache31 = new Map();
export function supportsSelector31(selector) {
  const text = String(selector);
  let known = supportsCache31.get(text);
  if (known === undefined) {
    hostScoping = true;
    grammar31 = true;
    unforgiving31 = true;
    try {
      const parser = new Parser(text);
      parser.list();
      known = parser.i >= parser.text.length;
    } catch {
      known = false;
    } finally {
      hostScoping = false;
      grammar31 = false;
      unforgiving31 = false;
    }
    if (supportsCache31.size >= CACHE_LIMIT) supportsCache31.clear();
    supportsCache31.set(text, known);
  }
  return known;
}

// A shadow tree's rule whose subject is outside it (CSS Scoping 3): its
// host (a compound of :host, :host() and :host-context() alone) or an
// element assigned to one of its slots (...::slotted(<compound>) at the
// end: the compound before it, and the combinators, for the slot). null
// for any other selector; throws on an invalid one.
// host: { kind, match(host), specificity }; slotted: { kind, match(element),
// slot(slot), specificity }.
const shadowRuleCache = new Map();
export function shadowRule(selector) {
  const text = String(selector);
  let rule = shadowRuleCache.get(text);
  if (rule === undefined) {
    hostScoping = true;
    grammar31 = true;
    compilingURL = false;
    try {
      rule = shadowRuleOf(text);
      // (whether it reads the document's URL: cascade.js shadowRules)
      if (rule !== null) rule.url = compilingURL;
    } finally {
      hostScoping = false;
      grammar31 = false;
    }
    if (shadowRuleCache.size >= CACHE_LIMIT) shadowRuleCache.clear();
    shadowRuleCache.set(text, rule);
  }
  return rule;
}
function shadowRuleOf(text) {
  const parser = new Parser(text);
  const list = parser.list();
  if (parser.i < parser.text.length || list.length !== 1) throw invalid(text);
  const complex = list[0];
  const { parts } = complex;
  const last = parts[parts.length - 1];
  const specificity = complexSpecificity(complex);
  if (parts.length === 1 && isHostCompound(last))
    return { kind: 'host', match: compileCompound(last), slot: null, specificity };
  const at = last.tests.findIndex((t) => t.kind === 'slotted');
  if (at < 0 || at !== last.tests.length - 1) return null;
  const slotPart = { type: last.type, tests: last.tests.slice(0, at), named: last.named };
  // (an argument of :host or :host-context() alone: no element is
  // featureless, #342 review)
  const arg = last.tests[at].arg;
  return {
    kind: 'slotted',
    match: arg.tests.some(isHostTest) ? () => false : compileCompound(arg),
    slot: compileComplex({ ...complex, parts: [...parts.slice(0, -1), slotPart] }),
    specificity,
  };
}

// Whether a jsdom 31 window was made in this process: until then the
// queries read no profile (a 31 window's costs them about 5 ns a call).
let windows31 = false;
export function noteWindow31() {
  windows31 = true;
}
// Whether a jsdom 20 to 26 window was made: until then the queries read no
// profile for their pseudo-elements either (#333).
let windows26 = false;
export function noteWindow26() {
  windows26 = true;
}
const legacyWindow = (doc) => {
  const { jsdom } = doc[S].window[S].compat;
  if (jsdom >= 27) return 0;
  return jsdom === 23 ? LEGACY23 : LEGACY26;
};

export function matches(el, selector) {
  return compile(selector, windows31 && specSelectors(el), windows26 && legacyWindow(el[S].doc)).match(el, {
    scope: el,
  });
}

export function closest(el, selector) {
  const { match } = compile(selector, windows31 && specSelectors(el), windows26 && legacyWindow(el[S].doc));
  const ctx = { scope: el };
  for (let n = el; n; n = parentElement(n)) if (match(n, ctx)) return n;
  return null;
}

// Query results are cached per root and selector until the document's tree
// or attributes change (treeRev). Callers must not mutate the returned array.
const QUERY_CACHE_LIMIT = 64;
// Off only for the ablation measurement (src/ablate.js, set by the
// adapters): the exported binding is replaced, so the cached path has no
// check for it (importers see the live binding).
export function setQueryCache(on) {
  querySelectorAll = on ? cachedQuerySelectorAll : uncachedQuerySelectorAll;
}
function uncachedQuerySelectorAll(root, selector, first = false) {
  const rs = root[S];
  const doc = rs.type === DOCUMENT_NODE ? root : rs.doc;
  return query(
    root,
    compile(typeof selector === 'string' ? selector : String(selector), spec31Doc(doc), windows26 && legacyWindow(doc)),
    first,
  );
}
const spec31Doc = (doc) => windows31 && doc[S].window[S].compat.specSelectors === true;

export let querySelectorAll = cachedQuerySelectorAll;
function cachedQuerySelectorAll(root, selector, first = false) {
  const text = typeof selector === 'string' ? selector : String(selector);
  const rs = root[S];
  const doc = rs.type === DOCUMENT_NODE ? root : rs.doc;
  const rev = doc[S].treeRev ?? 0;
  let cache = rs.queryCache;
  // A hit needs no compile: only selectors without dynamic parts are cached.
  if (cache && rs.queryCacheRev === rev && rs.queryCacheDoc === doc) {
    const all = cache.get(text);
    if (all !== undefined) return all;
  }
  const entry = compile(text, spec31Doc(doc), windows26 && legacyWindow(doc));
  if (entry.dynamic) return query(root, entry, first);
  if (!cache || rs.queryCacheRev !== rev || rs.queryCacheDoc !== doc || cache.size >= QUERY_CACHE_LIMIT) {
    cache = rs.queryCache = new Map();
    rs.queryCacheRev = rev;
    rs.queryCacheDoc = doc;
  }
  if (first) {
    // The first match alone, keyed by the compiled entry (a selector string
    // cannot collide with it).
    let one = cache.get(entry);
    if (!one) cache.set(entry, (one = query(root, entry, true)));
    return one;
  }
  const found = query(root, entry, false);
  cache.set(text, found);
  return found;
}

function query(root, { match, simpleId }, first) {
  const rs = root[S];
  const ctx = { scope: rs.type === DOCUMENT_NODE ? null : root };
  // #id: the id index when the id is unique and root is connected.
  if (simpleId !== null) {
    const doc = rs.type === DOCUMENT_NODE ? root : rs.doc;
    const list = doc[S].ids?.get(simpleId);
    if (rs.type === DOCUMENT_NODE || rootOf(root) === doc) {
      if (!list) return [];
      if (list.length === 1) {
        const el = list[0];
        for (let n = el[S].parent; n; n = n[S].parent) if (n === root) return [el];
        return [];
      }
    }
  }
  const out = [];
  for (let n = rs.first; n; n = nextInTree(n, root)) {
    if (n[S].type === ELEMENT_NODE && match(n, ctx)) {
      out.push(n);
      if (first) break;
    }
  }
  return out;
}

// --- jsdom 31's selectorText -----------------------------------------------------
// (black box, 31.0.1; #269 part F3a): a style rule's selector serialized
// from its parse, as CSSOM's serialize a selector: names as identifiers (escaped where needed: .\31 a,
// #\#), strings in double quotes, pseudo names in lowercase and the
// legacy pseudo-elements with two colons (:before is ::before), a default
// * left out (*.a is .a, *|a is a), an+b in its short form (odd is 2n+1,
// 1n+0 is n), combinators between spaces and list items after ", ".

const serializeList31 = (list) => list.map(serializeComplex).join(', ');

function serializeComplex({ parts, combinators, relative }) {
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    // (a relative selector's leading combinator: none for a descendant)
    const c = relative ? combinators[i] : combinators[i - 1];
    if (c === ' ') out += i > 0 ? ' ' : '';
    else if (c !== undefined) out += i > 0 ? ` ${c} ` : `${c} `;
    out += serializeCompound(parts[i]);
  }
  return out;
}

function serializeCompound({ type, tests, named }) {
  const noNamespace = tests.length > 0 && tests[0].kind === 'noNamespace';
  const rest = noNamespace ? tests.slice(1) : tests;
  const universal = type === '*' && !named;
  const name = universal ? '*' : type !== null && serializeName31(type);
  let out = '';
  if (noNamespace) out = `|${name}`;
  else if (type !== null && (!universal || rest.length === 0)) out = name;
  for (const t of rest) out += serializeTest(t);
  return out;
}

function serializeTest(t) {
  switch (t.kind) {
    case 'id':
      return `#${serializeName31(t.value)}`;
    case 'class':
      return `.${serializeName31(t.value)}`;
    case 'attr': {
      const ns = t.ns === '*' ? '*|' : '';
      if (t.op === null) return `[${ns}${serializeName31(t.name)}]`;
      const value = t.quoted ? serializeString31(t.value) : serializeName31(t.value);
      return `[${ns}${serializeName31(t.name)}${t.op}${value}${t.flag === null ? '' : ` ${t.flag}`}]`;
    }
    case 'never':
    case 'slotted':
      return `::${serializeName31(t.element)}${elementArgument(t)}`;
    default:
      return t.nesting ? '&' : `:${t.name}${pseudoArgument(t)}`;
  }
}

function elementArgument(t) {
  if (t.arg === null || t.arg === undefined) return '';
  if (t.element === 'slotted') return `(${serializeCompound(t.arg)})`;
  return `(${t.arg.map((name) => (name === null ? '*' : serializeName31(name))).join(' ')})`;
}

function pseudoArgument({ name, arg }) {
  if (arg === undefined) return '';
  if (name.startsWith('nth-')) {
    const of = arg.of ? ` of ${serializeList31(arg.of)}` : '';
    return `(${anPlusB(arg.a, arg.b)}${of})`;
  }
  switch (name) {
    case 'lang':
      return `(${arg.map(langRange).join(', ')})`;
    case 'heading':
      // (six significant digits, as jsdom 31 writes numbers: 1234570,
      // 1.23457e+23; #346 review)
      return `(${arg.map(level31).join(', ')})`;
    case 'active-view-transition-type':
      return `(${arg.map(serializeName31).join(', ')})`;
    case 'dir':
    case 'state':
      return `(${serializeName31(arg)})`;
    case 'is':
    case 'where':
      // (items kept as text need not read back as the list did, :is(1x\ , b)
      // as :is(1x\, b): the rule is matched by its text as written)
      if (arg.order31 !== undefined) lossy31 = true;
      // (the text to match by, exact31: the items read only, as the items
      // kept as text match nothing: @scope (:is(1x\ , .a)) matches .a;
      // #348 review)
      if (arg.order31 !== undefined && !exact31)
        return `(${arg.order31.map((item) => (typeof item === 'string' ? item : serializeComplex(item))).join(', ')})`;
      return `(${serializeList31(arg)})`;
    default:
      return `(${serializeList31(arg)})`;
  }
}

// (an exponent, 1.23457e+23, is no level when read back: the rule's
// selector is then compiled from its text as written, lossyTexts31)
function level31(n) {
  // (exact31: every digit, a text to match by that reads back)
  if (exact31) return BigInt(n).toString();
  const text = String(Number(n.toPrecision(6)));
  if (text.includes('e')) lossy31 = true;
  return text;
}
let lossy31 = false;
let exact31 = false;
// Selectors ruleSelector31 wrote that do not read back as they were.
const lossyTexts31 = new Set();
// The text a rule's selector is matched by in jsdom 31 (cascade.js
// addRule): its serialization, or where that does not read back, the
// text it was made from (undefined: the serialization).
export const matchText31 = (written, text) => (lossyTexts31.has(text) ? written : undefined);
const langRange = ({ ident, string }) => (ident === undefined ? serializeString31(string) : serializeName31(ident));

// (CSS Syntax 3's serialize <an+b>)
function anPlusB(a, b) {
  if (a === 0) return String(b);
  let n = `${a}n`;
  if (a === 1) n = 'n';
  else if (a === -1) n = '-n';
  if (b === 0) return n;
  return b > 0 ? `${n}+${b}` : `${n}${b}`;
}
