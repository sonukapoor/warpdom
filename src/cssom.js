// The CSS object model: style sheets from <style> elements and the
// CSSStyleSheet constructor, their rules (style, @media, @supports, @import,
// @font-face, @keyframes, @layer, @page with margin rules, @namespace),
// insertRule/deleteRule, MediaList, StyleSheetList and document.styleSheets.
//
// Values are kept as written: unlike jsdom 30 they are not normalized
// (jsdom serializes `margin: 0` as `0px`).
import {
  S,
  state,
  domError,
  cssomChanges,
  ruleListsChanged,
  ELEMENT_NODE,
  DOCUMENT_NODE,
  TEXT_NODE,
  HTML_NS,
  nextInTree,
  rootOf,
  connected,
  PlatformURL as URL,
} from './internal.js';
import {
  declarationBlock,
  serializeDeclarations,
  escapeIdentifier,
  protosMode,
  nestedBlocks,
  isLegacyMode,
  supportsRuleMatches,
  supportsDeclarationOf,
  replayDeclarations,
  parsedPlain,
  positionTryBlock,
  declaredColor31,
  declaredOne,
} from './css.js';
import { registrations31 } from './property31.js';
import { alias31 } from './css31.js';
import { parseBlockContents31 } from './parse31.js';
import {
  familyNames,
  serializeFamilies,
  fontFeatureValues,
  fontFeatureValuesText,
  fontPaletteValues,
  fontPaletteValuesText,
  dashedName,
  emptyPrelude,
  viewTransition,
  viewTransitionText,
  propertyRule,
  propertyRuleText,
  functionPrelude31,
  functionPreludeText31,
  functionParameters31,
} from './rules31.js';
import { cssomDeclaration, cssomEntries, blockEntries, simpleText, withoutComments } from './cssom-declaration.js';
import { liveList, iterate } from './collections.js';
import { documentBaseURL, fallbackBaseURL } from './base-url.js';
import { readEscapes, trimUnescaped, urlNamesRead, urlTokenEnd } from './css-values.js';
import { compileRuleSelector, matchText31, ruleSelector31, scopeSelector31, supportsSelector31 } from './selectors.js';
import { addAttributeStep } from './attributes.js';
import { ruleSelector28 } from './selector28.js';
import { nestedSelector30 } from './selector30.js';
import {
  serializeMedium31,
  mediumMatches31,
  viewportMatches31,
  parseSupports31,
  serializeSupports31,
  supportsHold31,
  blankComments,
} from './conditions31.js';

// WebIDL: an operation called with fewer arguments than it requires throws.
function required(count, n, iface, method) {
  if (count < n)
    throw new TypeError(
      `Failed to execute '${method}' on '${iface}': ${n} argument${n > 1 ? 's' : ''} required, but only ${count} present.`,
    );
}

// --- parsing ---------------------------------------------------------------------

// Index after a comment, string or escape starting at i, or after an
// unquoted url() whose "(" is at i (the caller has read the url name), or
// i if none starts there. (An escape: a\"b{} is one rule, not a string
// running to the end; #348 review.)
// (escapedName: jsdom 31's, url's name may have escapes, u\72l(; #358)
function skipToken(text, i, escapedName = false) {
  if (text[i] === '\\') return Math.min(i + 2, text.length);
  if (text[i] === '/' && text[i + 1] === '*') {
    const end = text.indexOf('*/', i + 2);
    return end < 0 ? text.length : end + 2;
  }
  const c = text[i];
  if (c === '(') {
    const end = urlTokenEnd(text, i, escapedName);
    if (end !== -1) {
      // (a quote in it may be one never closed: sheetRules)
      for (let j = i + 1; j < end && !stringRanOut; j++) if (text[j] === '"' || text[j] === "'") stringRanOut = true;
      return end;
    }
  }
  if (c === '"' || c === "'") {
    let j = i + 1;
    while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
    if (j >= text.length) stringRanOut = true;
    return j + 1;
  }
  return i;
}
// (set when a string runs to the end of the text, or an unquoted url()
// has a quote: sheetRules)
let stringRanOut = false;

// The index of the first `{` or `;` at depth 0 from i (or the end).
// matched: closers matched by kind, as jsdom 29 and later read them
// (preludeEnd31; #375). semicolon: false where a ; does not end the
// prelude, as for a style rule (CSS Syntax: only { ends a qualified
// rule's prelude; #381).
function preludeEnd(text, i, escapedName = false, matched = false, semicolon = true) {
  if (escapedName || matched) return preludeEnd31(text, i, escapedName, semicolon);
  let depth = 0;
  while (i < text.length) {
    const next = skipToken(text, i, escapedName);
    if (next !== i) {
      i = next;
      continue;
    }
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    else if (depth === 0 && (c === '{' || (c === ';' && semicolon))) return i;
    else if (depth === 0 && c === ';') {
      // (the run of ;s, spaces and comments after it read once: #435 review)
      const next = separatorsEnd(text, i + 1);
      if (text[next] === '@') return i;
      i = next;
      continue;
    }
    i++;
  }
  return text.length;
}

// The end of the ;s, whitespace and comments from i (the text's end for a
// comment left open). In jsdom 20 to 28 (preludeEnd's own loop), a ; then
// an at-rule ends a style rule's prelude, and the at-rule is read (;
// @media print {} and p ; @media print {} have the @media rule; black box
// 20.0.3 to 28.1.0, #389 review), comments between them skipped too (p ;
// /* c */ @media print {}; #427).
function separatorsEnd(text, i) {
  while (i < text.length) {
    if (text[i] === ';' || /\s/.test(text[i])) i++;
    else if (text[i] === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return text.length;
      i = end + 2;
    } else break;
  }
  return i;
}

// preludeEnd as jsdom 29 and later read a prelude (black box, 29.1.1 to
// 31.0.1; #366, #375): a ( [ or { is closed only by its own closer (CSS
// Syntax), another closer is a token, so x(] { } q {} leaves the ( open to
// the end and no rule is read. waiting: the closers of the blocks open,
// innermost last. escapedName: jsdom 31's url names (skipToken).
function preludeEnd31(text, i, escapedName = true, semicolon = true) {
  let waiting = null;
  let closer = 0; // the char code of the closer waited for (0: none)
  for (; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // (skipToken only where an escape, comment, url( or string can start)
    if (c === 92 || c === 47 || c === 40 || c === 34 || c === 39) {
      const next = skipToken(text, i, escapedName);
      if (next !== i) {
        i = next - 1;
        continue;
      }
    }
    if (c === 40 || c === 91 || (c === 123 && closer !== 0)) {
      if (closer !== 0) (waiting ??= []).push(closer);
      // (the closer of ( [ {: ) ] })
      closer = c === 40 ? 41 : c + 2;
    } else if (c === closer) closer = waiting?.pop() ?? 0;
    else if (closer === 0 && (c === 123 || (c === 59 && semicolon))) return i;
  }
  return text.length;
}

// The index of the `}` closing the block opened at `open` (or the end).
// nested (jsdom 29 and later, nestedBlocks): blocks are matched by kind,
// so a } inside a ( or [ block closes nothing (.x { --v: (a } .y {} is
// one rule), and a closer of another kind is a token ((a ] stays open).
// Char codes, and skipToken only where a comment, string or url() can
// start.
function blockEnd(text, open, nested = false, escapedName = false) {
  let depth = 0;
  const outer = nested ? [] : null; // (nested) the closers waited for
  let closer = 0;
  for (let i = open; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 47 || c === 40 || c === 34 || c === 39 || c === 92) {
      const next = skipToken(text, i, escapedName);
      if (next !== i) {
        i = next - 1;
        continue;
      }
    }
    if (!nested) {
      if (c === 123) depth++;
      else if (c === 125 && --depth === 0) return i;
    } else if (c === 123 || c === 40 || c === 91) {
      outer.push(closer);
      // (the closer of { ( [: } ) ])
      if (c === 40) closer = 41;
      else closer = c + 2;
    } else if (c === closer) {
      closer = outer.pop();
      if (outer.length === 0) return i;
    } else if (c === 92) i++;
  }
  return text.length;
}

// The } that ends the declaration block opened at open as cssom (jsdom 20
// to 26) reads it (legacyBreak): the first one outside strings, comments,
// url() and a value's parentheses; a { is text there. Outside strings a
// \ escapes nothing to cssom (.a { b: c\} } ends at c\}, \" opens a
// string; #435 review). The text's length
// when there is none, -1 when a string is left open (cssom then fails).
function legacyBlockEnd(text, open) {
  let parens = 0;
  let value = false; // (after the declaration's colon)
  for (let i = open + 1; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34 || c === 39) {
      i = legacyStringEnd(text, i);
      if (i === -1) return -1;
    } else if (c === 47 && text.charCodeAt(i + 1) === 42) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return text.length;
      i = end + 1;
    } else if (c === 40) {
      const end = urlTokenEnd(text, i);
      if (end !== -1) i = end - 1;
      else if (value) parens++;
    } else if (c === 41) {
      if (parens > 0) parens--;
    } else if (parens === 0) {
      if (c === 125) return i;
      if (c === 58) value = true;
      else if (c === 59) value = false;
    }
  }
  return text.length;
}
// The index of a string's closing quote in cssom (jsdom 20 to 26): a
// newline does not end it, a backslash escapes the next character. -1
// when it is left open.
function legacyStringEnd(text, i) {
  const quote = text[i];
  for (let k = i + 1; k < text.length; k++) {
    if (text[k] === '\\') k++;
    else if (text[k] === quote) return k;
  }
  return -1;
}

// Text without its comments; comment markers in strings are kept.
// replacement: what a comment becomes (' ' where it separates tokens).
function stripComments(text, replacement = '') {
  if (!text.includes('/*')) return text;
  // Text up to each comment is copied at once (from: where it starts).
  let out = '';
  let from = 0;
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c !== '/' && c !== '(' && c !== '"' && c !== "'") {
      i++;
      continue;
    }
    const next = skipToken(text, i);
    if (next === i) i++;
    else {
      if (c === '/') {
        out += text.slice(from, i) + replacement;
        from = next;
      }
      i = next;
    }
  }
  return out + text.slice(from);
}

// An at-rule prelude without its comments, as jsdom 31 reads it: a comment
// ends a token, so one after an identifier is a space where what follows
// would continue it (print/**/and is print and, and/**/(color) is and
// (color), no function); elsewhere it is nothing (a/**/.b is a.b,
// 1/**/px is 1px). Black box, 31.0.1 (#358).
function preludeWithoutComments31(text) {
  if (!text.includes('/*')) return text;
  let out = '';
  let from = 0;
  // (the identifier characters at the end of out start at run; each piece
  // is read once, so a long run of comments or of digits joined by
  // comments is linear; #363 review)
  let run = 0;
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c !== '/' && c !== '(' && c !== '"' && c !== "'" && c !== '\\') {
      i++;
      continue;
    }
    let next = c === '\\' ? i + 2 : skipToken(text, i, true);
    if (next === i) {
      i++;
      continue;
    }
    if (c === '/') {
      // (a run of comments read at once)
      while (text.startsWith('/*', next)) next = skipToken(text, next, true);
      const piece = text.slice(from, i);
      let j = piece.length;
      while (j > 0 && IDENT_CHAR.test(piece[j - 1])) j--;
      if (j > 0) run = out.length + j;
      out += piece;
      from = next;
      if (endsWithIdent(out, run) && continuesToken(text[next])) {
        out += ' ';
        run = out.length;
      }
    }
    i = next;
  }
  return out + text.slice(from);
}

// Whether text, whose identifier characters at its end start at run, ends
// with an identifier (not a number or dimension).
function endsWithIdent(text, run) {
  if (run === text.length) return false;
  if (run > 0 && text[run - 1] === '\\') return true;
  return !/^[+-]?\.?[0-9]/.test(text.slice(run, run + 3));
}

// Whether c, after a comment, would join the token before it.
function continuesToken(c) {
  return c !== undefined && (c === '(' || c === '\\' || IDENT_CHAR.test(c));
}

const IDENT_CHAR = /[\w\-\u0080-\uffff]/;
// (an escape: hex digits and the one whitespace that ends them, \61 b is
// ab, or one other character, #363 review, but no line break, #367
// review. Each run of escapes has one reading, all the hex digits up to
// six, so a match that fails does not backtrack through shorter ones;
// #365 review)
const ESCAPE31 = String.raw`\\(?:(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))(?:\r\n|[ \t\n\r\f])?|[^0-9a-fA-F\n\r\f])`;
// (an identifier: not starting with a digit, -digit or a lone -)
const IDENT31 = String.raw`(?:--|-?(?:[A-Za-z_\u0080-\uffff]|${ESCAPE31}))(?:[\w\-\u0080-\uffff]|${ESCAPE31})*`;
const LAYER_NAME31 = new RegExp(String.raw`^${IDENT31}(?:\.${IDENT31})*$`);
const LAYER_PARTS31 = new RegExp(IDENT31, 'g');
// (case-sensitive: @layer INITIAL; is a layer, as in jsdom 31)
const LAYER_KEYWORD31 = /^(?:initial|inherit|unset|revert|revert-layer)$/;
// A layer name in a sheet, jsdom 31: identifiers joined by dots, each read
// and written as an identifier (\61 b is ab, a\2e b is a\.b); a part that
// is a CSS-wide keyword, or anything else, is no name (null; #358, #366).
function layerName31(text) {
  if (!LAYER_NAME31.test(text)) return null;
  const parts = text.match(LAYER_PARTS31).map(readEscapes);
  return parts.some((p) => LAYER_KEYWORD31.test(p)) ? null : parts.map(escapeIdentifier).join('.');
}
// (the parts of a list between the commas outside escapes: a\,b is one)
function commaParts31(text) {
  const parts = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === ',') {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}
// (a statement's names; an empty one is no rule)
function layerNames31(prelude) {
  const names = commaParts31(prelude).map((n) => layerName31(cssTrim(n)));
  return names.includes(null) ? null : names;
}

// Splits a list of rules into records: { selector, body } for style rules,
// { at, prelude, body } for at-rules (body null for statements). With
// `strict`, anything else is reported as { invalid: true } (insertRule's
// garbage after a rule).
// css31: jsdom 31's, where only CSS whitespace separates rules (a U+00A0
// starts a selector: " .t", #269 part F3a). cdo: whether <!-- and -->
// between rules are skipped, as in a sheet (jsdom 31's insertRule reads
// them as tokens: a rule's or what follows it; #269 part F3b).
// semicolonEnds: a ; ends a style rule's prelude too, as in a grouping
// rule's block in jsdom 31 (CSS Syntax's nested parsing: @media print {
// p ; a {} } has a {}). Elsewhere, and in every other version, the ; is
// part of the selector (p ;a {} is one rule, kept or dropped as its
// selector is; black box 20.0.3 to 31.0.1, #381).
// legacy: as jsdom 20 to 26's cssom reads a style rule's block, which
// ends at its first } (legacyBlockEnd).
export function parseRules(
  text,
  strict = false,
  nested = false,
  css31 = false,
  cdo = true,
  semicolonEnds = false,
  legacy = false,
) {
  const records = [];
  const space = css31 ? CSS_SPACE : /[\s]/;
  let i = 0;
  while (i < text.length) {
    while (i < text.length && space.test(text[i])) i++;
    if (text.startsWith('/*', i)) {
      i = skipToken(text, i);
      continue;
    }
    if (cdo && text.startsWith('<!--', i)) {
      i += 4;
      continue;
    }
    if (cdo && text.startsWith('-->', i)) {
      i += 3;
      continue;
    }
    if (i >= text.length) break;
    if (text[i] === '}' || (text[i] === ';' && semicolonEnds)) {
      if (strict) records.push({ invalid: true });
      i++;
      continue;
    }
    const end = preludeEnd(text, i, css31, nested, text[i] === '@' || semicolonEnds);
    const raw = text.slice(i, end);
    const prelude = css31 ? cssTrim(stripComments(raw)) : stripComments(raw).trim();
    let body = null;
    if (text[end] === '{') {
      let close;
      if (legacy && text[i] !== '@') {
        close = legacyBlockEnd(text, end);
        if (close === -1) close = text.length;
      } else close = blockEnd(text, end, nested, css31);
      body = text.slice(end + 1, close);
      i = close + 1;
    } else {
      i = end + 1;
    }
    if (prelude[0] === '@') {
      // (jsdom 31 reads the at-keyword's escapes: @\6d edia is @media;
      // #353 review)
      // (jsdom 31: the at-keyword read from the text as written, where a
      // comment ends it, @med/**/ia is no @media and @media/**/print is
      // @media; #353 review)
      const m = (css31 ? RAW_AT : /^@([\w-]+)/).exec(css31 ? raw : prelude);
      let at = null;
      if (m !== null) at = css31 ? atName(m) : m[1].toLowerCase();
      // (raw: the prelude with its comments, which separate font family
      // names; rules31.js)
      // (CSS whitespace only in the 31 profile: U+00A0 is a token there,
      // @supports (color: red)\u00A0 { } is dropped; #353 review)
      let rest = '';
      if (m !== null)
        rest = css31 ? cssTrim(preludeWithoutComments31(raw.slice(m[0].length))) : prelude.slice(m[0].length).trim();
      if (m) records.push({ at, prelude: rest, body, raw });
      else if (strict) records.push({ invalid: true });
    } else if (body !== null && prelude !== '') {
      records.push({ selector: prelude, body, raw });
    } else if (strict && (prelude !== '' || (css31 && body !== null))) {
      // (jsdom 31: a block with no prelude is a rule it cannot read, {})
      records.push({ invalid: true });
    }
  }
  return records;
}

// A layer prelude's names as jsdom 27.1 to 30 read them (black box,
// 27.4.0 to 30.1.2; #366), or null when the rule is dropped: names of
// dotted identifiers, comma-separated (@layer a b; and @layer 1a; are no
// rule). 27.1 and 28 (@acemir/cssom): comments gone first (a/**/b is
// ab), ASCII names, an empty item drops the rule. 29 and 30 (jsdom's own
// CSSOM): a comment after the first name drops it (raw: the rule's text),
// names may have non-ASCII characters and start with --, empty items are
// left out (@layer a,,b; is a, b).
// The at-rules whose prelude keeps its comments in jsdom 29 and 30 (true),
// or has them as spaces (false).
const COMMENTS_KEPT30 = {
  __proto__: null,
  page: true,
  'counter-style': true,
  media: true,
  supports: true,
  container: true,
  keyframes: true,
  '-webkit-keyframes': true,
  '-moz-keyframes': true,
  scope: false,
};
// The at-rules jsdom 29 and 30 keep with an empty block when they have none.
const BLOCK_AT30 = new Set([
  'media',
  'supports',
  'container',
  'scope',
  'font-face',
  'page',
  'counter-style',
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
]);
const LEADING_COMMENTS = /^(?:[ \t\n\r\f]+|\/\*[\s\S]*?\*\/)*/;
const LAYER_NAME28 = /^-?[A-Za-z_][\w-]*(?:\.-?[A-Za-z_][\w-]*)*$/;
const LAYER_NAME30 =
  /^(?:--|-?[A-Za-z_\u0080-\uffff])[\w\u0080-\uffff-]*(?:\.(?:--|-?[A-Za-z_\u0080-\uffff])[\w\u0080-\uffff-]*)*$/;
function layerNamesBefore31(protos, prelude, raw) {
  const own = OWN_CSSOM.has(protos.CSSRule);
  if (own && raw?.includes('/*')) {
    // (comments before the first name are none of it: @layer /**/a;)
    const names = raw.slice(/^@[\w-]+/.exec(raw)[0].length).replace(LEADING_COMMENTS, '');
    if (names.includes('/*')) return null;
  }
  if (prelude === '') return [];
  const names = [];
  for (const item of prelude.split(',')) {
    const name = item.trim();
    if (name === '') {
      if (own) continue;
      return null;
    }
    if (!(own ? LAYER_NAME30 : LAYER_NAME28).test(name)) return null;
    names.push(name);
  }
  return names;
}

// The one rule in text (insertRule, appendRule), or null when there is
// none, more than one, or something else after it. jsdom 26 ignored what
// follows a rule (a{}; and a{} b{} inserted a), and so does its profile.
function parseOneRule(text, protos) {
  if (isLegacyMode(protosMode(protos))) return parseRules(text)[0] ?? null;
  const records = parseRules(text, true, nestedBlocks(protos), RULES31.has(protos.CSSRule));
  return records.length === 1 && !records[0].invalid ? records[0] : null;
}

// A selector list's syntax, checked loosely as jsdom 30 does: brackets and
// parentheses balanced, no compound starting with a digit, no empty
// selector in the list. Unknown pseudo-classes are accepted (the cascade
// skips selectors it cannot match).
export function validSelector(text) {
  const stack = [];
  let start = true; // at the start of a compound selector
  let empty = true; // the current complex selector has no content yet
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      i++;
      start = false;
      empty = false;
      continue;
    }
    if (c === '"' || c === "'") {
      if (stack.length === 0) return false;
      const next = skipToken(text, i);
      if (next > text.length || text[next - 1] !== c) return false;
      i = next - 1;
      continue;
    }
    if (c === '(' || c === '[') {
      stack.push(c === '(' ? ')' : ']');
      start = false;
      empty = false;
      continue;
    }
    if (c === ')' || c === ']') {
      if (stack.pop() !== c) return false;
      continue;
    }
    if (stack.length) continue;
    if (c === '{' || c === '}' || c === ';') return false;
    if (c === ',') {
      if (empty) return false;
      empty = true;
      start = true;
      continue;
    }
    if (/\s/.test(c) || c === '>' || c === '+' || c === '~') {
      start = true;
      continue;
    }
    if (start && /[0-9]/.test(c)) return false;
    start = false;
    empty = false;
  }
  return stack.length === 0 && !empty;
}

// @page selectors (CSS Paged Media 3): [ <ident>? <pseudo-page>* ]#,
// pseudo-pages lowercased. Null for an invalid one.
// css31: jsdom 31's, where only CSS whitespace is trimmed and a name may
// have any non-ASCII character, U+00A0 too (@page a\u00a0 is the page
// a\u00a0, :first\u00a0 no pseudo-page; #358).
function pageSelector(text, css31 = false) {
  const trim = css31 ? cssTrim : (t) => t.trim();
  const value = trim(String(text));
  if (value === '') return '';
  const parts = [];
  // (jsdom 31: a name and pseudo-classes with escapes read, the name
  // written as an identifier: \61 b is ab, x\  stays, a\,b is one name)
  for (const part of css31 ? commaParts31(value) : value.split(',')) {
    const m = (css31 ? PAGE_SELECTOR31 : PAGE_SELECTOR).exec(trim(part));
    if (!m || trim(part) === '') return null;
    // (jsdom 31: each pseudo-class read on its own, so :first\:left is
    // one unknown pseudo-class, not :first:left)
    const pseudos = css31
      ? (m[2].match(PAGE_PSEUDO31) ?? []).map((p) => readEscapes(p.slice(1)).toLowerCase())
      : m[2].toLowerCase().split(':').slice(1);
    if (!pseudos.every((p) => p === 'left' || p === 'right' || p === 'first' || p === 'blank')) return null;
    const name = css31 && m[1] !== undefined ? escapeIdentifier(readEscapes(m[1])) : (m[1] ?? '');
    parts.push(name + pseudos.map((p) => `:${p}`).join(''));
  }
  return parts.join(', ');
}
const COUNTER_NAME = /^-?[A-Za-z_][\w-]*$/;
const COUNTER_NAME31 = /^-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*$/;
const PAGE_SELECTOR = /^(-?[A-Za-z_][\w-]*)?((?::[A-Za-z]+)*)$/;
const PAGE_SELECTOR31 = new RegExp(String.raw`^(${IDENT31})?((?::${IDENT31})*)$`);
const PAGE_PSEUDO31 = new RegExp(String.raw`:${IDENT31}`, 'g');

// CSSOM's serialize a string: in double quotes, with ", \ and control
// characters escaped.
function serializeString(value) {
  let out = '"';
  for (const ch of value) {
    const c = ch.codePointAt(0);
    if (c === 0) out += '�';
    else if ((c >= 1 && c <= 0x1f) || c === 0x7f) out += `\\${c.toString(16)} `;
    else if (ch === '"' || ch === '\\') out += `\\${ch}`;
    else out += ch;
  }
  return `${out}"`;
}

// --- media queries ------------------------------------------------------------------
// Media Queries 4, normalized as jsdom 30 does: lowercased, whitespace
// collapsed, an invalid query is "not all".

const MQ_RESERVED = new Set(['only', 'not', 'and', 'or', 'layer']);

// Top-level tokens of a media query: idents, and parenthesized groups or
// functions (general enclosed, valid whatever their content). Null when
// something else appears.
function mediaTokens(query) {
  const tokens = [];
  let i = 0;
  while (i < query.length) {
    const c = query[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const ident = /^-?[a-z_][\w-]*/.exec(query.slice(i));
    if (c === '(' || (ident && query[i + ident[0].length] === '(')) {
      let depth = 0;
      let j = c === '(' ? i : i + ident[0].length;
      for (; j < query.length; j++) {
        const next = skipToken(query, j);
        if (next !== j) {
          j = next - 1;
          continue;
        }
        if (query[j] === '(') depth++;
        else if (query[j] === ')' && --depth === 0) break;
      }
      if (depth !== 0) return null;
      tokens.push({ group: true });
      i = j + 1;
      continue;
    }
    if (!ident) return null;
    tokens.push({ ident: ident[0] });
    i += ident[0].length;
  }
  return tokens;
}

function validMediaQuery(query) {
  const tokens = mediaTokens(query);
  if (!tokens || tokens.length === 0) return false;
  let i = 0;
  const is = (word) => tokens[i]?.ident === word;
  // <media-condition>: not <in-parens> | <in-parens> [ and | or <in-parens> ]*
  const condition = (allowOr) => {
    if (is('not')) {
      i++;
      if (!tokens[i]?.group) return false;
      i++;
      return true;
    }
    if (!tokens[i]?.group) return false;
    i++;
    let op = null;
    while (i < tokens.length && (is('and') || (allowOr && is('or')))) {
      if (op !== null && tokens[i].ident !== op) return false;
      op = tokens[i].ident;
      i++;
      if (!tokens[i]?.group) return false;
      i++;
    }
    return true;
  };
  if (tokens[0].group || (is('not') && tokens[1]?.group)) return condition(true) && i === tokens.length;
  if (is('not') || is('only')) i++;
  const type = tokens[i]?.ident;
  if (type === undefined || MQ_RESERVED.has(type)) return false;
  i++;
  if (i === tokens.length) return true;
  if (!is('and')) return false;
  i++;
  return condition(false) && i === tokens.length;
}

// A query as jsdom 29 and 30 read it (black box 29.1.1, 30.1.3, #394):
// identifiers and parenthesized groups only (a function, number, string
// or other token at the top level makes it invalid). One that starts with
// a group, or with not and a group, takes anything after it; otherwise an
// optional not or only, a media type (any identifier but not; only only
// alone), then nothing, a group, or and with something after it.
function validMediaQuery30(query) {
  const tokens = mediaTokens30(query);
  if (tokens === null || tokens.length === 0) return false;
  const ident = (i) => (tokens[i] === GROUP ? null : tokens[i]);
  if (tokens[0] === GROUP || (ident(0) === 'not' && tokens[1] === GROUP)) return true;
  let i = 0;
  const prefixed = (ident(0) === 'not' || ident(0) === 'only') && tokens.length > 1;
  if (prefixed) i++;
  const type = ident(i);
  if (type === null || type === 'not' || (!prefixed && type === 'only')) return false;
  i++;
  if (i === tokens.length || tokens[i] === GROUP) return true;
  return ident(i) === 'and' && tokens.length > i + 1;
}

const GROUP = {};
const IDENT30 =
  /(?:--|-?(?:[a-z_\u0080-\uffff]|\\[0-9a-f]{1,6}[ \t\n]?|\\[^\n0-9a-f]))(?:[\w\u0080-\uffff-]|\\[0-9a-f]{1,6}[ \t\n]?|\\[^\n0-9a-f])*/y;
// The top-level tokens of a query (idents, GROUP for a group), or null.
function mediaTokens30(query) {
  const tokens = [];
  for (let i = 0; i < query.length;) {
    const c = query[i];
    if (c === ' ' || c === '\t' || c === '\n') {
      i++;
      continue;
    }
    // (a ; ends what is read, and the text stays as written: print; and
    // x;y are kept)
    if (c === ';') break;
    if (c === '(') {
      const end = groupEnd(query, i);
      if (end < 0 || !validGroup30(query.slice(i + 1, end))) return null;
      tokens.push(GROUP);
      i = end + 1;
      continue;
    }
    IDENT30.lastIndex = i;
    const m = IDENT30.exec(query);
    if (m === null || query[i + m[0].length] === '(') return null;
    tokens.push(m[0]);
    i += m[0].length;
  }
  return tokens;
}

// A group's content: identifiers, numbers, functions, groups and : < > =
// (not one starting with a function; no string, hash, url token, / ! ; [ {).
const GROUP_TOKEN30 =
  /(?:[ \t\n]+|[:<>=]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|(?:--|-?(?:[a-z_\u0080-\uffff]|\\[^\n]))(?:[\w\u0080-\uffff-]|\\[^\n])*)?)/y;
const URL_QUOTE = /\(\s*["']/y;
function validGroup30(content) {
  // (one pass, the groups opened kept on a stack: deep nesting takes no
  // call stack; first: no token yet in that group; #395 review)
  const first = [true];
  for (let i = 0; i < content.length;) {
    const c = content[i];
    if (c === '(') {
      first[first.length - 1] = false;
      first.push(true);
      i++;
      continue;
    }
    if (c === ')') {
      if (first.length === 1) return false;
      first.pop();
      i++;
      continue;
    }
    IDENT30.lastIndex = i;
    const ident = IDENT30.exec(content);
    if (ident !== null) {
      const after = i + ident[0].length;
      if (content[after] === '(') {
        // (a function: not first; url( with an unquoted argument is a url
        // token, not one)
        if (first[first.length - 1]) return false;
        URL_QUOTE.lastIndex = after;
        if (ident[0] === 'url' && !URL_QUOTE.test(content)) return false;
        const end = groupEnd(content, after);
        if (end < 0) return false;
        i = end + 1;
      } else i = after;
      first[first.length - 1] = false;
      continue;
    }
    GROUP_TOKEN30.lastIndex = i;
    const m = GROUP_TOKEN30.exec(content);
    if (m === null) return false;
    if (!/^[ \t\n]/.test(m[0])) first[first.length - 1] = false;
    i += m[0].length;
  }
  return first.length === 1;
}

// Queries compare equal when they differ only in whitespace around
// parentheses and colons (jsdom keeps (min-width:480px) as written).
const mediumKey = (query) => query.replace(/\s*([:()])\s*/g, '$1');
// (jsdom 29 and 30 compare them with comments as spaces: print/**/ is
// print, (/**/color) is ( color ); #373 review)
const mediumKey30 = (query) => mediumKey(stripComments(query, ' ').trim().replace(/\s+/g, ' '));
const same = (query) => query;

// own30: jsdom 29 and 30's, where a ( or [ closed by the other closer is
// not all ((a]); black box 29.1.1, 30.1.3, #372).
function normalizeMedium(text, own30 = false) {
  const query = String(text).trim().replace(/\s+/g, ' ').toLowerCase();
  if (own30 && closerMismatched(query)) return 'not all';
  // (jsdom 29 and 30: one with comments is read with them as spaces and
  // written with them, print/**/ is print/**/ and matches nothing,
  // foo/**/bar is not all; #366)
  const valid = own30 ? validMediaQuery30 : validMediaQuery;
  if (query.includes('/*')) return valid(stripComments(query, ' ').trim().replace(/\s+/g, ' ')) ? query : 'not all';
  return valid(query) ? query : 'not all';
}

// Whether a ( or [ in the text is closed by the other closer (strings and
// escapes skipped).
function closerMismatched(text) {
  const open = [];
  for (let i = 0; i < text.length; i++) {
    const next = skipToken(text, i);
    if (next !== i) {
      i = next - 1;
      continue;
    }
    const c = text[i];
    if (c === '(' || c === '[') open.push(c === '(' ? ')' : ']');
    else if ((c === ')' || c === ']') && open.length > 0 && open.pop() !== c) return true;
  }
  return false;
}

// The queries of a media query list (commas outside parentheses; every
// comma in jsdom 29 and 30, every: (a, b) is two queries, #394).
function splitMedia(text, every = false) {
  if (every) return text.split(',');
  const parts = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < text.length; i++) {
    const next = skipToken(text, i);
    if (next !== i) {
      i = next - 1;
      continue;
    }
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')' && depth > 0) depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

// --- rules ----------------------------------------------------------------------

export const RULE_TYPES = {
  STYLE_RULE: 1,
  CHARSET_RULE: 2,
  IMPORT_RULE: 3,
  MEDIA_RULE: 4,
  FONT_FACE_RULE: 5,
  PAGE_RULE: 6,
  MARGIN_RULE: 9,
  NAMESPACE_RULE: 10,
  KEYFRAMES_RULE: 7,
  KEYFRAME_RULE: 8,
  COUNTER_STYLE_RULE: 11,
  SUPPORTS_RULE: 12,
  FONT_FEATURE_VALUES_RULE: 14,
};

const KEYFRAMES = new Set(['keyframes', '-webkit-keyframes', '-moz-keyframes', '-o-keyframes']);
const DROPPED_KEYFRAMES = new Set(['-moz-keyframes', '-o-keyframes']);
const MARGINS = new Set([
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
]);

const COUNTER_DESCRIPTORS = [
  'system',
  'symbols',
  'additive-symbols',
  'negative',
  'prefix',
  'suffix',
  'range',
  'pad',
  'speak-as',
  'fallback',
];

// The CSSRule prototypes of windows whose profile has the cssom/rrweb-cssom
// shape (jsdom before 27.1.0; CSSOM_SHAPE below), where parentRule,
// parentStyleSheet, cssRules and conditionText are data properties of the
// rule interfaces' prototypes and each rule has its own, as in jsdom.
const LEGACY_RULES = new WeakSet();
const legacyRules = (protos) => LEGACY_RULES.has(protos.CSSRule);
// The jsdom version of a profile before 27.1 (legacyBreak).
const LEGACY_JSDOM = new WeakMap();

// Where the CSS parser of jsdom 20 to 26 (cssom) fails on a sheet's or a
// rule's text, as the index of its unexpected } (the text's length for a
// string left open), or -1 (black box, 20.0.3 to 26.1.0). It fails on CSS
// Nesting: a { is text in a declaration block, which ends at its first }
// (legacyBlockEnd), so the } that closes the outer rule has nothing to
// close (.a { .b { } }, .a { --x: { a } }). Also on a } with nothing open
// (.a { } }, a } in a selector) and the } of a { with no prelude ({ }),
// and on a string left open. Group rules
// hold rules: @media, @supports, @-moz-document, @host and keyframes in
// all of them, @container and @starting-style from 24, @layer in 26;
// other at-rules' blocks are declaration blocks (@scope, @document,
// @page with margin rules: @page { @top-left { } }). jsdom then leaves the
// sheet out ("Could not parse CSS stylesheet"), and insertRule() throws
// cssom's Error. So does a comment left open, anywhere outside a string
// (url() included: .a { b: url(/* x) }; #427). The index returned is the
// } cssom cannot place, or the quote or / of the first string or comment
// left open (legacyOpen), whichever comes first.
const LEGACY_GROUPS = new Set(['media', 'supports', '-moz-document', 'host']);
const LEGACY_KEYFRAMES = /^(?:-[a-z]+-)?keyframes$/;
function legacyBreak(text, jsdom) {
  // (the open blocks, innermost last: true for keyframes, false a group)
  const open = [];
  let prelude = 0; // where the current prelude starts
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34 || c === 39) {
      i = legacyStringEnd(text, i);
      if (i === -1) return legacyOpen(text);
    } else if (c === 47 && text.charCodeAt(i + 1) === 42) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return legacyFirst(text, i);
      i = end + 1;
    } else if (c === 125) {
      if (open.length === 0) return legacyFirst(text, i);
      open.pop();
      prelude = i + 1;
    } else if (c === 123) {
      // (no prelude: the block is text, and its } closes nothing)
      let head = nonSpace(text, prelude, i);
      prelude = i + 1;
      if (head === i) continue;
      // (a ; is part of a selector, p; {}, but an at-rule after one is
      // read: p ; @media print {}; preludeEnd)
      // (searched in this prelude only, so a run of rules stays linear)
      let semicolon = i - 1;
      while (semicolon >= head && text.charCodeAt(semicolon) !== 59) semicolon--;
      if (semicolon >= head) {
        const after = nonSpace(text, semicolon + 1, i);
        if (text.charCodeAt(after) === 64) head = after;
      }
      const kind =
        text.charCodeAt(head) === 64 && open[open.length - 1] !== true ? legacyBlock(text, head + 1, jsdom) : 2;
      if (kind !== 2) open.push(kind === 1);
      else {
        // (a declaration block, to its })
        i = legacyBlockEnd(text, i);
        if (i === -1) return legacyOpen(text);
        prelude = i + 1;
      }
    }
  }
  // (a comment the blocks' url()s hid, or left open in a block)
  return legacyOpen(text);
}
// The } at i, or the string or comment left open before it (legacyOpen).
function legacyFirst(text, i) {
  const open = legacyOpen(text);
  return open !== -1 && open < i ? open : i;
}
// The first index from i to end that is neither white space nor in a
// comment (or end): cssom skips both before a rule.
function nonSpace(text, i, end) {
  while (i < end) {
    const c = text.charCodeAt(i);
    if (c === 47 && text.charCodeAt(i + 1) === 42) {
      const close = text.indexOf('*/', i + 2);
      if (close < 0 || close + 2 > end) return end;
      i = close + 2;
    } else if (c === 32 || c === 10 || c === 9 || c === 13 || c === 12) i++;
    else break;
  }
  return i;
}
// The kind of block an at-rule whose name starts at i has in cssom: 0 a
// group, 1 keyframes, 2 declarations.
function legacyBlock(text, i, jsdom) {
  let end = i;
  while (end < text.length && /[\w-]/.test(text[end])) end++;
  const name = text.slice(i, end).toLowerCase();
  if (LEGACY_KEYFRAMES.test(name)) return 1;
  if (
    LEGACY_GROUPS.has(name) ||
    (jsdom >= 24 && (name === 'container' || name === 'starting-style')) ||
    (jsdom >= 26 && name === 'layer')
  )
    return 0;
  return 2;
}
// cssom's error for the } at index i: Unexpected } (line 1, char 13).
// (i: the unexpected }, the quote of a string left open, or the / of a
// comment left open: Missing */ at the column after the *)
function legacyError(text, i) {
  const before = text.slice(0, i);
  const line = before.split('\n').length;
  const char = i - before.lastIndexOf('\n');
  if (text[i] === '/') return new Error(`Missing */ (line ${line}, char ${char + 2})`);
  const what = text[i] === '}' ? 'Unexpected }' : `Unmatched ${text[i]}`;
  return new Error(`${what} (line ${line}, char ${char})`);
}
// The quote of the first string or the / of the first comment cssom
// leaves open in text, or -1. Outside strings a \ escapes nothing to
// cssom: the quote or /* after it still opens (.a { b: url(\"x) }; #435
// review). (A /* with a */ after the last one closes
// every comment: then only strings are scanned for.)
function legacyOpen(text) {
  const last = text.lastIndexOf('/*');
  if ((last === -1 || text.includes('*/', last + 2)) && !text.includes('"') && !text.includes("'")) return -1;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34 || c === 39) {
      const end = legacyStringEnd(text, i);
      if (end === -1) return i;
      i = end;
    } else if (c === 47 && text.charCodeAt(i + 1) === 42) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return i;
      i = end + 1;
    }
  }
  return -1;
}
// Whether a profile's sheet with this text has no rules at all in jsdom
// (legacyBreak).
export function legacySheetFails(protos, text) {
  return LEGACY_RULES.has(protos.CSSRule) && legacyBreak(text, LEGACY_JSDOM.get(protos.CSSRule)) !== -1;
}
// The CSSRule prototypes of windows whose cssstyle drops a value that is
// an object (before 4.4: compat.cssomObjectValues false).
const OBJECTS_DROPPED = new WeakSet();
const objectValues = (protos) => !OBJECTS_DROPPED.has(protos.CSSRule);
// The CSSRule prototypes of windows whose profile has jsdom's own CSSOM
// (from jsdom 29; cssomShape null).
const OWN_CSSOM = new WeakSet();
// The CSSRule prototypes of windows whose profile has @acemir/cssom's shape
// (jsdom 27.1.0 to 28; ACEMIR_SHAPE below).
const ACEMIR_RULES = new WeakSet();
// The CSSRule prototypes of windows with jsdom 31's newer rules
// (rules31.js): @starting-style, @font-feature-values,
// @font-palette-values, @position-try, @view-transition.
const RULES31 = new WeakSet();
const CSS_SPACE = /[ \t\n\r\f]/;
// (only CSS whitespace: a U+00A0 stays, a type selector; and not an
// escaped one, x\  is the name x and a space, jsdom 31; #364 review)
const cssTrim = (text) => trimUnescaped(text);
const cssTrimEnd = (text) => text.replace(/[ \t\n\r\f]+$/, '');
const LEADING_SPACE = /^[ \t\n\r\f]*/;
// The rule interfaces whose prototypes have a cssRules data property there.
const OWN_RULE_LISTS = new Set(['CSSMediaRule', 'CSSSupportsRule', 'CSSContainerRule', 'CSSLayerBlockRule']);

function makeRule(protos, iface, sheet, parentRule, data) {
  const rule = Object.create(protos[iface]);
  rule[S] = { sheet, parentRule, protos, ...data };
  if (legacyRules(protos)) {
    // Own data properties, as jsdom's rules have (the prototypes' are null).
    rule.parentRule = parentRule;
    rule.parentStyleSheet = sheet;
    if (OWN_RULE_LISTS.has(iface)) rule.cssRules = cssRuleList(rule);
    if (iface === 'CSSSupportsRule') rule.conditionText = data.conditionText;
  } else if (iface === 'CSSKeyframesRule' && ACEMIR_RULES.has(protos.CSSRule)) {
    // jsdom 27.1.0 to 28 (black box 27.4.0, 28.1.0): name and cssRules are
    // the rule's own data properties, length its own getter of
    // this.cssRules.length (indexKeyframes: the indices too); the
    // prototype has none of them.
    Object.defineProperties(rule, {
      name: { value: data.name, writable: true, enumerable: true, configurable: true },
      cssRules: { value: cssRuleList(rule), writable: true, enumerable: true, configurable: true },
      length: { get: keyframesLength, configurable: true },
    });
  }
  return rule;
}

const isA = (rule, iface) => Object.getPrototypeOf(rule) === rule[S].protos[iface];
const isImport = (rule) => isA(rule, 'CSSImportRule');
const isNamespace = (rule) => isA(rule, 'CSSNamespaceRule');
const isLayerStatement = (rule) => isA(rule, 'CSSLayerStatementRule');

// A list of rules. At the top level of a sheet @import rules must come
// first, then @namespace rules; inside other rules both are dropped (CSS
// Cascade 5, CSS Namespaces 3).
// jsdom 31 (black box, 31.0.1): a style sheet whose blocks ((, [ and {)
// nest more than 128 deep has no rules ("Could not parse CSS
// stylesheet"); a rule added through the CSSOM has no such limit.
const MAX_DEPTH31 = 128;
function tooDeep(text) {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
    } else if (c === '\\') i++;
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return false;
      i = end + 1;
    } else if (c === '(' && urlTokenEnd(text, i, true) >= 0) {
      // (an unquoted url() is one token: its parentheses do not nest;
      // urlTokenEnd: url not part of a longer name, escapes skipped)
      i = urlTokenEnd(text, i, true) - 1;
    } else if (c === '(' || c === '[' || c === '{') {
      if (++depth > MAX_DEPTH31) return true;
    } else if ((c === ')' || c === ']' || c === '}') && depth > 0) depth--;
  }
  return false;
}

// A hex escape at the end of a text (its backslash not escaped itself).
const HEX_ESCAPE_END = /(?:^|[^\\])(?:\\\\)*\\[0-9a-fA-F]{1,6}$/;

// A sheet's rules. jsdom 27.1 to 28: a sheet with a quote never closed is
// read again without it (openQuotes28); whether one is, the first reading
// tells (a string runs to the end: skipToken), so other sheets are read
// once.
function sheetRules(protos, text, sheet) {
  if (!ACEMIR_RULES.has(protos.CSSRule)) return ruleList(protos, text, sheet, null);
  stringRanOut = false;
  const rules = ruleList(protos, text, sheet, null);
  if (!stringRanOut) return rules;
  const read = openQuotes28(text);
  return read === text ? rules : ruleList(protos, read, sheet, null);
}
function ruleList(protos, body, sheet, parent) {
  const rules = [];
  if (parent === null && MEDIA31.has(protos.MediaList) && tooDeep(body ?? '')) return rules;
  // (jsdom 31: a group rule in a style rule, or an @scope rule, reads its
  // block as CSS Nesting 1 does; nestedBlock31)
  if (parent !== null && RULES31.has(protos.CSSRule)) {
    const context = nestingContext31(parent);
    if (context !== null) return nestedBlock31(protos, body, sheet, parent, null).rules;
  }
  // (jsdom 27.1 to 28: one in a style rule; nestedBlock28)
  if (parent !== null && nesting28(protos, parent)) return nestedBlock28(protos, body, sheet, parent, false).rules;
  // (jsdom 29 and 30: one in a style rule, and an @scope rule there;
  // nestedBlock30)
  if (parent !== null && nesting30(protos, parent)) return nestedBlock30(protos, body, sheet, parent, null).rules;
  let prefixOnly = parent === null; // only @import and @namespace rules so far
  let namespaces = false;
  // (jsdom 31: @layer statements before them too, which after them end
  // the prefix as any other rule does; black box, 31.0.1)
  const spec31 = RULES31.has(protos.CSSRule);
  let layersOnly = spec31 && prefixOnly;
  // (the namespace prefixes declared so far, for jsdom 27.1 to 28's
  // selectors; the rules in a sheet's blocks see them too)
  const outerPrefixes = parsingPrefixes;
  if (parent === null) parsingPrefixes = new Set();
  try {
    const legacy = legacyRules(protos);
    for (const record of parseRules(
      body ?? '',
      false,
      nestedBlocks(protos),
      spec31,
      true,
      spec31 && parent !== null,
      legacy,
    )) {
      const rule = createRule(protos, record, sheet, parent);
      if (!rule) continue;
      if (layersOnly && isLayerStatement(rule)) {
        rules.push(rule);
        continue;
      }
      layersOnly = false;
      if (isImport(rule)) {
        if (!prefixOnly || namespaces) continue;
      } else if (isNamespace(rule)) {
        if (!prefixOnly) continue;
        namespaces = true;
        parsingPrefixes?.add(rule[S].prefix);
      } else if (spec31 || !isLayerStatement(rule)) prefixOnly = false;
      // (jsdom 27.1 to 30: a layer statement ends nothing, so @import
      // url(r.css); @layer a; @import url(s.css); keeps both imports;
      // black box 27.4.0 to 30.1.3, #391)
      rules.push(rule);
    }
  } finally {
    parsingPrefixes = outerPrefixes;
  }
  return rules;
}

// The namespace prefixes declared before, in a sheet being parsed (null
// otherwise: insertRule() takes none, ns|p {} throws with @namespace ns
// in the sheet; black box 27.4.0, 28.1.0).
let parsingPrefixes = null;

// A keyframe selector (CSS Animations 1): from, to or a percentage between
// 0% and 100%, serialized as a percentage. Null for an invalid one.
function keyText(selector) {
  const keys = [];
  for (const k of String(selector).split(',')) {
    const t = k.trim().toLowerCase();
    if (t === 'from') keys.push('0%');
    else if (t === 'to') keys.push('100%');
    else {
      const m = /^\+?(\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?)%$/.exec(t);
      const n = m ? Number(m[1]) : NaN;
      if (!(n >= 0 && n <= 100)) return null;
      keys.push(`${n}%`);
    }
  }
  return keys.join(', ');
}

// The text inside name( ... ) at the start of text, and what follows.
// (css31: jsdom 31's, closers in strings and escapes skipped, each closer
// matching the last opener: supports(--x: ")") is one function; #374
// review)
function functionAt(text, name, trim = (t) => t.trim(), css31 = false) {
  const open = new RegExp(`^${name}\\(`, 'i').exec(text);
  if (!open) return null;
  if (css31) {
    // (in layer() one in a block inside it is that block's: layer(a[)])
    // is no layer name, the media not all; #374)
    const end = matchedEnd31(text, open[0].length - 1, name === 'layer');
    // (a closer of another kind inside drops the rule: layer(a]))
    if (end === -2) return false;
    if (end === -1) return null;
    return { inner: trim(text.slice(open[0].length, end)), after: trim(text.slice(end + 1)) };
  }
  let depth = 0;
  for (let i = open[0].length - 1; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0)
      return { inner: trim(text.slice(open[0].length, i)), after: trim(text.slice(i + 1)) };
  }
  return null;
}

// @import's prelude: a URL or string, then layer, supports() and media.
// css31: jsdom 31's, where only CSS whitespace separates the parts and a
// layer name may have any non-ASCII character (layer(a\u00a0); #358).
function importParts(prelude, css31 = false) {
  const m = css31 ? IMPORT31.exec(withoutUrlModifiers31(prelude)) : IMPORT.exec(prelude);
  if (!m) return null;
  const trim = css31 ? cssTrim : (t) => t.trim();
  let rest = trim(css31 ? m[6] : m[5]);
  let supportsText = null;
  let layer = importLayer(rest, trim, css31);
  if (layer === false) return null;
  const supports = functionAt(layer.rest, 'supports', trim, css31);
  if (supports === false) return null;
  if (supports) {
    supportsText = supports.inner;
    rest = supports.after;
    // (jsdom 31: a layer after supports() too, written before it:
    // supports(x:y) layer(a) is layer(a) supports(x:y); #366)
    if (css31 && layer.name === null) {
      layer = importLayer(rest, trim, css31);
      if (layer === false) return null;
      rest = layer.rest;
    }
  } else rest = layer.rest;
  // (jsdom 31: media that starts with a stray closer drops the rule, while
  // one later in the list makes only that query not all; #366)
  if (css31 && STRAY_CLOSER.test(rest)) return null;
  // (jsdom 31: a string's escapes read, "\\72" is r; #358)
  const href = css31 ? readEscapes(m[2] ?? m[3] ?? m[5]) : (m[2] ?? m[4]).replace(/\\(.)/g, '$1');
  return { href, layerName: layer.name, supportsText, media: rest };
}

// An @import's layer at the start of rest: { name (null for none, '' for
// the layer keyword), rest: what follows }, or false when the rule is
// dropped (a closer of another kind in layer()).
function importLayer(rest, trim, css31) {
  const layer = functionAt(rest, 'layer', trim, css31);
  if (layer === false) return false;
  if (layer && (css31 ? IMPORT_LAYER31 : IMPORT_LAYER).test(layer.inner))
    return { name: layer.inner, rest: layer.after };
  if ((css31 ? /^layer(?:[ \t\n\r\f]|$)/i : /^layer(\s|$)/i).test(rest)) return { name: '', rest: trim(rest.slice(5)) };
  return { name: null, rest };
}

const STRAY_CLOSER = /^[)\]}]/;
const IMPORT = /^(?:url\(\s*(["']?)(.*?)\1\s*\)|(["'])((?:\\.|(?!\3)[^\\])*)\3)\s*(.*)$/s;
// (jsdom 31: an escaped ) or quote inside url() or a string does not end
// it, #365. A url argument whose quote is group q: groups q and q + 1 are
// the quote and string, q + 2 the unquoted text, which has no white
// space except one that ends a hex escape: url(a\62 .css) is ab.css.)
const ref = (q) => `\\${q}`;
const string31 = (q) => String.raw`(["'])((?:\\[\s\S]|(?!${ref(q)})[^\\])*)${ref(q)}`;
const urlArg31 = (q) =>
  String.raw`[uU][rR][lL]\([ \t\n\r\f]*(?:${string31(q)}|((?:${ESCAPE31}|[^\\)"' \t\n\r\f])*))[ \t\n\r\f]*\)`;
// (url( in any case: URL(a.css) as jsdom 31 reads it; #366)
// (groups: 1 to 3 the url, 4 and 5 a string, 6 the rest)
const IMPORT31 = new RegExp(String.raw`^(?:${urlArg31(1)}|${string31(4)})[ \t\n\r\f]*([\s\S]*)$`);
// (groups: 1 the prefix, 2 to 4 the url, 5 and 6 a string)
const NAMESPACE31 = new RegExp(String.raw`^(?:([\w\u0080-\uffff-]+)[ \t\n\r\f]+)?(?:${urlArg31(2)}|${string31(5)})$`);
// jsdom 31 (black box, 31.0.1; #366): a url()'s string may be followed by
// identifiers and functions (CSS Values: url( <string> <url-modifier>* )),
// which are read and left out: url("a.css"x y(z)) is url("a.css").
// text with them left out; as it is when there are none, or when
// something else follows the string (the rule is then dropped). An
// optional prefix before url( (@namespace p url("a"x)).
const URL_STRING31 = /^((?:[\w\u0080-\uffff-]+[ \t\n\r\f]+)?url\([ \t\n\r\f]*)(["'])/i;
const IDENT31_AT = new RegExp(IDENT31, 'y');
function withoutUrlModifiers31(text) {
  const m = URL_STRING31.exec(text);
  if (m === null) return text;
  let end = m[0].length;
  while (end < text.length && text[end] !== m[2]) end += text[end] === '\\' ? 2 : 1;
  if (end >= text.length) return text;
  end++;
  let i = end;
  for (;;) {
    while (isCssSpace(text[i])) i++;
    if (text[i] === ')') return i === end ? text : text.slice(0, end) + text.slice(i);
    IDENT31_AT.lastIndex = i;
    if (!IDENT31_AT.test(text)) return text;
    const name = text.slice(IDENT31_AT.lastIndex - (IDENT31_AT.lastIndex - i), IDENT31_AT.lastIndex);
    i = IDENT31_AT.lastIndex;
    if (text[i] === '(') {
      // (url( with no string after it is a url, no function: url(b))
      if (readEscapes(name).toLowerCase() === 'url' && !/^\([ \t\n\r\f]*["']/.test(text.slice(i))) return text;
      const close = matchedEnd31(text, i);
      if (close < 0) return text;
      i = close + 1;
    }
  }
}
// The index of the closer of the (, [ or { at open, each closer matching
// the last opener (strings, escapes and unquoted urls skipped: x(url(b[))
// is one function; #370 review), -1 when it is not closed, or -2 at a
// closer of another kind (outer: only directly inside the first block,
// one deeper is a token in its block, as CSS Syntax reads it).
const CLOSER31 = { '(': ')', '[': ']', '{': '}' };
function matchedEnd31(text, open, outer = false) {
  const expected = [];
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (c === '(' && i > open && urlTokenEnd(text, i, true) !== -1) i = urlTokenEnd(text, i, true) - 1;
    else if (CLOSER31[c] !== undefined) expected.push(CLOSER31[c]);
    else if (c === ')' || c === ']' || c === '}') {
      if (expected.at(-1) === c) {
        expected.pop();
        if (expected.length === 0) return i;
      } else if (!outer || expected.length === 1) return -2;
    }
  }
  return -1;
}
const isCssSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
const IMPORT_LAYER = /^-?[A-Za-z_][\w-]*(\.-?[A-Za-z_][\w-]*)*$/;
const IMPORT_LAYER31 = /^-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*(\.-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*)*$/;

function importRule(protos, prelude, sheet, parentRule, raw) {
  const css31 = RULES31.has(protos.CSSRule);
  const parts = importParts(css31 ? urlNamesRead(prelude) : prelude, css31);
  if (!parts) return null;
  if (MEDIA30.has(protos.MediaList)) {
    parts.media = importMedia30(parts.media);
    if (parts.media === null) return null;
  }
  if (css31 && raw?.includes('/*')) parts.media = rawImportMedia(raw, parts);
  return makeRule(protos, 'CSSImportRule', sheet, parentRule, {
    ...parts,
    media: mediaList(protos, parts.media),
    styleSheet: null,
  });
}

// An @import's media as jsdom 29 and 30 take them (black box 29.1.1,
// 30.1.3, #394), or null when the rule is dropped: an invalid query keeps
// the rule (as not all) only when it starts with a group, or, after the
// first, with a function (print, bogus(1) is print, not all; bogus(1),
// print drops it); an empty query drops it, and a last one is left out
// (print, is print). The queries are checked as split outside
// parentheses: (a, b) keeps the rule, and is then two queries, not all,
// not all.
function importMedia30(media) {
  if (media.trim() === '') return media;
  const queries = splitMedia(media);
  if (queries.length > 1 && queries[queries.length - 1].trim() === '') queries.pop();
  for (let i = 0; i < queries.length; i++) {
    const query = queries[i].trim();
    if (query === '') return null;
    // (not all as written, whatever its white space: not\tall; #395 review)
    if (normalizeMedium(query, true) !== 'not all' || query.replace(/\s+/g, ' ').toLowerCase() === 'not all') continue;
    if (query[0] === '(' || (i > 0 && FUNCTION_START.test(query))) continue;
    return null;
  }
  return queries.join(',');
}
const FUNCTION_START = /^-?[a-z_\u0080-\uffff][\w\u0080-\uffff-]*\(/i;

// jsdom 31: an @import's media with their comments, as written (raw: the
// rule's text), so general enclosed text is written from its tokens:
// (x:a/**/b) is (x:ab) (#366). parts: the prelude as read without its
// comments. The media start after the url, layer and supports() that
// parts has, found in the text with its comments blanked (the same
// offsets), and end where it does, trimmed; taken from raw when they
// read as parts' media do without their comments (#369 review), parts'
// media otherwise.
function rawImportMedia(raw, parts) {
  const { media } = parts;
  const keyword = RAW_AT.exec(raw);
  if (keyword === null || media === '') return media;
  const text = raw.slice(keyword[0].length);
  const blanked = blankComments(text);
  const skipSpace = (i) => i + LEADING_SPACE.exec(blanked.slice(i))[0].length;
  let i = skipSpace(0);
  // (the url or string)
  if (blanked[i] === '"' || blanked[i] === "'") i = stringEnd(blanked, i);
  else {
    const open = blanked.indexOf('(', i);
    if (open < 0) return media;
    i = groupEnd(blanked, open) + 1;
    if (i === 0) return media;
  }
  i = skipSpace(i);
  // (in the order written: supports() may come before the layer; #379
  // review)
  let layer = parts.layerName !== null;
  let supports = parts.supportsText !== null;
  while (layer || supports) {
    if (layer && /^layer\b/i.test(blanked.slice(i, i + 6))) {
      layer = false;
      i += 5;
      if (blanked[i] === '(') i = groupEnd(blanked, i) + 1;
    } else if (supports && /^supports\(/i.test(blanked.slice(i, i + 9))) {
      supports = false;
      i = groupEnd(blanked, i + 8) + 1;
    } else return media;
    i = skipSpace(i);
  }
  const written = text.slice(i, cssTrimEnd(blanked).length);
  return cssTrim(urlNamesRead(preludeWithoutComments31(written))) === media ? written : media;
}

// An @import rule given new text (jsdom before 29: its cssText setter
// before 27.1.0, CSSImportRule.prototype.parse() from 27.1.0 to 28). As
// measured (20.0.3 to 28.1.0): '@import' in lowercase only, and text
// without media, or without its closing semicolon, keeps the rule's media.
function setImportText(rule, text) {
  const m = /^\s*@import\s+([\s\S]*?)(;?)\s*$/.exec(text);
  const parts = m && importParts(m[1].trim());
  if (!parts) return;
  // Without the closing semicolon the media are not read (kept).
  if (m[2] === '') parts.media = '';
  const s = rule[S];
  s.href = parts.href;
  s.layerName = parts.layerName;
  s.supportsText = parts.supportsText;
  if (parts.media.trim() !== '') setMediaText(s.media, parts.media);
  // The rule keeps its style sheet and the rules inserted into it (black
  // box 20.0.3 to 28.1.0, #120).
  cssomChanges.rev++;
}

// A style rule's selector and declarations from text, as jsdom before
// 27.1.0 parses it (CSSStyleRule.parse() and the cssText setter; black
// box 20.0.3 to 27.0.0): the selector before the last complete block, the
// declarations of every block (up to its first '}': blocks do not nest);
// without a block, the empty selector. Braces in strings and comments do
// not count, and comments are not part of the selector.
function setStyleRuleText(rule, text) {
  const t = String(text);
  // The index of the first c at or after i outside strings and comments.
  const find = (c, i) => {
    while (i < t.length) {
      const next = skipToken(t, i);
      if (next !== i) i = next;
      else if (t[i] === c) return i;
      else i++;
    }
    return -1;
  };
  let selector = '';
  let declarations = '';
  for (let i = 0; ;) {
    const open = find('{', i);
    if (open < 0) break;
    selector = stripComments(t.slice(i, open)).trim();
    const close = find('}', open + 1);
    if (close < 0) break;
    declarations += `${t.slice(open + 1, close)};`;
    i = close + 1;
  }
  const s = rule[S];
  s.selectorText = selector;
  // cssom makes the rule a new style object too (cssomStyle).
  s.body = declarations;
  s.cssom = undefined;
  cascadeFromCssom(rule);
  cssomChanges.rev++;
}

// A style rule's style in the cssom shape (jsdom before 27.1.0, #244):
// cssom's declaration object, values as written (cssom-declaration.js),
// made from the rule's text when first read. The rule's parsed
// declarations (s.style) stay what the cascade reads: a change of the
// object (its methods, or a write of its properties) parses them again
// from its declarations, as jsdom's cascade gives those to cssstyle.
function cssomStyle(rule) {
  const s = rule[S];
  if (s.cssom === undefined)
    s.cssom = cssomDeclaration(s.body ?? '', rule, (style) => {
      if (s.cssom !== style) return;
      // A write while its declarations are read (a value's toString
      // writing the style) reads them again once that is done, with the
      // values turned into strings so far (cssomEntries), so it ends.
      if (s.syncing) {
        s.syncAgain = true;
        return;
      }
      s.syncing = true;
      const coerced = new Map();
      try {
        for (let pass = 0; pass < 8; pass++) {
          s.syncAgain = false;
          replayDeclarations(s.style, cssomEntries(style, coerced, objectValues(s.protos)));
          if (!s.syncAgain) break;
        }
      } finally {
        s.syncing = false;
      }
      cssomChanges.rev++;
    });
  return s.cssom;
}
// The parsed declarations from the cssom style (from new text).
function cascadeFromCssom(rule) {
  const s = rule[S];
  replayDeclarations(s.style, cssomEntries(cssomStyle(rule), new Map(), objectValues(s.protos)));
}

// An @page rule's body: descriptors, and margin rules (@top-left { ... }).
// The index of the next @ that starts a rule in a block, or -1: not one in
// a string, comment or url (background-image: url(/img/@2x.png); #354
// review), nor in a value's brackets (--x: { @top-left {} }; #354 review).
// Only where an item starts, as jsdom 31 reads the block: at its start,
// after a ; or after a block; an @ later in an item is part of it (junk
// @top-left {} is a qualified rule, dropped; #358). Comments and white
// space start nothing.
function atRuleStart(text, from, escapedName) {
  let depth = 0;
  let start = true;
  for (let i = from; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (depth === 0 && c === 64 && start) return i;
    if (c === 47 || c === 40 || c === 34 || c === 39 || c === 92) {
      const next = skipToken(text, i, escapedName);
      if (next !== i) {
        if (c !== 47 && depth === 0) start = false;
        i = next - 1;
        continue;
      }
    }
    if (c === 40 || c === 91 || c === 123) {
      if (depth === 0) start = false;
      depth++;
    } else if ((c === 41 || c === 93 || c === 125) && depth > 0) {
      depth--;
      if (depth === 0 && c === 125) start = true;
    } else if (depth === 0) {
      if (c === 59) start = true;
      else if (c !== 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12) start = false;
    }
  }
  return -1;
}
function pageRule(protos, selector, body, sheet, parentRule) {
  const rule = makeRule(protos, 'CSSPageRule', sheet, parentRule, { selectorText: selector, rules: [] });
  const spec31 = RULES31.has(protos.CSSRule);
  // jsdom 27.1 to 30 (black box 27.4.0 to 30.1.3, #430): a style rule's
  // declarations, properties and not the page descriptors, and no margin
  // rules (dropped, the declarations around them kept).
  const own30 = !spec31 && !legacyRules(protos);
  let declarations = '';
  let i = 0;
  while (i < body.length) {
    const at = atRuleStart(body, i, spec31);
    if (at < 0) {
      declarations += body.slice(i);
      break;
    }
    declarations += body.slice(i, at);
    const end = preludeEnd(body, at, spec31);
    if (body[end] !== '{') {
      i = end + 1;
      continue;
    }
    const close = blockEnd(body, end, nestedBlocks(protos), spec31);
    const name = body
      .slice(at + 1, end)
      .trim()
      .toLowerCase();
    if (MARGINS.has(name) && !own30) {
      const margin = makeRule(protos, 'CSSMarginRule', sheet, rule, { name });
      // (jsdom 31: CSSMarginDescriptors, css.js setDescriptorsMode)
      const proto = spec31 ? protos.CSSMarginDescriptors : protos.CSSStyleProperties;
      margin[S].style = declarationBlock(proto, body.slice(end + 1, close), margin);
      rule[S].rules.push(margin);
    }
    i = close + 1;
  }
  // (jsdom 31: a style rule's declarations of the page context's
  // properties and the page descriptors, css.js setDescriptorsMode)
  if (spec31) rule[S].style = declarationBlock(protos.CSSPageDescriptors, declarations, rule);
  else if (own30) {
    const style = declarationBlock(protos.CSSStyleProperties, declarations, rule, undefined, sheetContext(protos));
    // (29 and 30: a CSSStyleDeclaration, whose properties have no named
    // attributes, style.color undefined; read with a style rule's surface,
    // which keeps the version's rules, var() !important in 29; #450
    // review. 27.1 to 28: a style rule's)
    if (OWN_CSSOM.has(protos.CSSRule)) Object.setPrototypeOf(style, protos.CSSStyleDeclaration);
    rule[S].style = style;
  } else
    rule[S].style = declarationBlock(protos.CSSPageDescriptors, declarations, rule, 'page', 'sheet', {
      lastWins: true,
      styleProto: protos.CSSStyleProperties,
    });
  return rule;
}

// @container's prelude: [ <container-name> ]? <container-query>.
// (rule: read for a rule, not the conditionText setter, which keeps
// comments as given: jsdom 26's sets a/**/ as is; #373 review)
// own30: jsdom 29 and 30's (black box 29.1.1, 30.1.3, #372): a name with
// no query is no rule, none is no name, and a name and its query are one
// space apart.
function containerParts(prelude, rule = false, own30 = false) {
  const m = /^(-?[A-Za-z_][\w-]*)?\s*(.*)$/s.exec(prelude);
  const word = m[1] && !/^(not|and|or)$/i.test(m[1]);
  if (own30 && word && m[2] === '') return null;
  const named = word && m[2] !== '' && !(own30 && m[1].toLowerCase() === 'none');
  // (jsdom 29 and 30: a query of only comments is none, @container a/**/
  // is no rule; a name and its query one space apart, a/**/(x) is
  // a /**/(x); #366)
  const commented = rule && named && m[2].includes('/*');
  if (commented && stripComments(m[2]).trim() === '') return null;
  return {
    conditionText: (commented && m[2].startsWith('/*')) || (own30 && named) ? `${m[1]} ${m[2]}` : prelude,
    containerName: named ? m[1] : '',
    containerQuery: named ? m[2] : prelude,
  };
}

// jsdom 31's (black box, 31.0.1): a comma-separated list of conditions,
// each [ <container-name> ] [ <query> ], a query written as its media
// queries are (conditions31.js: (width > 1px), (w>1px) kept), a name as
// written (none, and, or drop the rule; not and style() start a query);
// containerName and containerQuery the one condition's, '' for a list;
// conditions, frozen, { name, query } each. Null: not one.
const CONTAINER_NAME = /^(--[\w\u0080-\uffff-]*|-?[A-Za-z_\u0080-\uffff][\w\u0080-\uffff-]*)(?![\w\u0080-\uffff(-])/;
// (raw: the prelude as written, its comments kept: general enclosed text
// is written as it is there, (x:a/**/b) and ( x:a ); #366. Read with its
// comments blanked, so the two have the same offsets.)
function containerParts31(raw, proto) {
  const conditions = [];
  const blanked = blankComments(raw);
  let at = 0;
  for (const part of splitTopLevel(blanked)) {
    const start = at + LEADING_SPACE.exec(part)[0].length;
    at += part.length + 1;
    const text = cssTrim(part);
    const m = CONTAINER_NAME.exec(text);
    let name = '';
    let rest = text;
    if (m && m[1].toLowerCase() !== 'not') {
      if (/^(none|and|or)$/i.test(m[1])) return null;
      name = m[1];
      rest = cssTrim(text.slice(m[0].length));
    }
    let query = '';
    // (a name and another identifier, @container a b {} as a/**/b, are no
    // rule; a function is general enclosed, a foo(x) is one; #358)
    const after = name === '' ? null : CONTAINER_NAME.exec(rest);
    if (after !== null && after[1].toLowerCase() !== 'not') return null;
    if (rest !== '') {
      // (what it does not read as written: (x:  "a  b") stays; #348 review)
      const end = start + text.length;
      const [read, written] = styleQueries31(rest, raw.slice(end - rest.length, end), proto);
      query = serializeMedium31(read, true, written);
      if (query === 'not all') return null;
    }
    if (name === '' && query === '') return null;
    conditions.push(Object.freeze({ name, query }));
  }
  const one = conditions.length === 1 ? conditions[0] : null;
  return {
    conditionText: conditions.map((c) => (c.name && c.query ? `${c.name} ${c.query}` : c.name || c.query)).join(', '),
    containerName: one?.name ?? '',
    containerQuery: one?.query ?? '',
    conditions: Object.freeze(conditions),
  };
}
// A container query's style() queries written as declarations,
// style(--x: 1) (Style( lowercased); strings in it as they are (#348
// review: style(--x: "style(--y:1)") keeps the string). text: raw with
// its comments blanked; [text, raw] with the queries written in each, so
// the two keep the same offsets.
function styleQueries31(text, raw, proto) {
  let out = '';
  let outRaw = '';
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = stringEnd(text, i) - 1;
    else if (
      (c === 's' || c === 'S') &&
      text.slice(i, i + 6).toLowerCase() === 'style(' &&
      !/[\w\u0080-\uffff-]/.test(text[i - 1] ?? '')
    ) {
      const close = groupEnd(text, i + 5);
      if (close < 0) break;
      const colon = topLevelColon(text.slice(i + 6, close));
      // (the name and value at the same offsets in both: written, a
      // comment inside the value is kept, style(--x: a/**/b), and those
      // around it left out; #377 review)
      const nameEnd = colon < 0 ? close : i + 6 + colon;
      const [ns, ne] = cssSpan(text, i + 6, nameEnd);
      let declaration = text.slice(ns, ne);
      let written = raw.slice(ns, ne);
      if (colon >= 0) {
        const [vs, ve] = cssSpan(text, nameEnd + 1, close);
        const value = text.slice(vs, ve);
        const rawValue = raw.slice(vs, ve);
        // (the name with its escapes read: style(c\6flor:RED) is
        // style(color: red); #387 review)
        const decoded = readEscapes(declaration);
        const name = escapeIdentifier(decoded);
        if (declarationEnd(value) || decoded === '--') {
          // (no one declaration: as written, style(--x:a;b), style(-\2d: a))
          declaration = text.slice(i + 6, close);
          written = raw.slice(i + 6, close);
        } else if (name.startsWith('--')) {
          // (!important one space after the value, and the comments
          // before it left out: --x: a/**/!important is --x: a
          // !important; an escaped ! is none, --x: A\!important; both
          // strings cut at the same offsets; #387 review)
          const important = importantStart(value);
          const priority = important < 0 ? '' : ' !important';
          const [vs, ve] = important < 0 ? [0, value.length] : cssSpan(value, 0, important);
          declaration = `${name}: ${value.slice(vs, ve)}${priority}`;
          written = `${name}: ${rawValue.slice(vs, ve)}${priority}`;
        } else {
          // (a property of the standard: its value as a style rule reads
          // it, the name in lowercase; as written where it is none, no
          // space added: style(x:y), style(color:red\ ); #378)
          // (a comment in the value read as no whitespace too: jsdom keeps
          // style(width: calc(1px/**/+ 2px)), where warpdom's calc() reads
          // the comment as whitespace; docs/differences.md)
          const read =
            rawValue !== value && declaredOne(proto, name, withoutComments(rawValue) ?? value) === null
              ? null
              : declaredOne(proto, name, rawValue);
          if (read === null) {
            declaration = text.slice(i + 6, close);
            written = raw.slice(i + 6, close);
          } else {
            // (an alias by its own name: style(transform: none) for
            // -webkit-transform; #387 review)
            const lower = alias31(name.toLowerCase());
            const priority = read.important && read.value !== null ? ' !important' : '';
            declaration = `${lower}: ${read.value ?? value}${priority}`;
            written = read.value === null ? `${lower}: ${rawValue}` : declaration;
          }
        }
      } else if (STYLE_NAME.test(declaration)) {
        // (a name alone with its escapes read: a custom one as it is,
        // style(--\78) is style(--x), a property's in lowercase with an
        // alias's own name, style(\43 OLOR) is style(color) and
        // style(-WEBKIT-TRANSFORM) style(transform); any other name, -- alone
        // too, as written: style(FOO); #387 review)
        const name = readEscapes(declaration);
        const known = name.startsWith('--') ? name.length > 2 : declaredOne(proto, name, 'initial') !== null;
        if (known) {
          declaration = name.startsWith('--') ? escapeIdentifier(name) : alias31(name.toLowerCase());
          written = declaration;
        }
      } else if (ns === ne) {
        // (an empty one as written: style(  ))
        declaration = text.slice(i + 6, close);
        written = raw.slice(i + 6, close);
      }
      out += `${text.slice(from, i)}style(${declaration})`;
      if (raw !== text) outRaw += `${raw.slice(from, i)}style(${written})`;
      from = close + 1;
      i = close;
    }
  }
  out += text.slice(from);
  return [out, raw === text ? out : outRaw + raw.slice(from)];
}
const IMPORTANT_END = /!\s*important\s*$/i;
// One identifier (escapes in it), as a style() query's name alone. (A hex
// escape takes all its digits, up to six: read one way only, so a name
// rejected is rejected in bounded time; #387 review)
const STYLE_NAME =
  /^(?:--|-?(?:[A-Za-z_\u0080-\uffff]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n]?|\\[^\n\r\f0-9a-fA-F]))(?:[\w\u0080-\uffff-]|\\(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))[ \t\n]?|\\[^\n\r\f0-9a-fA-F])*$/;
// Where a value's !important starts (its ! not escaped), or -1.
function importantStart(value) {
  const m = IMPORTANT_END.exec(value);
  if (m === null) return -1;
  let slashes = 0;
  while (value[m.index - 1 - slashes] === '\\') slashes++;
  return slashes % 2 === 0 ? m.index : -1;
}
// Whether a value has a ; { or } outside strings (no one declaration).
function declarationEnd(value) {
  for (let k = 0; k < value.length; k++) {
    const c = value[k];
    if (c === '\\') k++;
    else if (c === '"' || c === "'") k = stringEnd(value, k) - 1;
    // (an unquoted url() is one token: url(data:a;b); #387 review)
    else if (c === '(' && urlTokenEnd(value, k) >= 0) k = urlTokenEnd(value, k) - 1;
    else if (c === ';' || c === '{' || c === '}') return true;
  }
  return false;
}
// text[from...to] without the CSS white space at its ends, as [start, end]
// (an escaped one kept, as cssTrim does: style(--x:a\ ); #377 review).
function cssSpan(text, from, to) {
  const part = text.slice(from, to);
  const start = from + LEADING_SPACE.exec(part)[0].length;
  return [start, start + cssTrim(part).length];
}
// Where a string that opens at i ends (past its quote; at a newline or the
// end where it is left open).
function stringEnd(text, i) {
  const quote = text[i];
  let k = i + 1;
  while (k < text.length && text[k] !== quote && text[k] !== '\n') k += text[k] === '\\' ? 2 : 1;
  return Math.min(k + 1, text.length);
}
// The ) that closes the ( at open (strings and escapes skipped), or -1.
function groupEnd(text, open) {
  let depth = 0;
  for (let k = open; k < text.length; k++) {
    const c = text[k];
    if (c === '\\') k++;
    else if (c === '"' || c === "'") k = stringEnd(text, k) - 1;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return k;
  }
  return -1;
}
// The first : outside strings and parentheses, or -1.
function topLevelColon(text) {
  let depth = 0;
  for (let k = 0; k < text.length; k++) {
    const c = text[k];
    if (c === '\\') k++;
    else if (c === '"' || c === "'") k = stringEnd(text, k) - 1;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ':' && depth === 0) return k;
  }
  return -1;
}
// text split at its commas outside parentheses, strings and comments.
function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
    } else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

const LEADING_SEMICOLONS = /^[;\s]+/;
const dropWhitespace = (text) => text.replace(/\s+/g, '');

// A rule object for a parsed record, or null for rules that are dropped.
function createRule(protos, record, sheet, parentRule) {
  // (jsdom 27.1 to 28: an at-rule name they do not know, as written, is a
  // style rule's selector when its block has a block in it; KNOWN28)
  if (record.at !== undefined && ACEMIR_RULES.has(protos.CSSRule) && unknown28(record) !== null) {
    if (typeof record.body !== 'string' || !hasBlock28(record.body)) return null;
    const selector = stripComments(record.raw ?? `@${record.at} ${record.prelude}`).trim();
    return createRule(protos, { selector, body: record.body, atSelector28: true }, sheet, parentRule);
  }
  if (record.selector !== undefined) {
    // A grouping rule (CSS nesting): its nested rules in jsdom 31's profile
    // (nestedBlock31); none in the others' yet.
    // body: the text its cssom style is made from (cssomStyle).
    const legacy = legacyRules(protos);
    // (jsdom 31: a selector its engine refuses drops the rule; the others
    // are serialized, #269 part F3a)
    // (from the text as written: only CSS whitespace trimmed, so a leading
    // U+00A0 stays, a type selector)
    let written = null;
    // (comments too: they separate tokens, selectors.js decomment31)
    if (RULES31.has(protos.CSSRule)) {
      written = record.raw ?? record.selector;
      // (in a style rule, a relative selector: & before each one with none)
      if (parentRule !== null && isStyleRule(nestingContext31(parentRule))) written = nestedSelector31(written);
    }
    let selectorText = written === null ? record.selector : ruleSelector31(written);
    // (jsdom 29 and 30 keep the comments in it as written, p /* c */ a,
    // and match as without them; one before it is skipped with the space
    // before the rule; black box 29.1.1 and 30.1.3, #430)
    let matchText = written === null ? undefined : matchText31(written, selectorText);
    if (MEDIA30.has(protos.MediaList) && !record.relative30 && record.raw?.includes('/*') === true) {
      matchText = selectorText;
      selectorText = record.raw.trim();
    }
    // (jsdom 29 and 30 end a selector that ends in a hex escape with the
    // space that ends an escape, .x\31 and .x\31 { } both .x\31 with
    // it; black box 29.1.1 and 30.1.3, #393)
    if (MEDIA30.has(protos.MediaList) && selectorText.includes('\\') && HEX_ESCAPE_END.test(selectorText))
      selectorText += ' ';
    // (jsdom 29 and 30: one read in a style rule's block, relative to it;
    // selector30.js)
    if (record.relative30) selectorText = nestedSelector30(cssTrim(record.raw ?? record.selector));
    // (jsdom 27.1 to 28: checked and partly rewritten too; selector28.js)
    // (an at-rule's text as written, & before it in a style rule)
    if (record.atSelector28) selectorText = styleAbove28(parentRule) ? `& ${record.selector}` : record.selector;
    else if (ACEMIR_RULES.has(protos.CSSRule))
      selectorText = ruleSelector28(record.raw ?? record.selector, (prefix) => parsingPrefixes?.has(prefix) === true);
    if (selectorText === null) return null;
    // (before jsdom 27.1, the whitespace after a leading ; is left out: ;
    // p {} has the selector ;p, ; ;p ;;p; black box 20.0.3 to 26.1.0, #381)
    if (legacy && selectorText[0] === ';') selectorText = selectorText.replace(LEADING_SEMICOLONS, dropWhitespace);
    const rule = makeRule(protos, 'CSSStyleRule', sheet, parentRule, {
      selectorText,
      matchText,
      rules: [],
      style: null,
      body: legacy ? record.body : undefined,
    });
    if (legacy) {
      // The declarations cssom reads from the text, given to the cascade
      // as jsdom's gives them to cssstyle (black box 20.0.3 to 27.0.1):
      // comments dropped wherever they are (url(a/* x */b.png) too), the
      // name's spaces too (w i d t h), each name once with its last value
      // (color: red; color: bogus is no color), priorities other than
      // !important left in the value (red ! important is no color).
      // Most blocks are parsed as text, which gives the same (parsedPlain,
      // css.js parseInto, context 'cssom'): those with none of cssom's
      // special characters once their comments are gone (simpleText).
      const body = record.body;
      const text = withoutComments(body);
      let plain = text !== null && simpleText(text);
      rule[S].style = declarationBlock(protos.CSSStyleProperties, plain ? text : '', rule, undefined, 'cssom');
      if (plain) plain = parsedPlain(rule[S].style);
      if (!plain) replayDeclarations(rule[S].style, blockEntries(body));
    } else if (RULES31.has(protos.CSSRule) && record.body.includes('{')) {
      // (jsdom 31: the declarations before its first nested rule, CSS
      // Nesting 1; nestedBlock31)
      const block = nestedBlock31(protos, record.body, sheet, rule, rule);
      rule[S].style = declarationBlock(protos.CSSStyleProperties, block.leading, rule);
      rule[S].rules = block.rules;
    } else if (
      (record.body.includes('{') || record.body.includes('@')) &&
      record.flat30 !== true &&
      OWN_CSSOM.has(protos.CSSRule) &&
      !RULES31.has(protos.CSSRule)
    ) {
      // (jsdom 29 and 30 too, their own way, with the at-rule statements
      // they keep: .a { @layer x; }; nestedBlock30). A block of
      // declarations only is read as before (an unclosed block in a value
      // runs to the end of the sheet: --v: (a } .b { }; #264 item 68).
      const block = nestedBlock30(protos, record.body, sheet, rule, rule);
      rule[S].style = declarationBlock(protos.CSSStyleProperties, block.items ? block.leading : record.body, rule);
      rule[S].rules = block.rules;
    } else if (ACEMIR_RULES.has(protos.CSSRule) && record.body.includes('{')) {
      // (jsdom 27.1 to 28 their way; nestedBlock28)
      const block = nestedBlock28(protos, record.body, sheet, rule, true);
      if (block === null) return null;
      rule[S].style = declarationBlock(protos.CSSStyleProperties, block.leading, rule);
      rule[S].rules = block.rules;
    } else
      rule[S].style = declarationBlock(protos.CSSStyleProperties, record.body, rule, undefined, sheetContext(protos));
    return rule;
  }
  let { at, prelude, body } = record;
  // (jsdom 27.1 to 30: a comment ends the at-keyword, as in 31, so
  // @media/**/print is @media and @med/**/ia no rule; before 27.1 the
  // comments are gone first, @med/**/ia is @media; #366)
  if (record.raw?.includes('/*') && !legacyRules(protos) && !RULES31.has(protos.CSSRule)) {
    const m = /^@([\w-]+)/.exec(record.raw);
    if (m === null) return null;
    at = m[1].toLowerCase();
    prelude = stripComments(record.raw.slice(m[0].length)).trim();
    // (jsdom 29 and 30 keep these preludes' comments as written, those
    // before the first token left out: @media print/**/ is print/**/;
    // in @scope a comment is a space, (.a)/**/to is (.a) to; #366)
    if (OWN_CSSOM.has(protos.CSSRule) && Object.hasOwn(COMMENTS_KEPT30, at)) {
      const text = record.raw.slice(m[0].length).replace(LEADING_COMMENTS, '');
      prelude = (COMMENTS_KEPT30[at] ? text : stripComments(text, ' ')).trim();
    }
  }
  // (jsdom 29 and 30: a block at-rule with no block, at the end of the
  // sheet or before a ;, has an empty one: @media print; is @media print
  // { }; #375)
  if (body === null && OWN_CSSOM.has(protos.CSSRule) && !RULES31.has(protos.CSSRule) && BLOCK_AT30.has(at)) body = '';
  let rule;
  if (at === 'media' && body !== null) {
    rule = makeRule(protos, 'CSSMediaRule', sheet, parentRule, {});
    // (jsdom 31: from the text as written, general enclosed text written
    // from its tokens: (x:a/**/b) is (x:ab); #366)
    rule[S].media = mediaList(protos, MEDIA31.has(protos.MediaList) ? withComments31(record, prelude) : prelude);
  } else if (at === 'supports' && body !== null) {
    // jsdom 31: a condition that does not parse drops the rule, one that
    // does is written as it has it (conditions31.js).
    // (from the text as written: a supported declaration keeps its
    // comments, (color:/**/red); #366)
    const css31 = MEDIA31.has(protos.MediaList);
    const keyword = css31 && record.raw !== undefined ? RAW_AT.exec(record.raw) : null;
    const text = keyword === null ? prelude : cssTrim(record.raw.slice(keyword[0].length));
    const node = css31 ? parseSupports31(text) : null;
    if (node === null && css31) return null;
    // (jsdom 31: written on first read, supportsConditionText; writing it
    // checks which declarations are supported)
    // (jsdom 27.1 to 28: (x:y) is (x: y); supportsCondition28)
    const written = ACEMIR_RULES.has(protos.CSSRule) ? supportsCondition28(prelude) : prelude;
    rule = makeRule(protos, 'CSSSupportsRule', sheet, parentRule, { conditionText: node === null ? written : null });
    rule[S].supports31 = node;
  } else if (at === 'container' && body !== null) {
    const css31 = MEDIA31.has(protos.MediaList);
    const own30 = OWN_CSSOM.has(protos.CSSRule);
    const parts = css31
      ? containerParts31(withComments31(record, prelude), protos.CSSStyleProperties)
      : containerParts(prelude, true, own30);
    if (parts === null) return null;
    rule = makeRule(protos, 'CSSContainerRule', sheet, parentRule, parts);
  } else if (at === 'scope' && body !== null) {
    // [ ( <scope-start> ) ]? [ to ( <scope-end> ) ]?; jsdom 31 (black box,
    // 31.0.1) takes selectors with parentheses of their own ((:is(.a, .b)),
    // (div:has(> p))), and to( is a function, not to and a (.
    if (MEDIA31.has(protos.MediaList)) {
      // (from the text as written: its comments separate tokens)
      // (an at-rule whose name only starts with scope is not one: @scopeé,
      // @scope\41; #348 review)
      const keyword = RAW_AT.exec(record.raw);
      if (keyword === null || atName(keyword) !== 'scope') return null;
      const parts = scopePrelude31(cssTrim(record.raw.slice(keyword[0].length)));
      if (parts === null) return null;
      rule = makeRule(protos, 'CSSScopeRule', sheet, parentRule, parts);
    } else {
      const m = /^(?:\(([^()]*)\))?\s*(?:to\s*\(([^()]*)\))?$/is.exec(prelude);
      if (!m) return null;
      rule = makeRule(protos, 'CSSScopeRule', sheet, parentRule, {
        prelude,
        start: m[1]?.trim() ?? null,
        end: m[2]?.trim() ?? null,
        match: null,
      });
    }
  } else if (at === 'counter-style' && body !== null) {
    // (jsdom 27.1 to 28: any name with no white space, and the body as
    // written; counterStyle28)
    if (ACEMIR_RULES.has(protos.CSSRule))
      return counterStyle28(protos, prelude, stripComments(body), sheet, parentRule);
    // (jsdom 29 and 30 take any prelude as the name, as written, comments
    // too; black box 29.1.1, 30.1.3, #372)
    const own30 = OWN_CSSOM.has(protos.CSSRule) && !RULES31.has(protos.CSSRule);
    if (
      !own30 &&
      // (jsdom 31: any non-ASCII character, U+00A0 too; #358)
      (!(RULES31.has(protos.CSSRule) ? COUNTER_NAME31 : COUNTER_NAME).test(prelude) || COUNTER_KEYWORD.test(prelude))
    )
      return null;
    const descriptors = new Map();
    for (const part of body.split(';')) {
      const colon = part.indexOf(':');
      if (colon < 0) continue;
      const name = part.slice(0, colon).trim().toLowerCase();
      const value = part.slice(colon + 1).trim();
      if (COUNTER_DESCRIPTORS.includes(name) && value) descriptors.set(name, value);
    }
    return makeRule(protos, 'CSSCounterStyleRule', sheet, parentRule, { name: prelude, descriptors });
  } else if (at === 'layer') {
    // (jsdom 31: a layer name is identifiers joined by dots, with nothing
    // between them; @layer a b; and a/**/b are no rule; #358)
    if (RULES31.has(protos.CSSRule)) {
      if (body === null) {
        const nameList = layerNames31(prelude);
        return nameList === null ? null : makeRule(protos, 'CSSLayerStatementRule', sheet, parentRule, { nameList });
      }
      const name = prelude === '' ? '' : layerName31(prelude);
      if (name === null) return null;
      rule = makeRule(protos, 'CSSLayerBlockRule', sheet, parentRule, { name });
    } else if (legacyRules(protos)) {
      // (before 27.1: no layer statement, a block's name as written)
      if (body === null) return null;
      rule = makeRule(protos, 'CSSLayerBlockRule', sheet, parentRule, { name: prelude });
    } else {
      const names = layerNamesBefore31(protos, prelude, record.raw);
      // (a block has one name and no comma: @layer a, {} is no rule in 29
      // and 30, which leave out empty items only in a statement; #371 review)
      if (names === null || (body !== null && (names.length > 1 || prelude.includes(',')))) return null;
      if (body === null && names.length === 0) return null;
      if (body === null) return makeRule(protos, 'CSSLayerStatementRule', sheet, parentRule, { nameList: names });
      rule = makeRule(protos, 'CSSLayerBlockRule', sheet, parentRule, { name: names[0] ?? '' });
    }
  } else if (at === 'import' && body === null) {
    return importRule(protos, prelude, sheet, parentRule, record.raw);
  } else if (at === 'font-face' && body !== null) {
    rule = makeRule(protos, 'CSSFontFaceRule', sheet, parentRule, {});
    // (jsdom 31: CSSFontFaceDescriptors, css.js setDescriptorsMode)
    const proto = RULES31.has(protos.CSSRule) ? protos.CSSFontFaceDescriptors : protos.CSSStyleProperties;
    rule[S].style = declarationBlock(proto, body, rule, undefined, sheetContext(protos));
    return rule;
  } else if (at === 'page' && body !== null) {
    // (jsdom 29 and 30: the prelude as written, not checked; black box
    // 29.1.1, 30.1.3, #372)
    const own30 = OWN_CSSOM.has(protos.CSSRule) && !RULES31.has(protos.CSSRule);
    const selector = own30 ? prelude : pageSelector(prelude, RULES31.has(protos.CSSRule));
    return selector === null ? null : pageRule(protos, selector, body, sheet, parentRule);
  } else if (
    (KEYFRAMES.has(at) || (ACEMIR_RULES.has(protos.CSSRule) && PREFIXED_KEYFRAMES28.test(at))) &&
    body !== null
  ) {
    // (jsdom 29 and 30 drop @-o-keyframes, 31 @-moz-keyframes too; black
    // box 29.1.1, 30.1.3, 31.0.1, #378)
    if (OWN_CSSOM.has(protos.CSSRule) && DROPPED_KEYFRAMES.has(at)) {
      if (at === '-o-keyframes' || RULES31.has(protos.CSSRule)) return null;
    }
    let name = RULES31.has(protos.CSSRule) ? keyframesName31(prelude) : prelude;
    // (jsdom 27.1 to 28: white space left out, @keyframes a b is ab; #440
    // review)
    if (ACEMIR_RULES.has(protos.CSSRule)) name = withoutSpaces28(name);
    if (name === null) return null;
    // (at: jsdom 27.1 to 28 write its vendor prefix, as written)
    const written = ACEMIR_RULES.has(protos.CSSRule) ? writtenAt28(record) : at;
    rule = makeRule(protos, 'CSSKeyframesRule', sheet, parentRule, { name, indexed: 0, at: written });
    // (a ; ends a keyframe's prelude: as jsdom 31 reads one; jsdom 20 to
    // 30 keep it in the key text, from;to and NaN%, not modeled)
    rule[S].rules = parseRules(body, false, nestedBlocks(protos), RULES31.has(protos.CSSRule), true, true)
      .map((r) => keyframe(protos, r, sheet, rule))
      .filter(Boolean);
    indexKeyframes(rule);
    return rule;
  } else if (at === 'namespace' && body === null) {
    if (RULES31.has(protos.CSSRule)) {
      const n = NAMESPACE31.exec(withoutUrlModifiers31(urlNamesRead(prelude)));
      if (!n) return null;
      const namespaceURI = readEscapes(n[3] ?? n[4] ?? n[6]);
      return makeRule(protos, 'CSSNamespaceRule', sheet, parentRule, { prefix: n[1] ?? '', namespaceURI });
    }
    const text = prelude;
    const m = /^(?:([\w-]+)\s+)?(?:url\(\s*(["']?)(.*?)\2\s*\)|(["'])(.*?)\4)$/s.exec(text);
    if (!m) return null;
    return makeRule(protos, 'CSSNamespaceRule', sheet, parentRule, { prefix: m[1] ?? '', namespaceURI: m[3] ?? m[5] });
  } else {
    // (jsdom 31's newer rules: the name and prelude read from the text as
    // written, where a comment separates tokens: @font-feature-values/**/A
    // is the family A, --a/**/b two names; #344 review)
    const m = RULES31.has(protos.CSSRule) && body !== null ? RAW_AT.exec(record.raw) : null;
    const make = m === null ? null : newerRule31(atName(m));
    // (else @charset and unknown at-rules)
    return make === null ? null : make(protos, record.raw.slice(m[0].length), body, sheet, parentRule);
  }
  rule[S].rules = ruleList(protos, body, sheet, rule);
  return rule;
}

// jsdom 31's newer rules (rules31.js), by at-rule name: each makes its
// rule, or null when it is dropped.
const NEWER_RULES31 = {
  'starting-style'(protos, prelude, body, sheet, parentRule) {
    if (!emptyPrelude(prelude)) return null;
    const rule = makeRule(protos, 'CSSStartingStyleRule', sheet, parentRule, {});
    rule[S].rules = ruleList(protos, body, sheet, rule);
    return rule;
  },
  'font-feature-values'(protos, prelude, body, sheet, parentRule) {
    // (a/**/b is the family a b)
    const data = fontFeatureValues(prelude, body);
    return data === null ? null : makeRule(protos, 'CSSFontFeatureValuesRule', sheet, parentRule, { data });
  },
  'font-palette-values'(protos, prelude, body, sheet, parentRule) {
    const data = fontPaletteValues(prelude, body, declaredColor31);
    return data === null ? null : makeRule(protos, 'CSSFontPaletteValuesRule', sheet, parentRule, { data });
  },
  'position-try'(protos, prelude, body, sheet, parentRule) {
    const name = dashedName(prelude);
    if (name === null) return null;
    const rule = makeRule(protos, 'CSSPositionTryRule', sheet, parentRule, { name });
    rule[S].style = positionTryBlock(protos.CSSPositionTryDescriptors, body, rule);
    return rule;
  },
  'view-transition'(protos, prelude, body, sheet, parentRule) {
    const data = viewTransition(prelude, body);
    return data === null ? null : makeRule(protos, 'CSSViewTransitionRule', sheet, parentRule, { data, types: null });
  },
  // (#269 part G1b; the cascade reads none of it)
  function(protos, prelude, body, sheet, parentRule) {
    const data = functionPrelude31(prelude);
    if (data === null) return null;
    const rule = makeRule(protos, 'CSSFunctionRule', sheet, parentRule, { data, functionBody: true });
    rule[S].rules = functionBody31(protos, body, sheet, rule);
    return rule;
  },
  // (#269 part F2; the cascade reads its registration: cascade.js)
  property(protos, prelude, body, sheet, parentRule) {
    const data = propertyRule(prelude, body);
    if (data === null) return null;
    registrations31.made = true;
    return makeRule(protos, 'CSSPropertyRule', sheet, parentRule, { data, names: null });
  },
};

// An @function's block (black box, 31.0.1): its declarations, custom
// properties and result, each run of them before or after a rule a
// CSSFunctionDeclarations (none for a run with no valid one; invalid
// declarations, other rules and statements do not end a run), and @media,
// @supports and @container rules, whose blocks are read so too. Other
// rules are dropped.
const FUNCTION_CONDITIONS = new Set(['media', 'supports', 'container']);
// CSS Nesting 1 in jsdom 31 (black box, 31.0.1). A style rule's block,
// and the block of a group rule in one, is a list of declarations and
// rules: each run of declarations after a rule a CSSNestedDeclarations
// (none for a run with no valid one; a rule dropped ends no run), the
// style rule's leading run its own style. The rules there are style
// rules, relative to it (& before a selector with none: .b is & .b), and
// @media, @supports, @container, @layer and @scope blocks and
// @starting-style rules; other at-rules and statements are dropped. An
// @scope rule's own block has declarations too, its rules read as
// elsewhere and its selectors as written.
const NESTED_AT31 = new Set(['media', 'supports', 'container', 'layer', 'scope', 'starting-style']);
const isStyleRule = (rule) => rule !== null && isA(rule, 'CSSStyleRule');
// The style or @scope rule that makes rule's block a nesting context: the
// nearest of rule and its ancestors, or null (an @scope rule only for its
// own block).
function nestingContext31(rule) {
  for (let r = rule; r !== null; r = r[S].parentRule) {
    if (isStyleRule(r)) return r;
    if (isA(r, 'CSSScopeRule')) return r === rule ? r : null;
  }
  return null;
}
// leading: the style rule whose leading declarations are its own (null:
// every run is a CSSNestedDeclarations). Returns { leading: their text,
// rules }.
function nestedBlock31(protos, body, sheet, parent, leading) {
  const rules = [];
  const inStyle = isStyleRule(nestingContext31(parent));
  let run = '';
  // (undefined while the run is still the style rule's own)
  let leadingText = leading === null ? null : undefined;
  const flush = () => {
    if (leadingText === undefined) leadingText = run;
    else if (run !== '') {
      const nested = nestedDeclarations(protos, run, sheet, parent);
      if (nested !== null) rules.push(nested);
    }
    run = '';
  };
  for (const item of parseBlockContents31(body ?? '', undefined, true)) {
    if (item.decl !== null) {
      run += run === '' ? item.text : `;${item.text}`;
      continue;
    }
    const [record] = parseRules(item.rule, false, nestedBlocks(protos), true);
    if (record === undefined) continue;
    // (statements too in an @scope rule's block: @layer a;)
    if (inStyle && (record.body === null || (record.at !== undefined && !NESTED_AT31.has(record.at)))) continue;
    const rule = createRule(protos, record, sheet, parent);
    if (rule === null || isImport(rule) || isNamespace(rule)) continue;
    flush();
    rules.push(rule);
  }
  flush();
  return { leading: leadingText ?? '', rules };
}
// A CSSNestedDeclarations of the declarations, or null when none is valid
// (unless keepEmpty: jsdom 29 and 30 keep one).
function nestedDeclarations(protos, text, sheet, parent, keepEmpty = false) {
  const rule = makeRule(protos, 'CSSNestedDeclarations', sheet, parent, {});
  rule[S].style = declarationBlock(protos.CSSStyleProperties, text, rule);
  return rule[S].style.length === 0 && !keepEmpty ? null : rule;
}

// CSS Nesting in jsdom 29 and 30 (black box, 29.1.1 and 30.1.3): a style
// rule's block, and the block of a group rule in one, holds rules, each
// style rule's selector relative to the style rule (selector30.js), and
// the at-rules in AT30 (an @media, @supports, @scope or @container
// statement with a condition as one with an empty block, an @layer
// statement as itself); other at-rules are dropped, and so are their
// statements (nestedBlock30 for the declarations). An @scope rule's own
// block is one only in a style rule; at the top level jsdom reads it as a
// grouping rule's.
const AT30 = new Set([
  'media',
  'supports',
  'container',
  'layer',
  'scope',
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  'page',
  'counter-style',
]);
// The style or @scope rule that makes rule's block a nesting context in
// jsdom 29 and 30: as nestingContext31, but past an @scope rule that is an
// ancestor (.a { @scope (.b) { @media screen { .c {} } } } has & .c).
function nestingContext30(rule) {
  for (let r = rule; r !== null; r = r[S].parentRule) {
    if (isStyleRule(r)) return r;
    if (r === rule && isA(r, 'CSSScopeRule')) return r;
  }
  return null;
}
function nesting30(protos, rule) {
  if (!OWN_CSSOM.has(protos.CSSRule) || RULES31.has(protos.CSSRule)) return false;
  const context = nestingContext30(rule);
  if (context === null) return false;
  for (let r = context; r !== null; r = r[S].parentRule) if (isStyleRule(r)) return true;
  return false;
}
// leading: the style rule whose leading declarations are its own (null
// for a group rule's block). Returns { leading: their text, rules, items:
// whether the block has anything but declarations }.
// The block is read as a list of declarations (at its start and after
// each ; at its top level): one that starts with a name and a colon runs
// to its ; (strings and blocks skipped). A custom property's value takes
// {} blocks; another's with a {} block is, in a style rule's block, a
// rule whose selector is its name, a colon and the value up to the block,
// with that block's declarations (div:hover { color: red } .c {} is that
// rule alone: a declaration after the block, before the ;, is kept,
// other text not), and in a group rule's block a declaration (not
// valid). Anything else that is not an at-rule is a rule up to its
// block. After a style rule's block, up to the next ; (its tail), the
// block is read as CSS Nesting 1 reads it, a custom property with a {}
// block being a rule too (.b {} --x: { a } has the rule --x:).
// The declarations after a rule: the one in a style rule's tail is one
// CSSNestedDeclarations, the others up to the next rule another (.b {}
// margin: 0; padding: 0; top: 0 is margin, then padding and top; .b {} ;
// margin: 0; padding: 0 is one; @layer x; color: red; margin: 0 is one),
// made also when none is valid.
function nestedBlock30(protos, body, sheet, parent, leading) {
  const text = body ?? '';
  const rules = [];
  const inStyle = isStyleRule(nestingContext30(parent));
  let own = leading === null ? null : '';
  // (the declarations not yet in a rule: their text and count; tail:
  // whether the last item was a rule, in its tail)
  let run = '';
  let count = 0;
  let tail = false;
  let items = false;
  const flush = () => {
    if (count !== 0) rules.push(nestedDeclarations(protos, run, sheet, parent, true));
    run = '';
    count = 0;
  };
  const declaration = (item) => {
    if (own !== null && rules.length === 0) own += own === '' ? item : `;${item}`;
    else if (tail) rules.push(nestedDeclarations(protos, item, sheet, parent, true));
    else {
      run += run === '' ? item : `;${item}`;
      count++;
    }
    tail = false;
  };
  // (a record kept as a rule, or not)
  const add = (record) => {
    items = true;
    tail = false;
    if (record === undefined) return false;
    if (record.at === undefined ? record.body === null : !AT30.has(record.at)) return false;
    if (record.at === undefined) record.relative30 = inStyle;
    const rule = createRule(protos, record, sheet, parent);
    if (rule === null) return false;
    flush();
    rules.push(rule);
    tail = true;
    return true;
  };
  const parse = (from, to) => parseRules(text.slice(from, to), false, nestedBlocks(protos), false)[0];
  let i = 0;
  for (;;) {
    i = skipSeparators30(text, i);
    if (i >= text.length) break;
    const name = text[i] === '@' ? null : declarationAt30(text, i);
    if (name === null) {
      // (an at-rule, or a style rule; after a style rule's block, its tail)
      const end = itemEnd30(text, i, true);
      const kept = add(parse(i, end));
      const at = text[i] === '@';
      i = end;
      if (at) tail = false;
      if (!kept || at || text[end - 1] === ';') continue;
      const semi = itemEnd30(text, i, false);
      // (a declaration alone there is read as the others are: color: red
      // !bad is color: red !important)
      const start = skipSeparators30(text, i);
      if (
        start < semi &&
        hackedDeclarationAt30(text, start) !== null &&
        itemEnd30(text.slice(start, semi), 0, false, true) === -1
      ) {
        declaration(text.slice(start, semi));
        tail = false;
        i = semi + 1;
        continue;
      }
      for (const item of parseBlockContents31(text.slice(i, semi), undefined, true, false)) {
        if (item.decl !== null) declaration(item.text);
        else add(parseRules(item.rule, false, nestedBlocks(protos), false)[0]);
      }
      tail = false;
      i = semi + 1;
      continue;
    }
    const end = itemEnd30(text, i, false);
    const item = text.slice(i, end);
    const brace = name[1].startsWith('--') ? -1 : itemEnd30(item, 0, false, true);
    i = end + 1;
    if (brace === -1 || leading === null) {
      declaration(item);
      continue;
    }
    const close = itemEnd30(item, brace, true);
    const selector = `${name[1]}:${cssTrimEnd30(item.slice(name[0].length, brace))}`;
    // (a block left open runs to the end)
    add({ selector, body: item.slice(brace + 1, blockClosed30 ? close - 1 : close), raw: selector, flat30: true });
    tail = false;
    // (without its priority: color:hover {} margin: 0 !important is margin: 0)
    const after = convertedTail30(item, close);
    if (after !== null) declaration(after.replace(IMPORTANT_END30, ''));
  }
  flush();
  return { leading: own ?? '', rules, items };
}
// The declaration kept after a rule made from a declaration (from i to
// the ;): the first one that starts there or after a {} block, unless a
// {} block follows it too; or null.
function convertedTail30(item, i) {
  for (;;) {
    while (i < item.length && /[ \t\n\r\f]/.test(item[i])) i++;
    if (item.startsWith('/*', i)) {
      const close = item.indexOf('*/', i + 2);
      if (close < 0) return null;
      i = close + 2;
      continue;
    }
    if (i >= item.length) return null;
    const rest = item.slice(i);
    if (declarationAt30(rest, 0) !== null) return itemEnd30(rest, 0, false, true) === -1 ? rest : null;
    const brace = itemEnd30(rest, 0, false, true);
    if (brace === -1) return null;
    i += itemEnd30(rest, brace, true);
  }
}
// A declaration's start at i: a name (an identifier, escapes read
// loosely), white space and comments, and its colon; or null.
const DECLARATION30 =
  /((?:--|-?(?:[A-Za-z_\u0080-\uffff]|\\[^\n\r\f]))(?:[\w\u0080-\uffff-]|\\[^\n\r\f])*)(?:[ \t\n\r\f]|\/\*[\s\S]*?\*\/)*:/y;
function declarationAt30(text, i) {
  DECLARATION30.lastIndex = i;
  return DECLARATION30.exec(text);
}
// The same after one of the old hack characters or none (*color, $color,
// #color, +color, /color; not **color or * color): jsdom 29 and 30 read
// such an item as a declaration (not valid) in a rule's tail and in
// insertRule().
const NAME_HACKS30 = '*$#+/';
const hackedDeclarationAt30 = (text, i) => declarationAt30(text, NAME_HACKS30.includes(text[i]) ? i + 1 : i);
const cssTrimEnd30 = (t) => t.replace(/[ \t\n\r\f]+$/, '');
const IMPORTANT_END30 = /![ \t\n\r\f]*important[ \t\n\r\f]*$/i;
const CLOSERS30 = { '(': ')', '[': ']', '{': '}' };
// i past white space, comments and ;.
function skipSeparators30(text, i) {
  while (i < text.length) {
    const c = text[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f' || c === ';') i++;
    else if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      i = close < 0 ? text.length : close + 2;
    } else break;
  }
  return i;
}
// Where an item starting at i ends: at its ; (its index; the text's
// length when none), strings, comments, url() tokens and brackets
// skipped. atRule: past the ; or the } of its first {} block
// (blockClosed30: whether that } was found). brace: the index of its
// first { instead (-1 when none).
let blockClosed30 = false;
// The index after the string whose quote is at i: past its closing quote,
// at the line break that ends it unescaped, or the end (an escaped CRLF is
// one line break).
function stringEnd30(text, i) {
  const quote = text[i];
  for (let k = i + 1; k < text.length; k++) {
    const c = text[k];
    if (c === '\\') k += text[k + 1] === '\r' && text[k + 2] === '\n' ? 2 : 1;
    else if (c === quote) return k + 1;
    else if (c === '\n' || c === '\r' || c === '\f') return k;
  }
  return text.length;
}
function itemEnd30(text, i, atRule, brace = false) {
  const open = [];
  blockClosed30 = false;
  for (let k = i; k < text.length; k++) {
    const c = text[k];
    const url = c === '(' ? urlTokenEnd(text, k) : -1;
    if (url !== -1) k = url - 1;
    else if (c === '\\') k++;
    else if (c === '"' || c === "'") k = stringEnd30(text, k) - 1;
    else if (c === '/' && text[k + 1] === '*') {
      const close = text.indexOf('*/', k + 2);
      if (close < 0) break;
      k = close + 1;
    } else if (Object.hasOwn(CLOSERS30, c)) {
      if (brace && c === '{' && open.length === 0) return k;
      open.push(CLOSERS30[c]);
    } else if (c === ')' || c === ']' || c === '}') {
      if (open[open.length - 1] === c) open.pop();
      if (atRule && c === '}' && open.length === 0) {
        blockClosed30 = true;
        return k + 1;
      }
    } else if (c === ';' && open.length === 0) return atRule ? k + 1 : k;
  }
  return brace ? -1 : text.length;
}
// CSS Nesting in jsdom 27.1 to 28 (@acemir/cssom; black box, 27.1.0 to
// 28.1.0): a style rule's block, the block of a group rule in one, and
// an @scope rule's hold rules: style rules, and the at-rules in AT28
// (other at-rules and all statements dropped). In a style rule's block each selector without
// & gets & before it (comments gone, white space trimmed, empty entries
// left out); in a group rule's block only after declarations or when the
// list does not start with ., #, [ or *; in an @scope rule's block none.
// Declarations before the first rule of a style rule's block are its
// own (an @keyframes rule ends none: @keyframes k {} color: red has
// color); the others are CSSNestedDeclarations, one for each run between
// rules (also when none is valid). In a style rule's block, a rule whose
// selector, made relative, starts with &, white space and ., : or a
// backslash, an @page rule, and a rule dropped, drop the declarations
// after it up to the next block of a group rule in GROUPS28 (.b {}
// margin: 0 and & .b {} margin: 0 have no margin, &.b {} margin: 0 and
// .b & {} margin: 0 have); there, a ; in what precedes a block drops
// that rule (.b {} x; .c {} .d {} keeps .d). An item that is no
// declaration (x, : 1) drops the item after it, unless it comes right
// after a rule; an empty one does that only right after a rule (&.b {};
// margin: 0 has no margin).
const AT28 = new Set([
  'media',
  'supports',
  'container',
  'layer',
  'starting-style',
  'scope',
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  '-o-keyframes',
  'page',
]);
const GROUPS28 = new Set(['media', 'supports', 'container', 'layer', 'starting-style', 'scope']);
// The at-rule names jsdom 27.1 to 28 know, as written (black box 27.4.0
// and 28.1.0; #430): the rules they read, and the ones they drop
// (@namespace in a block, @property, @scope with no selector). Any other
// (@MEDIA, @Media, @foo, @font-feature-values) is read as a style rule
// when its block has a block in it, the at-rule text its selector, and
// is dropped otherwise (unknown28).
const KNOWN28 = new Set([
  ...AT28,
  '-ms-keyframes',
  'font-face',
  'import',
  'namespace',
  'counter-style',
  '-moz-document',
  'property',
]);
// (any vendor prefix, in any case, before keyframes: @-WebKit-keyframes
// and @-x-keyframes are keyframes rules, @-webkit-KEYFRAMES is not)
const PREFIXED_KEYFRAMES28 = /^-\w+-keyframes$/;
const known28 = (name) => KNOWN28.has(name) || PREFIXED_KEYFRAMES28.test(name);
// The name as written of an at-rule record, if jsdom 27.1 to 28 do not
// know it (null if they do).
const writtenAt28 = (record) => /^@([\w-]*)/.exec(record.raw ?? `@${record.at}`)?.[1] ?? '';
function unknown28(record) {
  const name = writtenAt28(record);
  return known28(name) ? null : name;
}
// Whether a block has a { outside strings and comments.
function hasBlock28(body) {
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '{') return true;
    if (c === '"' || c === "'" || (c === '/' && body[i + 1] === '*')) i = skipToken(body, i) - 1;
    else if (c === '\\') i++;
  }
  return false;
}
// How a block of declarations in a sheet is read: 'sheet28' in jsdom 27.1
// to 28, where an item that is no declaration runs on into the next one
// (css.js parseInto; #430).
const sheetContext = (protos) => (ACEMIR_RULES.has(protos.CSSRule) ? 'sheet28' : 'sheet');
const DROPS_TAIL28 = /^&[ \t\n\r\f]+[.:\\]/;
const ABSOLUTE28 = /^[.#[*]/;
// Whether rule's block is read as nesting in jsdom 27.1 to 28: a group
// rule in a style rule (past other group rules), or an @scope rule and
// those in it.
function nesting28(protos, rule) {
  if (!ACEMIR_RULES.has(protos.CSSRule)) return false;
  for (let r = rule; r !== null; r = r[S].parentRule) if (isStyleRule(r) || isA(r, 'CSSScopeRule')) return true;
  return false;
}
// Whether the nearest style or @scope rule from rule up is a style rule:
// an unknown at-rule read as a style rule gets & before its text there,
// through group rules (.a { @media x { @foo y {} } } is & @foo y) but not
// through @scope (black box 27.4.0, 28.1.0; #443 review).
function styleAbove28(rule) {
  for (let r = rule; r !== null; r = r[S].parentRule) {
    if (isStyleRule(r)) return true;
    if (isA(r, 'CSSScopeRule')) return false;
  }
  return false;
}
// Whether rule is in an @scope rule (where no selector drops the
// declarations after it: @scope (.a) { .b { .c {} margin: 0 } } keeps
// margin).
function inScope28(rule) {
  for (let r = rule; r !== null; r = r[S].parentRule) if (isA(r, 'CSSScopeRule')) return true;
  return false;
}
// A nested selector list as jsdom 27.1 to 28 write it, or null when it
// has nothing but empty entries.
function nestedSelector28(prelude, relative) {
  const parts = selectorParts(stripComments(prelude))
    .map(cssTrim)
    .filter((part) => part !== '');
  if (parts.length === 0) return null;
  return parts.map((part) => (relative && !part.includes('&') ? `& ${part}` : part)).join(', ');
}
// Whether a group rule in a nested style rule's block holds a style rule
// (such a nested rule is dropped: .a { .x { @media screen { .b {} } } }
// has no .x).
function groupsHoldStyle28(rules) {
  for (const rule of rules) {
    if (isStyleRule(rule) || !rule[S].rules) continue;
    if (rule[S].rules.some((r) => isStyleRule(r) || (r[S].rules && groupsHoldStyle28([r])))) return true;
  }
  return false;
}
// style: whether the block is a style rule's (its leading declarations
// its own). Returns { leading, rules }, or null for a nested style rule
// that is dropped (groupsHoldStyle28).
function nestedBlock28(protos, body, sheet, parent, style) {
  const text = body ?? '';
  const rules = [];
  const scope = isA(parent, 'CSSScopeRule');
  // (an @scope rule's block outside style rules: a run an at-rule ends is
  // left out, @scope (.a) { color: red; @layer x; } has none)
  let topScope = scope;
  for (let r = parent; topScope && r !== null; r = r[S].parentRule) if (isStyleRule(r)) topScope = false;
  let own = style ? '' : null;
  let leading = style; // own declarations still read
  let run = null; // the open CSSNestedDeclarations' text
  let afterRule = false; // the last item was a rule
  let declared = false; // the last item was a declaration (or none)
  let skip = false; // the next item is dropped
  let dropping = false; // declarations dropped (a style rule's block)
  let tainted = false; // a ; since the last block, while dropping
  // (a group rule's block before its first item: x; .b {} keeps & .b)
  let fresh = !style;
  // (a run that an at-rule ends has no parentRule: .a { &.b {} margin: 0;
  // @layer x; }; black box 27.4.0, 28.1.0)
  // (one with no valid declaration that a style rule ends is left out:
  // .b {} bogus: 1; .c {}; black box 27.4.0, 28.1.0)
  const flush = (atRule = false, styleRule = false) => {
    if (run !== null) {
      const rule = nestedDeclarations(protos, run, sheet, parent, !styleRule);
      if (rule !== null && atRule) rule[S].parentRule = null;
      if (rule !== null && !(atRule && topScope)) rules.push(rule);
    }
    run = null;
  };
  const declare = (item) => {
    if (leading && run === null) own += own === '' ? item : `;${item}`;
    else run = run === null ? item : `${run};${item}`;
  };
  // (a group rule's or style rule's record, made a rule; atRule: an
  // at-rule's)
  const add = (record, atRule = false) => {
    const rule = record === undefined ? null : createRule(protos, record, sheet, parent);
    flush(atRule, !atRule);
    afterRule = true;
    declared = false;
    if (rule === null) return null;
    rules.push(rule);
    return rule;
  };
  let i = 0;
  for (;;) {
    while (i < text.length && /[ \t\n\r\f]/.test(text[i])) i++;
    if (text.startsWith('/*', i)) {
      const close = text.indexOf('*/', i + 2);
      i = close < 0 ? text.length : close + 2;
      continue;
    }
    if (i >= text.length) break;
    if (text[i] === ';') {
      i++;
      if (afterRule) skip = true;
      afterRule = false;
      if (dropping) tainted = true;
      continue;
    }
    if (text[i] === '@') {
      const end = itemEnd30(text, i, true);
      const record = parseRules(text.slice(i, end), false, nestedBlocks(protos), false)[0];
      const written = /^@([\w-]*)/.exec(text.slice(i))[1];
      // (a name jsdom does not know, as written: a style rule, or dropped;
      // KNOWN28)
      const unknown = !known28(written);
      const at = unknown ? '' : written.toLowerCase();
      const block = text[end - 1] !== ';' && blockClosed30;
      i = end;
      tainted = false;
      skip = false;
      fresh = false;
      // (an @scope rule outside style rules also keeps @font-face rules
      // and @layer statements)
      // (keyframes with any vendor prefix too, as at the top; #443 review)
      let kept = block
        ? AT28.has(at) || PREFIXED_KEYFRAMES28.test(at) || (topScope && at === 'font-face')
        : topScope && at === 'layer';
      if (unknown) kept = block && record !== undefined && hasBlock28(record.body ?? '');
      if (!kept) {
        // (a statement or an at-rule dropped: the run ends)
        flush(true);
        continue;
      }
      if (add(record, true) !== null && !at.endsWith('keyframes')) leading = false;
      if (GROUPS28.has(at)) dropping = false;
      else if (at === 'page' && style) dropping = true;
      continue;
    }
    // (one scan to the first { or ; at the top level, so a long run of
    // rules is read in linear time)
    const stop = itemEnd30(text, i, false, true);
    const brace = stop !== -1 && text[stop] === '{' ? stop - i : -1;
    const end = stop === -1 ? text.length : stop;
    if (brace === -1) {
      // (a declaration, or an item that is none)
      const item = text.slice(i, end);
      i = end + 1;
      if (dropping) {
        tainted = true;
        continue;
      }
      if (skip) {
        skip = false;
        if (run === null && !leading) run = '';
        afterRule = false;
        continue;
      }
      if (declarationAt30(item, 0) !== null) declare(item);
      else if (!afterRule && !fresh) skip = true;
      afterRule = false;
      fresh = false;
      declared = true;
      continue;
    }
    // (a style rule)
    const close = itemEnd30(text, i + brace, true);
    const closed = blockClosed30;
    const prelude = text.slice(i, i + brace);
    const ruleBody = text.slice(i + brace + 1, closed ? close - 1 : close);
    i = close;
    fresh = false;
    if (skip || tainted) {
      skip = false;
      tainted = false;
      flush();
      afterRule = true;
      declared = false;
      if (style) dropping = true;
      continue;
    }
    const written = cssTrim(stripComments(prelude));
    const relative = style || (!scope && (declared || !ABSOLUTE28.test(written)));
    const selector = nestedSelector28(prelude, relative);
    const rule = selector === null ? null : add({ selector, body: ruleBody });
    if (selector === null) {
      flush();
      afterRule = true;
      declared = false;
    }
    if (rule !== null) leading = false;
    if (style && (rule === null || (DROPS_TAIL28.test(selector) && !inScope28(parent)))) dropping = true;
  }
  flush();
  if (style && parent[S].parentRule !== null && isStyleRule(parent[S].parentRule) && groupsHoldStyle28(rules))
    return null;
  return { leading: own ?? '', rules };
}
// A nested style rule's selector list with & before each selector that
// has none (outside strings, comments and escapes): .b, > .c is & .b, & >
// .c. A list with an empty entry (.b, or a comment alone) is left as it
// is, which ruleSelector31 refuses.
function nestedSelector31(text) {
  const parts = selectorParts(text);
  if (parts.some((part) => cssTrim(stripComments(part)) === '')) return text;
  return parts.map((part) => (hasNestingSelector(part) ? part : `& ${cssTrim(part)}`)).join(',');
}
// text split at its commas outside strings, comments, escapes, ( and [.
function selectorParts(text) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = stringEnd(text, i) - 1;
    else if (c === '/' && text[i + 1] === '*') {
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
function hasNestingSelector(text) {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '"' || c === "'") i = stringEnd(text, i) - 1;
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) return false;
      i = end + 1;
    } else if (c === '&') return true;
  }
  return false;
}

function functionBody31(protos, body, sheet, parent) {
  const rules = [];
  let run = '';
  const flush = () => {
    const rule = run === '' ? null : functionDeclarations(protos, run, sheet, parent);
    run = '';
    if (rule !== null) rules.push(rule);
  };
  for (const item of parseBlockContents31(body ?? '', 'result')) {
    // (a ; between them, none after the last: --x: [a at the end of the
    // sheet is [a], as parsed; #353 review)
    if (item.decl !== null) {
      run += run === '' ? item.text : `;${item.text}`;
      continue;
    }
    const [record] = parseRules(item.rule, false, nestedBlocks(protos), true);
    const rule = record === undefined ? null : functionCondition(protos, record, sheet, parent);
    if (rule === null) continue;
    flush();
    rules.push(rule);
  }
  flush();
  return rules;
}
function functionCondition(protos, record, sheet, parent) {
  if (record.body === null || !FUNCTION_CONDITIONS.has(record.at)) return null;
  const rule = createRule(protos, { ...record, body: '' }, sheet, parent);
  if (rule === null) return null;
  rule[S].functionBody = true;
  rule[S].rules = functionBody31(protos, record.body, sheet, rule);
  return rule;
}
// A CSSFunctionDeclarations of the declarations, or null when none is valid.
function functionDeclarations(protos, text, sheet, parent) {
  const rule = makeRule(protos, 'CSSFunctionDeclarations', sheet, parent, {});
  rule[S].style = declarationBlock(protos.CSSFunctionDescriptors, text, rule);
  return rule[S].style.length === 0 ? null : rule;
}

// (the whole at-keyword: a name character or an escape after it makes
// another name, so @font-feature-valuesé and @font-feature-values\41 are
// unknown rules; #344 review. Its escapes are read: @f\75nction is
// @function, as jsdom 31 reads them; #353 review. A hex escape is all its
// digits, six at most, so the name is read one way only.)
const RAW_AT =
  /^@((?:[\w\u0080-\uffff-]|\\(?:(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{1,5}(?![0-9a-fA-F]))(?:\r\n|[ \t\n\r\f])?|[^\n\r\f0-9a-fA-F]))+)/;
// An at-rule's prelude with its comments (jsdom 31: some are kept where
// they are written; #366): from the rule's text, the prelude as read when
// that has none.
function withComments31(record, prelude) {
  if (record.raw === undefined || !record.raw.includes('/*')) return prelude;
  const keyword = RAW_AT.exec(record.raw);
  return keyword === null ? prelude : cssTrim(record.raw.slice(keyword[0].length));
}
const atName = (m) => readEscapes(m[1]).replace(/[A-Z]+/g, (c) => c.toLowerCase());
const newerRule31 = (at) => (Object.hasOwn(NEWER_RULES31, at) ? NEWER_RULES31[at] : null);

// An @counter-style rule in jsdom 27.1 to 28 (black box 27.4.0 and
// 28.1.0; #430): the name any prelude with no white space (none, "c", 1a
// are kept, a b is no rule), the rule's own data property; the body kept
// as written (comments already left out in a sheet, not by parse()), a
// line feed read as a space, runs of white space outside strings as one,
// trimmed ("a  b" stays, a:\tb too); no descriptor is read. The body is
// the rule's own data property __props, which its text reads as it is
// (any value, written with String(); #441 review).
function counterStyle28(protos, name, body, sheet, parentRule) {
  if (name === '' || /\s/.test(name)) return null;
  const rule = makeRule(protos, 'CSSCounterStyleRule', sheet, parentRule);
  Object.defineProperty(rule, 'name', { value: name, writable: true, enumerable: true, configurable: true });
  rule.__props = counterBody28(body);
  return rule;
}
// (a quote starts a string anywhere, after a backslash too, if an
// unescaped quote of its kind closes it; inside one a backslash escapes
// the next character. An unmatched quote, as in a comment parse() keeps,
// starts none, and then no later quote of its kind can close: the scan
// from it covers theirs, so each kind is scanned to the end at most once
// and the whole is linear; #441 review)
const SPACE_RUN28 = /\s+/y;
function closingQuote28(text, from, quote) {
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === quote) return i;
  }
  return -1;
}
// A quote never closed in a style sheet in jsdom 27.1 to 28 (black box
// 27.4.0, 28.1.0; #430, #441 review): no quote of its kind follows it, so
// it starts no string, and the sheet is read without it (`content: "x;
// top: 0` is `content: x; top: 0`, `@media "x {` is `@media x {`). In a
// list of rules (the sheet's or a group rule's), a rule with one in its
// selector after the first character, or right after its at-rule's name
// (@med"ia, @media" print), is dropped instead: cut from the text, its
// block too (#445 review). Once a kind is left open no quote of that kind
// follows, so there is at most one of each, and the text is scanned once.
// A text with no quote is returned as it is. outer: the block the text is
// in (STYLE28: declarations in a style rule's).
const LIST28 = 0;
const STYLE28 = 1;
const OTHER28 = 2;
const DECLS28 = 3; // a group rule's in a style rule, or @scope's
const AT_NAME28 = /@([\w-]*)/y;
const AT_NAME_ONLY28 = /^@[\w-]+$/;
// (where insertRule() into a rule starts: declarations in a style or
// @scope rule's block, a rule there as in a group rule there)
function nestedStart28(block, declarations) {
  if (declarations) return STYLE28;
  return block === 'style' || block === 'scope' ? DECLS28 : LIST28;
}
function openQuotes28(text, outer = LIST28) {
  if (!text.includes('"') && !text.includes("'")) return text;
  const blocks = [outer];
  const closes = { '"': true, "'": true };
  let first = -1; // the first character of the current rule's prelude
  let declared = false; // (a ; came after it: a declaration, in DECLS28)
  let drop = -1; // where the rule being dropped starts
  let dropDepth = 0; // (the number of blocks open around it)
  let out = '';
  let from = 0; // (out holds text up to here)
  const cut = (end) => {
    out += text.slice(from, drop);
    from = end;
    drop = -1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    const top = blocks[blocks.length - 1];
    if (c === '{') {
      let kind = top === OTHER28 ? OTHER28 : STYLE28;
      if (first >= 0 && text[first] === '@') {
        AT_NAME28.lastIndex = first;
        const name = AT_NAME28.exec(text)[1];
        if (top === OTHER28 || !GROUPS28.has(name)) kind = OTHER28;
        else if (top === LIST28 && name !== 'scope') kind = LIST28;
        else kind = DECLS28;
      }
      blocks.push(kind);
      first = -1;
      declared = false;
    } else if (c === '}') {
      // (a } that closes no block is part of the prelude; one that closes
      // the group the dropped rule is in ends it before itself. jsdom
      // also loses a rule after both: not modeled)
      if (blocks.length === 1) continue;
      blocks.pop();
      first = -1;
      declared = false;
      if (drop >= 0 && blocks.length < dropDepth) cut(i);
      else if (drop >= 0 && blocks.length === dropDepth) cut(i + 1);
    } else if (c === ';') {
      if ((top !== LIST28 && top !== DECLS28) || (first >= 0 && text[first] === '@')) {
        first = -1;
        if (drop >= 0 && blocks.length === dropDepth) cut(i + 1);
      } else if (top === DECLS28 && first >= 0) {
        // (a declaration: what follows starts a rule of its own, #445 review)
        first = -1;
        declared = true;
      }
    } else if (c === '"' || c === "'") {
      const end = closes[c] ? closingQuote28(text, i + 1, c) : -1;
      if (end >= 0) {
        if (first < 0) first = i;
        i = end;
        continue;
      }
      closes[c] = false;
      if (drop >= 0) continue;
      const at = first >= 0 && text[first] === '@';
      const atName = at && AT_NAME_ONLY28.test(text.slice(first, i));
      const list = (top === LIST28 || top === DECLS28) && !declared;
      // (in a style rule's block an at-rule whose name jsdom knows is
      // dropped too, @media" print; keyframes and one it does not know,
      // @keyframes" k, @fo"o, are read without the quote; #445 review)
      const name = atName ? text.slice(first + 1, i) : '';
      // (keyframes keep their rule anywhere, @keyframes" k; in a style
      // rule's group, as in its block, so does a name jsdom does not know,
      // read as a style rule there: #445 review)
      const keyframes = name === 'keyframes' || PREFIXED_KEYFRAMES28.test(name);
      const known = top !== OTHER28 && known28(name) && !keyframes;
      const listed = list && (!at || (atName && top === LIST28));
      if (first >= 0 && !keyframes && (listed || known)) {
        drop = first;
        dropDepth = blocks.length;
      } else {
        out += text.slice(from, i);
        from = i + 1;
      }
    } else if (c === '\\') {
      if (first < 0) first = i;
      i++;
    } else if (first < 0 && c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r' && c !== '\f') first = i;
  }
  if (drop >= 0) cut(text.length);
  return from === 0 ? text : out + text.slice(from);
}
function counterBody28(body) {
  const text = body.replaceAll('\n', ' ');
  const closes = { '"': true, "'": true };
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (closes[c] === true) {
      const end = closingQuote28(text, i + 1, c);
      if (end !== -1) {
        out += text.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      closes[c] = false;
    }
    SPACE_RUN28.lastIndex = i;
    const run = SPACE_RUN28.exec(text);
    if (run !== null && run[0].length > 1) {
      out += ' ';
      i += run[0].length;
    } else {
      out += c;
      i++;
    }
  }
  return out.trim();
}
// CSSCounterStyleRule.prototype.parse (jsdom 27.1.0 to 28; black box
// 27.4.0, 28.1.0, #441 review): matches its argument, not checked or
// converted (a number or object throws cssText.match's TypeError), for
// @counter-style, white space, a name with no white space or {, and a
// block up to the last } (anywhere in it, case and all: prefix
// @counter-style d {} is read, d/**/e is the name as written, d{a:{b}}
// is d with a:{b}); otherwise nothing changes. It
// sets the name and body (__props) of any object it is called on; a
// plain function named value.
// (only the first header can match: the body runs to the last }, so a
// later header whose { comes after it fails too; one scan, not one per
// header; #441 review)
const COUNTER_HEAD28 = /@counter-style\s+([^\s{]+)\s*\{/;
function counterStyleParse(cssText) {
  const head = cssText.match(COUNTER_HEAD28);
  if (head === null) return;
  const from = head.index + head[0].length;
  const end = cssText.lastIndexOf('}');
  if (end < from) return;
  this.name = head[1];
  this.__props = counterBody28(cssText.slice(from, end));
  if (this[S] !== undefined) cssomChanges.rev++;
}
Object.defineProperty(counterStyleParse, 'name', { value: 'value' });

// The own length getter and indexed getters of a CSSKeyframesRule in jsdom
// 27.1.0 to 28 (named get, as jsdom's); one getter per index, shared.
function keyframesLength() {
  return this.cssRules.length;
}
Object.defineProperty(keyframesLength, 'name', { value: 'get' });
const KEYFRAME_GETTERS = [];
function keyframeGetter(i) {
  let get = KEYFRAME_GETTERS[i];
  if (get === undefined) {
    get = function () {
      return this.cssRules[i];
    };
    Object.defineProperty(get, 'name', { value: 'get' });
    KEYFRAME_GETTERS[i] = get;
  }
  return get;
}

function keyframe(protos, record, sheet, parentRule) {
  if (record.selector === undefined) return null;
  // (jsdom 27.1 to 28, black box 27.4.0 and 28.1.0; #430: keyText is the
  // selector as written (its comments already left out once: //**/*x*/ is
  // /*x*/), white space outside strings left out, not checked,
  // and the keyframe's own data property: 10% , 20% is 10%,20%, x and
  // 150% are kept; keyOf28)
  if (ACEMIR_RULES.has(protos.CSSRule)) {
    const rule = makeRule(protos, 'CSSKeyframeRule', sheet, parentRule, {});
    Object.defineProperty(rule, 'keyText', {
      value: withoutSpaces28(record.selector),
      writable: true,
      enumerable: true,
      configurable: true,
    });
    rule[S].style = declarationBlock(protos.CSSStyleProperties, record.body, rule, undefined, sheetContext(protos));
    return rule;
  }
  const key = keyText(record.selector);
  if (key === null) return null;
  const rule = makeRule(protos, 'CSSKeyframeRule', sheet, parentRule, { keyText: key });
  rule[S].style = declarationBlock(protos.CSSStyleProperties, record.body, rule, undefined, sheetContext(protos));
  return rule;
}

// The keyframes a CSSKeyframesRule's appendRule(), deleteRule(), findRule()
// and cssText use: in jsdom 27.1.0 to 28 (black box 27.4.0, 28.1.0) its
// cssRules property, which a test can replace with an array or anything
// else (methods the value lacks then throw TypeErrors, as there); the own
// indices keep following the original list (indexKeyframes). Another
// rule's or a sheet's CSSRuleList is that owner's rules, which the two
// then share (black box 27.4.0, 28.1.0: appendRule() and deleteRule()
// change the other keyframes rule's length, indices and text too).
function keyframeRules(rule) {
  const s = rule[S];
  if (ACEMIR_RULES.has(s.protos.CSSRule)) {
    const own = rule.cssRules;
    if (own !== s.ruleList) return own?.[S]?.owner?.rules ?? own;
  }
  return s.rules;
}

// After appendRule() or deleteRule(): the indices of the rule and of the
// keyframes rule whose list it was assigned, if any.
function keyframesChanged(rule) {
  indexKeyframes(rule);
  const shared = ACEMIR_RULES.has(rule[S].protos.CSSRule) ? rule.cssRules?.[S]?.rule : undefined;
  if (shared !== undefined && shared !== rule && shared[S].indexed !== undefined) indexKeyframes(shared);
  cssomChanges.rev++;
}

// The index of the last keyframe of a list (or array-like) with a key.
function findKeyframe(list, key) {
  for (let i = list.length - 1; i >= 0; i--) if (list[i]?.[S]?.keyText === key) return i;
  return -1;
}

// A keyframe selector or keyframes name in jsdom 27.1 to 28: CSS white
// space left out outside strings ("a b" stays, a b is ab; #440 review).
function withoutSpaces28(text) {
  let out = '';
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") {
      let k = i + 1;
      while (k < text.length && text[k] !== c) k += text[k] === '\\' ? 2 : 1;
      i = k;
    } else if (c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f') {
      out += text.slice(start, i);
      start = i + 1;
    }
  }
  return out + text.slice(start);
}

// jsdom 27.1 to 28's: keys compared trimmed and in lower case, from as 0%
// and to as 100% (a whole key only: from,to is not 0%,100%), the
// keyframes' keyText as they have it; findRule() finds the last,
// deleteRule() removes the first (black box 27.4.0, 28.1.0; #430).
function keyOf28(key) {
  // (a falsy key, 0 or null, is the empty one; #440 review)
  const k = String(key || '')
    .trim()
    .toLowerCase();
  if (k === 'from') return '0%';
  return k === 'to' ? '100%' : k;
}
function findKeyframe28(list, select, first) {
  const key = keyOf28(select);
  const n = list.length;
  for (let k = 0; k < n; k++) {
    const i = first ? k : n - 1 - k;
    if (list[i] != null && keyOf28(list[i].keyText) === key) return i;
  }
  return -1;
}

// CSSKeyframesRule's indexed getter: own properties, rebuilt when its
// keyframes change (rare). In jsdom 27.1.0 to 28 (black box 27.4.0,
// 28.1.0) getters of this.cssRules[i], not enumerable.
function indexKeyframes(rule) {
  const s = rule[S];
  const acemir = ACEMIR_RULES.has(s.protos.CSSRule);
  for (let i = 0; i < s.rules.length; i++)
    Object.defineProperty(
      rule,
      i,
      acemir
        ? { get: keyframeGetter(i), enumerable: false, configurable: true }
        : { value: s.rules[i], enumerable: true, configurable: true },
    );
  for (let i = s.rules.length; i < s.indexed; i++) delete rule[i];
  s.indexed = s.rules.length;
}

// A rule taken out of its list no longer belongs to a style sheet; the
// rules inside it keep theirs (black box 27.1.0 to 30.1.3, #120). Before
// jsdom 27.1.0 only its parentRule is reset: its parentStyleSheet stays,
// and so does the sheet an @import rule's style sheet gets when first read
// after (black box 21.1.2 to 27.0.0). `deep` (replaceSync() from jsdom
// 29): the rules inside it no longer belong to the sheet or to their
// parent rules either (black box 29.1.1, 30.1.3).
function detach(rule, deep = false) {
  const s = rule[S];
  s.parentRule = null;
  const legacy = legacyRules(s.protos);
  if (legacy) rule.parentRule = null;
  if (deep) {
    const unsheet = (r) => {
      r[S].sheet = null;
      r[S].parentRule = null;
      if (r[S].rules) for (const child of r[S].rules) unsheet(child);
    };
    unsheet(rule);
    return;
  }
  if (legacy) return;
  if (isImport(rule)) {
    // Its style sheet's parentStyleSheet becomes null; one first read
    // after resolves its href as before (jsdom 29 and 30).
    if (s.styleSheet) s.styleSheet[S].parentSheet = null;
    else if (s.sheet && OWN_CSSOM.has(s.protos.CSSRule)) s.baseURL = sheetBase(s.sheet);
  }
  s.sheet = null;
}

function styleText(style) {
  const text = serializeDeclarations(style);
  return text ? `{ ${text} }` : '{ }';
}

const nested = (list) => {
  const rules = list.filter(written);
  if (rules.length !== 0) return `{\n${rules.map((r) => `  ${ruleText(r)}`).join('\n')}\n}`;
  // (jsdom 27.1 to 28: an empty line for empty CSSNestedDeclarations alone;
  // black box 27.4.0, 28.1.0)
  return list.length !== 0 && ACEMIR_RULES.has(list[0][S]?.protos.CSSRule) ? '{\n  \n}' : '{\n}';
};
// Whether a rule is written in its parent's text: not an empty
// CSSNestedDeclarations (jsdom 29 and 30 keep those; nestedBlock30).
const written = (rule) => rule?.[S] === undefined || !isA(rule, 'CSSNestedDeclarations') || rule[S].style.length !== 0;

// A keyframes name in a sheet, jsdom 31: one identifier or one string,
// read (\61 b is ab, "a b" is a b); an identifier that is a CSS-wide
// keyword, default or none, and an empty string, are no name (null);
// @keyframes a b {} and a/**/b neither (#358, #366).
const KEYFRAMES_IDENT31 = new RegExp(
  String.raw`^(?:--|-?(?:[A-Za-z_\u0080-\uffff]|${ESCAPE31}))(?:[\w\-\u0080-\uffff]|${ESCAPE31})*$`,
);
// (a backslash and a CR LF are one escape, a continuation like a backslash
// and a LF)
const KEYFRAMES_STRING31 = /^(["'])((?:\\(?:\r\n|[\s\S])|(?!\1)[^\\\n\r\f])*)\1$/;
const KEYFRAMES_KEYWORD = /^(?:initial|inherit|unset|revert|revert-layer|default|none)$/i;
const KEYFRAMES_QUOTED28 = /^(?:initial|inherit|unset|revert|revert-layer|none)$/;
function keyframesName31(prelude) {
  const string = KEYFRAMES_STRING31.exec(prelude);
  if (string !== null) {
    const name = readEscapes(string[2]);
    return name === '' ? null : name;
  }
  if (!KEYFRAMES_IDENT31.test(prelude)) return null;
  const name = readEscapes(prelude);
  return KEYFRAMES_KEYWORD.test(name) ? null : name;
}

// Names a counter style cannot have (CSS Counter Styles 3), CSS-wide
// keywords and default too: jsdom 29 and 30 write them as strings.
const COUNTER_KEYWORD = /^(?:none|decimal|disc|square|circle|disclosure-open|disclosure-closed)$/i;
const COUNTER_STRING30 =
  /^(?:none|decimal|disc|square|circle|disclosure-open|disclosure-closed|initial|inherit|unset|revert|revert-layer|default)$/i;

// A keyframes name: an identifier, or a string where an identifier is not
// allowed (CSS-wide keywords, default, none).
function keyframesName(name) {
  if (name === '' || KEYFRAMES_KEYWORD.test(name)) return serializeString(name);
  return escapeIdentifier(name);
}

function ruleText(rule) {
  const s = rule[S];
  switch (Object.getPrototypeOf(rule)) {
    // Empty only from CSSStyleRule.parse() and the cssText setter before jsdom 27.1.0.
    case s.protos.CSSStyleRule:
      if (s.selectorText === '') return '';
      // cssom's (jsdom before 27.1.0): .a {color: red;}
      if (legacyRules(s.protos)) return `${s.selectorText} {${cssomStyle(rule).cssText}}`;
      // (with nested rules, each on a line of its own after its
      // declarations; black box, 31.0.1)
      // (jsdom 29 and 30 too, leaving out an empty CSSNestedDeclarations)
      // (and 27.1 to 28; nestedBlock28)
      if (s.rules.length !== 0 && (OWN_CSSOM.has(s.protos.CSSRule) || ACEMIR_RULES.has(s.protos.CSSRule))) {
        const own = serializeDeclarations(s.style);
        const rules = s.rules.filter(written);
        // (jsdom 27.1 to 28: an empty line when only empty
        // CSSNestedDeclarations are left, .a { &.b {} bogus: 1 } after
        // deleteRule(0); black box 27.4.0)
        const blank = rules.length === 0 && ACEMIR_RULES.has(s.protos.CSSRule) ? '  \n' : '';
        return `${s.selectorText} {\n${own ? `  ${own}\n` : ''}${blank}${rules.map((r) => `  ${ruleText(r)}\n`).join('')}}`;
      }
      return `${s.selectorText} ${styleText(s.style)}`;
    case s.protos.CSSMediaRule:
      return `@media ${s.media[S].list.join(', ')} ${nested(ruleArray(rule))}`;
    // (before jsdom 27.1.0 its own conditionText, which can be assigned)
    case s.protos.CSSSupportsRule:
      return `@supports ${legacyRules(s.protos) ? rule.conditionText : supportsConditionText(s)} ${nested(ruleArray(rule))}`;
    case s.protos.CSSContainerRule:
      return `@container ${s.conditionText} ${nested(ruleArray(rule))}`;
    case s.protos.CSSScopeRule:
      return `@scope ${s.prelude ? `${s.prelude} ` : ''}${nested(s.rules)}`;
    case s.protos.CSSCounterStyleRule: {
      // (jsdom 27.1 to 28: its own name and its body as written)
      if (ACEMIR_RULES.has(s.protos.CSSRule)) return `@counter-style ${rule.name} { ${rule.__props} }`;
      const body = [...s.descriptors].map(([name, value]) => `${name}: ${value};`).join(' ');
      // (jsdom 29 and 30: the name escaped, or a string; an empty block
      // {  })
      if (OWN_CSSOM.has(s.protos.CSSRule) && !RULES31.has(s.protos.CSSRule)) {
        const name = COUNTER_STRING30.test(s.name) ? serializeString(s.name) : escapeIdentifier(s.name);
        return `@counter-style ${name} ${body ? `{ ${body} }` : '{  }'}`;
      }
      return `@counter-style ${s.name} ${body ? `{ ${body} }` : '{ }'}`;
    }
    case s.protos.CSSLayerBlockRule:
      // (an anonymous one: @layer {, from jsdom 27.1.0; jsdom 26 wrote two spaces)
      return `@layer ${s.name || legacyRules(s.protos) ? `${s.name} ` : ''}${nested(ruleArray(rule))}`;
    case s.protos.CSSLayerStatementRule:
      return `@layer ${s.nameList.join(', ')};`;
    case s.protos.CSSImportRule: {
      const media = s.media[S].list.join(', ');
      const layer = s.layerName === null ? '' : s.layerName === '' ? ' layer' : ` layer(${s.layerName})`;
      const supports = s.supportsText === null ? '' : ` supports(${s.supportsText})`;
      return `@import url(${serializeString(s.href)})${layer}${supports}${media ? ` ${media}` : ''};`;
    }
    case s.protos.CSSFontFaceRule:
      // (jsdom 29 and 30: an empty one {  }; #372)
      if (OWN_CSSOM.has(s.protos.CSSRule) && !RULES31.has(s.protos.CSSRule) && s.style.length === 0)
        return '@font-face {  }';
      return `@font-face ${styleText(s.style)}`;
    case s.protos.CSSPageRule: {
      const body = [serializeDeclarations(s.style), ...s.rules.map(ruleText)].filter(Boolean).join(' ');
      return `@page${s.selectorText ? ` ${s.selectorText}` : ''} ${body ? `{ ${body} }` : '{ }'}`;
    }
    case s.protos.CSSMarginRule:
      return `@${s.name} ${styleText(s.style)}`;
    case s.protos.CSSKeyframesRule: {
      // (jsdom 27.1.0 to 28: its own name property, which can be assigned)
      const name = ACEMIR_RULES.has(s.protos.CSSRule) ? String(rule.name) : s.name;
      // (jsdom 27.1 to 28: each keyframe on a line of its own, indented,
      // the vendor prefix and the name as written; #430)
      // (a CSS-wide keyword or none, in lower case, as a string; #440
      // review)
      // (each item's own cssText, whatever cssRules was set to: a plain
      // object's or none, an empty line; null throws, {} has none, and
      // { length: 1, 0: rule } throws; black box 27.4.0, 28.1.0, #440
      // review)
      if (ACEMIR_RULES.has(s.protos.CSSRule)) {
        const written = KEYFRAMES_QUOTED28.test(name) ? serializeString(name) : name;
        // (holes skipped, an empty cssText left out, the lines indented as
        // one block when the list has a length: Array(1) is one empty
        // line; an array-like with a length and no forEach() throws a
        // TypeError; #440 review)
        const list = keyframeRules(rule);
        if (!list.length) return `@${s.at} ${written} {\n}`;
        const lines = [];
        list.forEach((k) => {
          const text = k.cssText;
          if (text !== '') lines.push(text ?? '');
        });
        return `@${s.at} ${written} {\n  ${lines.join('\n  ')}\n}`;
      }
      const frames = keyframeRules(rule).map(ruleText);
      // (jsdom 31: each keyframe on a line of its own, not indented; black
      // box, 31.0.1)
      if (RULES31.has(s.protos.CSSRule))
        return `@keyframes ${keyframesName(name)} {\n${frames.map((f) => `${f}\n`).join('')}}`;
      // (no name: @keyframes  { before jsdom 31; #372)
      return `@keyframes ${name === '' ? '' : keyframesName(name)} { ${frames.join(' ')} }`;
    }
    case s.protos.CSSKeyframeRule:
      // (jsdom 27.1 to 28: its own keyText, as it is)
      if (ACEMIR_RULES.has(s.protos.CSSRule)) return `${rule.keyText} ${styleText(s.style)}`;
      // (jsdom 29 and 30: an empty one {  }, as @font-face; #430)
      if (OWN_CSSOM.has(s.protos.CSSRule) && !RULES31.has(s.protos.CSSRule) && s.style.length === 0)
        return `${s.keyText} {  }`;
      return `${s.keyText} ${styleText(s.style)}`;
    case s.protos.CSSNamespaceRule:
      return `@namespace ${s.prefix ? `${s.prefix} ` : ''}url(${serializeString(s.namespaceURI)});`;
    case s.protos.CSSStartingStyleRule:
      return `@starting-style ${nested(ruleArray(rule))}`;
    case s.protos.CSSFontFeatureValuesRule:
      return fontFeatureValuesText(s.data);
    case s.protos.CSSFontPaletteValuesRule:
      return fontPaletteValuesText(s.data);
    case s.protos.CSSPositionTryRule:
      return `@position-try ${s.name} ${styleText(s.style)}`;
    case s.protos.CSSViewTransitionRule:
      return viewTransitionText(s.data);
    case s.protos.CSSPropertyRule:
      return propertyRuleText(s.data);
    case s.protos.CSSFunctionRule: {
      const rules = ruleArray(rule);
      return `${functionPreludeText31(s.data)} ${rules.length ? `{ ${rules.map(ruleText).join(' ')} }` : '{ }'}`;
    }
    case s.protos.CSSFunctionDeclarations:
    case s.protos.CSSNestedDeclarations:
      return serializeDeclarations(s.style);
    default:
      return '';
  }
}

// --- rule lists and insertRule -------------------------------------------------------

// The rules a sheet or rule's insertRule(), deleteRule() and text use:
// before jsdom 27.1.0 an @media, @supports, @container or @layer rule's own
// cssRules, which a test can replace with an array or with another rule's
// or sheet's list (black box 21.1.2 to 27.0.0: insertions, deletions, text
// and the cascade then use that list, which jsdom's rules then share).
export function ruleArray(owner) {
  const s = owner[S];
  if (s.ruleList !== undefined && Object.hasOwn(owner, 'cssRules') && legacyRules(s.protos)) {
    const own = owner.cssRules;
    if (own !== s.ruleList) {
      if (Array.isArray(own)) return own;
      const shared = own?.[S]?.owner;
      if (shared) return shared.rules;
    }
  }
  return s.rules;
}

// What the cascade read of a rule's own cssRules before jsdom 27.1.0, which
// a test can replace, or change when it is an array, without insertRule()
// or deleteRule() (#120); null for other rules. Only an array's rules are
// kept: changes to a CSSRuleList go through the CSSOM (cssomChanges).
export function ruleListSnapshot(owner) {
  if (!Object.hasOwn(owner, 'cssRules') || !legacyRules(owner[S].protos)) return null;
  const list = owner.cssRules;
  return { owner, list, rules: Array.isArray(list) ? list.slice() : null };
}

// Whether a snapshot's list was replaced or, for an array, changed at any
// index (a deleted one included: delete leaves the length as it was).
export function ruleListChanged(snapshot) {
  const list = snapshot.owner.cssRules;
  if (list !== snapshot.list) return true;
  const rules = snapshot.rules;
  if (rules === null) return false;
  if (list.length !== rules.length) return true;
  for (let i = 0; i < rules.length; i++) if (list[i] !== rules[i]) return true;
  return false;
}

function cssRuleList(owner) {
  const s = owner[S];
  if (!s.ruleList) {
    s.ruleList = liveList(s.protos.CSSRuleList, () => s.rules);
    s.ruleList[S].protos = s.protos;
    s.ruleList[S].owner = s;
    s.ruleList[S].rule = owner;
  }
  return s.ruleList;
}

// CSSOM's insert a CSS rule. `nested` for a grouping rule's list, where
// @import and @namespace rules are not allowed.
function insertRule(owner, text, index, sheet, parentRule, nested) {
  const s = owner[S];
  const list = ruleArray(owner);
  const i = index === undefined ? 0 : index >>> 0;
  if (RULES31.has(s.protos.CSSRule)) return insertRule31(owner, String(text), i, sheet, parentRule, nested);
  if (OWN_CSSOM.has(s.protos.CSSRule)) return insertRule30(owner, String(text), i, sheet, parentRule, nested);
  if (ACEMIR_RULES.has(s.protos.CSSRule)) return insertRule28(owner, String(text), i, sheet, parentRule, nested);
  if (i > list.length)
    throw domError(`The index provided (${i}) is larger than the maximum index (${list.length}).`, 'IndexSizeError');
  if (legacyRules(s.protos)) {
    const t = String(text);
    const at = legacyBreak(t, LEGACY_JSDOM.get(s.protos.CSSRule));
    if (at !== -1) throw legacyError(t, at);
  }
  const record = parseOneRule(String(text), s.protos);
  const rule = record && createRule(s.protos, record, sheet, parentRule);
  if (!rule) throw domError(`Failed to parse the rule '${text}'.`, 'SyntaxError');
  if (isImport(rule)) rule[S].inserted = true;
  const before = list.slice(0, i);
  const after = list.slice(i);
  if (
    (nested && (isImport(rule) || isNamespace(rule))) ||
    (isImport(rule) && before.some((r) => !isImport(r))) ||
    (isNamespace(rule) && (before.some((r) => !isImport(r) && !isNamespace(r)) || after.some(isImport))) ||
    (!isImport(rule) && !isNamespace(rule) && after.some((r) => isImport(r) || isNamespace(r)))
  ) {
    throw domError('Cannot insert the rule at this position.', 'HierarchyRequestError');
  }
  if (isNamespace(rule) && list.some((r) => !isImport(r) && !isNamespace(r))) {
    throw domError('Cannot insert a @namespace rule into a list with other rules.', 'InvalidStateError');
  }
  list.splice(i, 0, rule);
  cssomChanges.rev++;
  ruleListsChanged(s.protos);
  return i;
}

// jsdom 29 and 30's (black box, 29.1.1 and 30.1.3): their messages; the
// index checked first in a rule, after the rule is read in a sheet; in a
// sheet, an @import only after @import rules and @layer statements, an
// @namespace anywhere while the others are only those, an @layer
// statement anywhere, any other rule only after the @import and
// @namespace rules. Where a style rule's block reads them (nesting30),
// declarations that are no rule are a CSSNestedDeclarations, and an
// @font-face rule is refused. The rule is read as at the top level, its
// parent set after (.a's insertRule('@media print { .z {} }') has .z).
function insertRule30(owner, text, i, sheet, parentRule, nested) {
  const s = owner[S];
  const list = ruleArray(owner);
  const range = () => domError('Index is out of range.', 'IndexSizeError');
  if (nested && i > list.length) throw range();
  const record = parseOneRule(text, s.protos);
  let rule = record && createRule(s.protos, record, sheet, null);
  const style = parentRule !== null && nesting30(s.protos, parentRule);
  if (!rule && style) rule = insertedDeclarations30(s.protos, text, sheet, parentRule);
  if (!rule) throw domError('Failed to parse the rule.', 'SyntaxError');
  if (i > list.length) throw range();
  rule[S].parentRule = parentRule;
  const hierarchy = (message) => domError(message, 'HierarchyRequestError');
  if (nested && isImport(rule)) throw hierarchy('@import rules are not allowed inside grouping rules.');
  if (nested && isNamespace(rule)) throw hierarchy('@namespace rules are not allowed inside grouping rules.');
  if (style && isA(rule, 'CSSFontFaceRule')) throw hierarchy('@font-face rules are not allowed inside style rules.');
  const before = list.slice(0, i);
  const prefix = (r) => isImport(r) || isNamespace(r);
  if (isImport(rule)) {
    if (before.some((r) => !isImport(r) && !isLayerStatement(r)))
      throw hierarchy('@import rules must precede all other rules.');
    rule[S].inserted = true;
  } else if (isNamespace(rule)) {
    if (list.some((r) => !prefix(r) && !isLayerStatement(r)))
      throw domError('Cannot insert @namespace rule when other rules exist.', 'InvalidStateError');
  } else if (!isLayerStatement(rule) && list.slice(i).some(prefix))
    throw hierarchy('Cannot insert a rule before @import or @namespace rules.');
  list.splice(i, 0, rule);
  cssomChanges.rev++;
  ruleListsChanged(s.protos);
  return i;
}
// The interface jsdom 27.1 to 28 name in a rule's insertRule() and
// deleteRule() messages (CSSGroupingRule in 29 and 30's).
const LIST_OWNERS28 = [
  'CSSStyleRule',
  'CSSMediaRule',
  'CSSSupportsRule',
  'CSSContainerRule',
  'CSSLayerBlockRule',
  'CSSScopeRule',
  'CSSStartingStyleRule',
];
const listOwner28 = (owner) =>
  isA(owner, 'CSSStyleSheet')
    ? 'CSSStyleSheet'
    : (LIST_OWNERS28.find((iface) => isA(owner, iface)) ?? 'CSSGroupingRule');
const ruleListFail28 = (owner, method, message, name) =>
  domError(`Failed to execute '${method}' on '${listOwner28(owner)}': ${message}`, name);
// The block a rule's list is in, for jsdom 27.1 to 28's insertRule():
// 'style' (a style rule's, or a group rule's in one), 'scope' (an @scope
// rule's own, outside style rules) or 'group' (a group rule in an @scope
// rule's block too: @scope (.s) { @media all {} }'s @media refuses an
// @import as a group rule; #433 review).
function listBlock28(rule) {
  for (let r = rule; r !== null; r = r[S].parentRule) if (isStyleRule(r)) return 'style';
  return isA(rule, 'CSSScopeRule') ? 'scope' : 'group';
}
// The text a rule's list names when it reads no rule: trimmed, a leading
// comment left out (/*a*/ /*b*/ x names /*b*/ x).
function unreadText28(text) {
  const t = cssTrim(text);
  const end = t.startsWith('/*') ? t.indexOf('*/', 2) : -1;
  return end === -1 ? t : cssTrim(t.slice(end + 2));
}
// The at-rules a style rule's list does not read in jsdom 27.1 to 28
// (an @font-face rule there is refused).
const UNREAD_IN_STYLE28 = new Set(['import', 'namespace', 'counter-style']);

// jsdom 27.1 to 28's (black box, 27.4.0 and 28.1.0, @acemir/cssom): their
// messages, on the sheet's or the rule's interface; the index checked
// first; in a sheet, an @import only after @import rules, an @namespace
// anywhere while the others are only those and @layer statements, an
// @layer statement anywhere, any other rule only after the @import and
// @namespace rules. In a rule's list: no @layer statement; @import and
// @namespace refused in a group rule, not read in a style rule's or
// @scope rule's block; where a style rule's block reads it, a style
// rule's selector relative to it, an @font-face rule refused and an
// @counter-style rule not read. A group rule outside those ignores text
// after the rule with no block in it (.q {} color: green inserts .q).
function insertRule28(owner, text, i, sheet, parentRule, nested) {
  const s = owner[S];
  const list = ruleArray(owner);
  const fail = (message, name) => ruleListFail28(owner, 'insertRule', message, name);
  if (i > list.length)
    throw fail(`The index provided (${i}) is larger than the maximum index (${list.length}).`, 'IndexSizeError');
  const written = text;
  const unread = () => fail(`Failed to parse the rule '${nested ? unreadText28(written) : written}'.`, 'SyntaxError');
  const block = nested ? listBlock28(parentRule) : null;
  // (a quote never closed, openQuotes28: refused by a sheet, left out in
  // a rule, where a selector with one is refused, as in a list of rules,
  // and declarations, text with no { where they are read, without it)
  const declarations = (block === 'style' || block === 'scope') && !text.includes('{');
  if (nested) text = openQuotes28(text, nestedStart28(block, declarations));
  else if (openQuotes28(text) !== text) throw unread();
  let record = parseOneRule(text, s.protos);
  if (record === null && block === 'group') {
    const records = parseRules(text, true, nestedBlocks(s.protos), false);
    if (records.length > 0 && !records[0].invalid && records.slice(1).every((r) => r.invalid)) record = records[0];
  }
  // (as written after a leading comment: @font/**/-face is not read,
  // @font-facex is refused; #433 review)
  if (block === 'style' && unreadText28(text).startsWith('@font-face'))
    throw fail(
      'Only conditional nested group rules, style rules, @scope rules, @apply rules, and nested declaration rules may be nested.',
      'HierarchyRequestError',
    );
  // (in a style rule's or @scope rule's block, text that is no rule and
  // has no block is declarations, at least one valid: a
  // CSSNestedDeclarations)
  if (record === null && (block === 'style' || block === 'scope') && !text.includes('{')) {
    const declarations = nestedDeclarations(s.protos, declarationItems28(text), sheet, parentRule);
    if (declarations === null) throw unread();
    // (its style's parentRule null)
    declarations[S].styleParentHidden = true;
    return insertListRule28(owner, list, i, declarations);
  }
  if (record === null) throw unread();
  // (the name as written: one jsdom does not know, as @IMPORT, is no
  // @import here either; #443 review)
  const at = record.at === undefined || unknown28(record) === null ? record.at?.toLowerCase() : '';
  if (nested && at === 'layer' && record.body === null) throw unread();
  if (block === 'group' && (at === 'import' || at === 'namespace'))
    throw fail(`'@${at}' rules cannot be inserted inside a group rule.`, 'HierarchyRequestError');
  if (block !== null && block !== 'group' && (at === 'import' || at === 'namespace')) throw unread();
  if (block === 'style' && UNREAD_IN_STYLE28.has(at)) throw unread();
  if (block === 'style' && at === undefined) {
    const selector = nestedSelector28(record.raw ?? record.selector, true);
    if (selector === null) throw unread();
    record = { ...record, selector, raw: selector };
  }
  // (in a group rule outside style rules, read as at the top level, its
  // parent set after: @scope (.s) { @media all {} }'s @media takes no
  // declarations into an @supports rule inserted there; #433 review)
  const rule = createRule(s.protos, record, sheet, block === 'group' ? null : parentRule);
  if (!rule) throw unread();
  rule[S].parentRule = parentRule;
  if (!nested) {
    const hierarchy = () => fail('Failed to insert the rule.', 'HierarchyRequestError');
    const before = list.slice(0, i);
    const prefix = (r) => isImport(r) || isNamespace(r);
    if (isImport(rule)) {
      if (before.some((r) => !isImport(r))) throw hierarchy();
      rule[S].inserted = true;
    } else if (isNamespace(rule)) {
      if (list.slice(i).some(isImport)) throw hierarchy();
      if (list.some((r) => !prefix(r) && !isLayerStatement(r)))
        throw fail('Failed to insert the rule.', 'InvalidStateError');
    } else if (!isLayerStatement(rule) && list.slice(i).some(prefix)) throw hierarchy();
  }
  return insertListRule28(owner, list, i, rule);
}
// The declarations jsdom 27.1 to 28's insertRule() reads from text that
// is no rule: up to the first } outside comments, strings and url(), in
// items split at each ; there, brackets or not (margin: (0; color: green
// has color); an item with an unclosed ( or [ is left out.
function declarationItems28(text) {
  const items = [];
  let from = 0;
  let i = 0;
  const item = (end) => {
    const t = text.slice(from, end);
    let depth = 0;
    for (let k = 0; k < t.length;) {
      const next = skipToken(t, k);
      if (next > k) {
        k = next;
        continue;
      }
      if (t[k] === '(' || t[k] === '[') depth++;
      else if ((t[k] === ')' || t[k] === ']') && depth > 0) depth--;
      k++;
    }
    if (depth === 0) items.push(t);
  };
  while (i < text.length && text[i] !== '}') {
    if (text[i] === ';') {
      item(i);
      from = i + 1;
      i++;
      continue;
    }
    const next = skipToken(text, i);
    i = next > i ? next : i + 1;
  }
  item(Math.min(i, text.length));
  return items.join(';');
}
function insertListRule28(owner, list, i, rule) {
  list.splice(i, 0, rule);
  cssomChanges.rev++;
  ruleListsChanged(owner[S].protos);
  return i;
}

// Declarations insertRule() adds to a style rule's block in jsdom 29 and
// 30: each item up to a ; a name and a colon (x or .q is none of them),
// the name after an old hack character or none (hackedDeclarationAt30),
// at least one valid; or null.
function insertedDeclarations30(protos, text, sheet, parent) {
  const items = [];
  let i = 0;
  for (;;) {
    i = skipSeparators30(text, i);
    if (i >= text.length) break;
    if (hackedDeclarationAt30(text, i) === null) return null;
    const end = itemEnd30(text, i, false);
    items.push(text.slice(i, end));
    i = end + 1;
  }
  return items.length === 0 ? null : nestedDeclarations(protos, items.join(';'), sheet, parent);
}

// jsdom 31's (black box, 31.0.1): its messages; the index checked first;
// the rule parsed with <!-- and --> as tokens; @layer statements may come
// before @import and @namespace rules, though after them only where
// nothing else is before (a sheet's leading ones).
function insertRule31(owner, text, i, sheet, parentRule, nested) {
  const s = owner[S];
  const list = ruleArray(owner);
  if (i > list.length)
    throw domError(`Cannot insert a rule at index ${i} in a list of ${list.length} rules.`, 'IndexSizeError');
  if (s.functionBody === true) return insertFunctionRule31(owner, text, i, sheet, parentRule);
  const records = parseRules(text, true, nestedBlocks(s.protos), true, false);
  if (records.length === 0) throw domError('Cannot parse missing rule', 'SyntaxError');
  // (the first rule read before what follows it: {} a{} is invalid)
  const [record] = records;
  let rule = record.invalid ? null : createRule(s.protos, record, sheet, parentRule);
  // (CSS Nesting 1: where declarations are read, text that is no rule may
  // be declarations, a CSSNestedDeclarations: color: green; .q {} is
  // color: green; bogus: 1 none)
  const context = parentRule === null ? null : nestingContext31(parentRule);
  if (!rule && context !== null && records.length === 1) rule = nestedDeclarations(s.protos, text, sheet, parentRule);
  else if (
    rule &&
    isStyleRule(context) &&
    (record.body === null || (record.at !== undefined && !NESTED_AT31.has(record.at)))
  )
    throw domError('Cannot insert this rule inside the parent grouping rule.', 'HierarchyRequestError');
  if (!rule) {
    // (a palette's name taken, its descriptors not)
    const palette = record.at === 'font-palette-values' && record.prelude.startsWith('--');
    throw domError(palette ? 'Invalid @font-palette-values' : 'Cannot parse invalid rule', 'SyntaxError');
  }
  if (records.length > 1) throw domError('Cannot parse more than a single rule', 'SyntaxError');
  if (isImport(rule)) rule[S].inserted = true;
  const before = list.slice(0, i);
  const after = list.slice(i);
  const prefix = (r) => isImport(r) || isNamespace(r);
  if (nested && prefix(rule))
    throw domError('Cannot insert this rule inside the parent grouping rule.', 'HierarchyRequestError');
  let misplaced;
  if (isImport(rule)) misplaced = before.some((r) => !isImport(r) && !isLayerStatement(r));
  else if (isNamespace(rule))
    misplaced = before.some((r) => !prefix(r) && !isLayerStatement(r)) || after.some(isImport);
  else if (isLayerStatement(rule)) misplaced = after.some(prefix) && before.some((r) => !isLayerStatement(r));
  else misplaced = after.some(prefix);
  if (misplaced)
    throw domError(
      `Cannot insert this rule at index ${i} because it would violate the stylesheet's rule order.`,
      'HierarchyRequestError',
    );
  if (isNamespace(rule) && list.some((r) => !prefix(r) && !isLayerStatement(r)))
    throw domError(
      'Cannot insert @namespace when rules other than @import or @namespace already exist.',
      'InvalidStateError',
    );
  list.splice(i, 0, rule);
  cssomChanges.rev++;
  ruleListsChanged(s.protos);
  return i;
}

// Into an @function or a rule in its block (black box, 31.0.1): valid
// declarations, as a CSSFunctionDeclarations, or an @media, @supports or
// @container rule; another rule is a HierarchyRequestError.
function insertFunctionRule31(owner, text, i, sheet, parentRule) {
  const s = owner[S];
  // (read as declarations first: a rule before them is junk up to the
  // semicolon and an at-rule among them is dropped, so "@media print{}
  // --x: 1" inserts --x; with no declaration, as one rule; #353 review)
  let rule = null;
  if (parseBlockContents31(text, 'result').some((item) => item.decl !== null))
    rule = functionDeclarations(s.protos, text, sheet, parentRule);
  if (rule === null) {
    const records = parseRules(text, true, nestedBlocks(s.protos), true, false);
    if (records.length === 0) throw domError('Cannot parse missing rule', 'SyntaxError');
    const [record] = records;
    const made = record.invalid ? null : createRule(s.protos, record, sheet, parentRule);
    if (!made) throw domError('Cannot parse invalid rule', 'SyntaxError');
    const allowed = FUNCTION_CONDITIONS.has(record.at);
    // (after a rule it does not take, another one is invalid: a{} b{})
    if (records.length > 1)
      throw domError(allowed ? 'Cannot parse more than a single rule' : 'Cannot parse invalid rule', 'SyntaxError');
    rule = allowed ? functionCondition(s.protos, record, sheet, parentRule) : null;
    if (rule === null)
      throw domError('Cannot insert this rule inside the parent grouping rule.', 'HierarchyRequestError');
  }
  ruleArray(owner).splice(i, 0, rule);
  cssomChanges.rev++;
  ruleListsChanged(s.protos);
  return i;
}

function deleteRule(owner, index) {
  const list = ruleArray(owner);
  const i = index >>> 0;
  if (RULES31.has(owner[S].protos.CSSRule)) {
    if (i >= list.length)
      throw domError(`Cannot delete a rule at index ${i} from a list of ${list.length} rules.`, 'IndexSizeError');
    if (isNamespace(list[i]) && list.some((r) => !isImport(r) && !isNamespace(r) && !isLayerStatement(r)))
      throw domError(
        'Cannot delete @namespace when rules other than @import or @namespace already exist.',
        'InvalidStateError',
      );
    const rule = list[i];
    list.splice(i, 1);
    cssomChanges.rev++;
    ruleListsChanged(owner[S].protos);
    detach(rule);
    return;
  }
  // (jsdom 27.1 to 28: their messages, and an @namespace deleted beside
  // @layer statements)
  if (ACEMIR_RULES.has(owner[S].protos.CSSRule)) {
    if (i >= list.length)
      throw ruleListFail28(
        owner,
        'deleteRule',
        `The index provided (${i}) is larger than the maximum index (${list.length}).`,
        'IndexSizeError',
      );
    if (isNamespace(list[i]) && list.some((r) => !isImport(r) && !isNamespace(r) && !isLayerStatement(r)))
      throw ruleListFail28(owner, 'deleteRule', 'Failed to delete rule.', 'InvalidStateError');
    const rule = list[i];
    list.splice(i, 1);
    cssomChanges.rev++;
    ruleListsChanged(owner[S].protos);
    detach(rule);
    return;
  }
  // (jsdom 29 and 30: their messages, and an @namespace deleted beside
  // @layer statements)
  const own30 = OWN_CSSOM.has(owner[S].protos.CSSRule);
  if (own30) {
    if (i >= list.length) throw domError('Index is out of range.', 'IndexSizeError');
    if (isNamespace(list[i]) && list.some((r) => !isImport(r) && !isNamespace(r) && !isLayerStatement(r)))
      throw domError('Cannot delete @namespace rule when other rules exist.', 'InvalidStateError');
  }
  if (i >= list.length)
    throw domError(
      `The index provided (${i}) is larger than the maximum index (${list.length - 1}).`,
      'IndexSizeError',
    );
  const rule = list[i];
  if (!own30 && isNamespace(rule) && list.some((r) => !isImport(r) && !isNamespace(r))) {
    throw domError('Cannot delete a @namespace rule from a list with other rules.', 'InvalidStateError');
  }
  list.splice(i, 1);
  cssomChanges.rev++;
  ruleListsChanged(owner[S].protos);
  detach(rule);
}

// A jsdom 31 @scope prelude as written, read as its CSSScopeRule's data
// (prelude, start, end, each serialized, and the texts to match by), or
// null: ( selector ) with balanced parentheses, then to ( selector ).
function scopePrelude31(text) {
  let i = 0;
  // (comments too: the text as written, with them)
  const comment = () => {
    const close = text.indexOf('*/', i + 2);
    i = close < 0 ? text.length : close + 2;
  };
  const ws = () => {
    for (;;) {
      if (i < text.length && /[ \t\n\r\f]/.test(text[i])) i++;
      else if (text.startsWith('/*', i)) comment();
      else return;
    }
  };
  const group = () => {
    if (text[i] !== '(') return undefined;
    const start = i + 1;
    let depth = 0;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '\\') i++;
      else if (c === '/' && text[i + 1] === '*') {
        comment();
        i--;
      } else if (c === '"' || c === "'") {
        i++;
        while (i < text.length && text[i] !== c) i += text[i] === '\\' ? 2 : 1;
      } else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) {
        i++;
        return text.slice(start, i - 1);
      }
    }
    return null;
  };
  ws();
  const start = group();
  if (start === null) return null;
  ws();
  let end;
  if (/^to(?![\w-]|\()/i.test(text.slice(i))) {
    i += 2;
    ws();
    end = group();
    if (end === undefined || end === null) return null;
    ws();
  }
  if (i !== text.length) return null;
  // (selectors the engine knows, serialized: ((.a)) drops the rule, a
  // pseudo-element too; an end may be relative, to (> p); black box,
  // 31.0.1)
  const from = start === undefined ? null : scopeSelector31(start, false);
  const to = end === undefined ? null : scopeSelector31(end, true);
  if (from === false || to === false) return null;
  const prelude = [from === null ? '' : `(${from.text})`, to === null ? '' : `to (${to.text})`].filter(Boolean);
  return {
    prelude: prelude.join(' '),
    start: from?.text ?? null,
    end: to?.text ?? null,
    match: { start: from?.match ?? null, end: to?.match ?? null },
  };
}

// --- media lists ----------------------------------------------------------------------

// jsdom 31 (conditions31.js): its queries written and evaluated as Media
// Queries 4 and 5 have them; sources keeps each one as given, which is
// what is evaluated.
const MEDIA31 = new WeakSet();
const MEDIA30 = new WeakSet();
// How a list's queries compare in appendMedium and deleteMedium (jsdom 31:
// as written).
function mediumKeyOf(list, sources) {
  if (sources !== null) return same;
  return MEDIA30.has(Object.getPrototypeOf(list)) ? mediumKey30 : mediumKey;
}
function mediaList(protos, text) {
  const items = [];
  const list = liveList(protos.MediaList, () => items);
  list[S].list = items;
  list[S].sources = MEDIA31.has(protos.MediaList) ? [] : null;
  if (list[S].sources !== null && !mediaStep) addMediaStep();
  setMediaText(list, text);
  return list;
}

function setMediaText(list, text) {
  const { list: items, sources } = list[S];
  // (converted first: a value whose toString() throws leaves the list)
  const value = String(text ?? '');
  items.length = 0;
  if (sources !== null) sources.length = 0;
  // (jsdom 31: CSS whitespace only, U+00A0 is part of a name: print\u00a0
  // is the type print\u00a0; #358)
  // (one of only comments too: @media /**/ {} has no medium; #369 review)
  if ((sources === null ? value.trim() : cssTrim(blankComments(value))) === '') return;
  // (jsdom 31: an escaped url name read first, so the url is one token
  // and a /* in it no comment: (x:u\72l(/*)), screen is two; #369 review)
  const own30 = MEDIA30.has(Object.getPrototypeOf(list));
  for (const medium of splitMedia(sources === null ? value : urlNamesRead(value), own30)) {
    if (sources === null) items.push(normalizeMedium(medium, MEDIA30.has(Object.getPrototypeOf(list))));
    else {
      items.push(serializeMedium31(cssTrim(medium)));
      sources.push(cssTrim(medium));
    }
  }
}

// An @supports condition as jsdom 27.1 to 28 write it (black box 27.4.0
// and 28.1.0; #430), in this order: a group with no parentheses in it
// that is not a function's arguments gets one space after its first
// colon, strings not read ((x:y) and ("a:b") are (x: y) and ("a: b"),
// (x:url(a:b)) and a(b:c) stay); then each and, then each or, as a whole
// word in any case, is written in lower case with one space on each side
// in place of the white space there, even none (a  AND  OR  b is a and or
// b, .and) is . and ), a  and  and  b is a and  and b); then a leading
// not takes one space. Malformed conditions jsdom writes "not all"
// ((x:y)and(z:w), not not (x:y)) are not modeled.
// (the white space after the colon taken once, in a lookahead the match
// cannot give back: a long run before (z) or no ) is linear; #439 review)
const SUPPORTS_GROUP28 = /(?<![\w\-\\\u0080-\uffff])\(([^():]*):(?=([ \t\n\r\f]*))\2([^()]*)\)/g;
function supportsCondition28(text) {
  const spaced = spaceKeyword28(spaceKeyword28(text.replace(SUPPORTS_GROUP28, '($1: $3)'), 'and'), 'or');
  return spaced.replace(/^not\s+/i, 'not ');
}
// (one pass, linear: the white space before is trimmed from the text
// since the last keyword, the white space after skipped)
const WORD28 = /\w/;
const SPACE28 = /\s/;
function spaceKeyword28(text, keyword) {
  const parts = [];
  let start = 0;
  for (let i = 0; i + keyword.length <= text.length; i++) {
    if (
      text.slice(i, i + keyword.length).toLowerCase() !== keyword ||
      (i > 0 && WORD28.test(text[i - 1])) ||
      WORD28.test(text[i + keyword.length] ?? '')
    )
      continue;
    let end = i + keyword.length;
    while (end < text.length && SPACE28.test(text[end])) end++;
    parts.push(text.slice(start, i).trimEnd(), ` ${keyword} `);
    start = end;
    i = end - 1;
  }
  if (start === 0) return text;
  parts.push(text.slice(start));
  return parts.join('');
}

// A condition rule's conditionText; jsdom 31's @supports condition written
// on first read (null until then).
function supportsConditionText(s) {
  if (s.conditionText === null)
    s.conditionText = serializeSupports31(
      s.supports31,
      supportsDeclarationOf(s.protos),
      supportsSelector31,
      ruleSelector31,
    );
  return s.conditionText;
}

// Whether a supports rule's condition holds (jsdom 31: conditions31.js).
export function supportsMatches(rule) {
  const s = rule[S];
  // (jsdom 29 and 30 keep a condition's comments, and read each as a
  // space: (color:/**/red) holds, (color:re/**/d) does not; #366)
  if (s.supports31 === null || s.supports31 === undefined)
    return supportsRuleMatches(stripComments(s.conditionText, ' '));
  // (jsdom 31's selector(): selectors.js supportsSelector31)
  return supportsHold31(s.supports31, supportsDeclarationOf(s.protos), supportsSelector31);
}

// Whether a media list matches: as jsdom 31 evaluates queries; before,
// as jsdom 29 and 30 do (no media features: an empty list, all or screen).
// doc: the document whose color scheme prefers-color-scheme reads.
// readsScheme: called when the answer depends on that scheme.
export function mediaMatches(list, doc = null, readsScheme = null) {
  const { list: items, sources } = list[S];
  if (items.length === 0) return true;
  if (sources !== null) {
    let dark;
    const isDark = () => {
      readsScheme?.();
      return (dark ??= darkScheme(doc));
    };
    for (const source of sources) if (mediumMatches31(source, isDark)) return true;
    return false;
  }
  return items.includes('all') || items.includes('screen');
}

// A media query list as matchMedia reads it (modern-apis.js): its
// queries as written (sources) and in standard form, as jsdom 31 reads a
// media list.
export function readMediaQueryList(text) {
  const sources = [];
  const items = [];
  if (cssTrim(blankComments(text)) !== '') {
    for (const medium of splitMedia(urlNamesRead(text), false)) {
      items.push(serializeMedium31(cssTrim(medium)));
      sources.push(cssTrim(medium));
    }
  }
  return { media: items.join(', '), sources };
}

// Whether a list read so matches in a viewport of the given size; doc's
// color scheme answers prefers-color-scheme. An empty list matches.
export function mediaQueryListMatches(sources, doc, width, height) {
  if (sources.length === 0) return true;
  let dark;
  const isDark = () => (dark ??= darkScheme(doc));
  for (const source of sources) if (viewportMatches31(source, isDark, width, height)) return true;
  return false;
}

// Whether a document's color scheme is dark (black box, 31.0.1): its first
// meta name=color-scheme lists dark and not light (dark, only dark; light
// dark is light).
function darkScheme(doc) {
  if (doc === null) return false;
  for (let n = doc[S].first; n; n = nextInTree(n, doc)) {
    const s = n[S];
    if (s.type !== ELEMENT_NODE || s.tag !== 'meta' || s.ns !== HTML_NS) continue;
    if (s.attrs.get('name')?.toLowerCase() !== 'color-scheme') continue;
    const words = (s.attrs.get('content') ?? '').toLowerCase().split(/[ \t\n\r\f]+/);
    return words.includes('dark') && !words.includes('light');
  }
  return false;
}

// The document a rule's sheet belongs to, or null.
function ruleDocument(rule) {
  for (let sheet = rule[S].sheet; sheet; sheet = sheet[S].parentSheet) {
    const owner = sheet[S].ownerNode;
    if (owner) return owner[S].type === 9 ? owner : owner[S].doc;
  }
  return null;
}

// --- style sheets -----------------------------------------------------------------------

function newSheet(protos, data) {
  const sheet = Object.create(protos.CSSStyleSheet);
  sheet[S] = {
    protos,
    ownerNode: null,
    ownerRule: null,
    parentSheet: null,
    href: null,
    baseURL: null,
    title: null,
    disabled: false,
    media: null,
    rules: [],
    constructed: false,
    // (a constructed sheet's: the document of the window that made it,
    // the only one that can adopt it)
    constructorDoc: null,
    ...data,
  };
  if (legacyRules(protos)) sheet.parentStyleSheet = sheet[S].parentSheet;
  return sheet;
}

export function createSheet(protos, { ownerNode = null, text = '', media = '', title = null } = {}) {
  const sheet = newSheet(protos, { ownerNode, title, media: mediaList(protos, media) });
  const list = (sheet[S].rules = sheetRules(protos, text, sheet));
  // (the document's base URL, kept for the sheet's @import rules once it
  // has no owner node: only where it has one, read from the rules, so an
  // escaped keyword counts, @\69 mport in jsdom 31; #391)
  const doc = ownerNode !== null && hasImport(list) ? ownerNode[S].doc : null;
  const baseURL = doc ? String(documentBaseURL(doc)) : null;
  sheet[S].baseURL = baseURL;
  if (baseURL !== null && doc[S].window?.[S].compat.jsdom >= 27) {
    for (const rule of list) {
      if (!isImport(rule)) continue;
      try {
        new URL(rule[S].href, baseURL);
      } catch {
        doc[S].window[S].reportError(
          `Could not parse CSS @import URL "${rule[S].href}" relative to base URL "${baseURL}"`,
        );
      }
    }
  }
  return sheet;
}

// Whether a sheet's rules have an @import: they come first, after @layer
// statements only, so the look stops at the first other rule.
function hasImport(list) {
  for (const rule of list) {
    if (isImport(rule)) return true;
    if (!isLayerStatement(rule)) return false;
  }
  return false;
}

// The URL a sheet's relative URLs resolve against.
function sheetBase(sheet) {
  for (let s = sheet; s; s = s[S].parentSheet) {
    const ss = s[S];
    if (ss.href) return ss.href;
    if (ss.baseURL) return ss.baseURL;
    if (ss.ownerNode) return String(fallbackBaseURL(ss.ownerNode[S].doc));
  }
  return undefined;
}

// An @import rule's style sheet: created when first read, empty (warpdom
// does not fetch style sheets), sharing the rule's media list, as in jsdom.
// Its href: null before jsdom 29 (black box 20.0.3 to 28.1.0), and from 29
// for a rule from insertRule() (black box 29.1.1, 30.1.3); else the rule's
// URL resolved against its sheet's (a deleted rule's: the one its sheet had).
function importedSheet(rule) {
  const s = rule[S];
  if (!s.styleSheet) {
    let href = null;
    if (OWN_CSSOM.has(s.protos.CSSRule) && !s.inserted)
      try {
        href = new URL(s.href, s.sheet ? sheetBase(s.sheet) : s.baseURL).href;
      } catch {
        // unparsable URL: href stays null
      }
    s.styleSheet = newSheet(s.protos, { ownerRule: rule, parentSheet: s.sheet, href, media: s.media });
  }
  return s.styleSheet;
}

function childText(el) {
  let out = '';
  for (let c = el[S].first; c; c = c[S].next) if (c[S].type === TEXT_NODE) out += c[S].data;
  return out;
}

const isConnected = connected;

// A <style> element's sheet: parsed while it is in a document, replaced
// when its children or their text change (HTML: update a style block),
// null when it is not in a document, or before jsdom 30.1.2 in a shadow
// tree (compat.shadowSheets) unless its text changed there (internal.js
// styleTextChanged). A replaced sheet loses its owner node.
// Also null in a document without a browsing context (createHTMLDocument,
// DOMParser, createDocument, new Document()), as in jsdom (black box,
// 20.0.3 to 30.1.3: no sheet and an empty document.styleSheets), so
// getComputedStyle() applies no sheet rules to that document's elements
// (#203). Moved into a document with a window, it gets a sheet.
export function styleElementSheet(el) {
  const s = el[S];
  if (
    !isConnected(el) ||
    s.doc[S].noView === true ||
    (s.textSheet !== true && rootOf(el)[S].shadow === true && !s.doc[S].window[S].compat.shadowSheets)
  ) {
    if (s.sheet) {
      s.sheet[S].ownerNode = null;
      s.sheet = null;
    }
    s.sheetFailed = false;
    return null;
  }
  const text = childText(el);
  if ((!s.sheet && s.sheetFailed !== true) || s.sheetText !== text || s.sheetRev !== s.rev) {
    if (s.sheet) s.sheet[S].ownerNode = null;
    const protos = s.doc[S].window[S].protos;
    // (jsdom 20 to 26: none for a text cssom cannot parse, legacyBreak)
    s.sheetFailed = legacySheetFails(protos, text);
    s.sheet = s.sheetFailed
      ? null
      : createSheet(protos, {
          ownerNode: el,
          text,
          media: s.attrs.get('media') ?? '',
          title: s.attrs.get('title') || null,
        });
    s.sheetText = text;
    s.sheetRev = s.rev;
  }
  return s.sheet;
}

// jsdom 31 (black box, 31.0.1): a style element's media attribute, when
// set, sets its sheet's media in place, even to the value it had (its
// title stays). Registered with the first jsdom 31 media list (the
// attribute module is in an import cycle with this one).
let mediaStep = false;
function addMediaStep() {
  mediaStep = true;
  addAttributeStep('media', (el, old, value) => {
    const s = el[S];
    const sheet = s.tag === 'style' && s.ns === HTML_NS ? s.sheet : undefined;
    if (!sheet || sheet[S].media[S].sources === null) return;
    setMediaText(sheet[S].media, value ?? '');
    cssomChanges.rev++;
  });
}

const isStyleElement = (n) => n[S].type === ELEMENT_NODE && n[S].tag === 'style' && n[S].ns === HTML_NS;

const byStamp = (a, b) => (a[S].sheetStamp ?? 0) - (b[S].sheetStamp ?? 0);

// The <style> elements of the document and its shadow trees in tree order:
// when there are any in shadow trees, as records { el } (for
// shadowIncludingOrder).
// (scoped: jsdom 31, the tree's own <style> elements only)
function styleElementsOf(doc, scoped = false) {
  const records = [];
  let inShadow = false;
  const walk = (root) => {
    for (let n = root[S].first; n; n = nextInTree(n, root)) {
      const s = n[S];
      if (s.type !== ELEMENT_NODE) continue;
      if (s.tag === 'style' && s.ns === HTML_NS) records.push(n);
      if (s.shadowRoot != null && !scoped) {
        const before = records.length;
        walk(s.shadowRoot);
        if (records.length !== before) inShadow = true;
      }
    }
  };
  walk(doc);
  return inShadow ? records.map((el) => ({ el })) : records;
}

// From jsdom 30.1.2 (black box, 30.1.2 and 30.1.3) document.styleSheets
// lists the shadow trees' sheets too, each sheet put in the list when it
// is made (creation order: internal.js sheetCreated) after the last one of
// its own tree there then that precedes it in tree order, else first:
// nodes of two trees compare as disconnected (compareDocumentPosition
// gives 37 both ways). So a head's <style id=d1> and then a shadow tree's
// <style id=s1> give s1, d1; a <style id=d2> then inserted before d1
// gives d2, s1, d1, and one after d1 s1, d1, d2; removing d1 then leaves
// s1, d2. internal.js orderSheet keeps that list (sheetOrder); records:
// the style elements there are now (styleElementsOf).
function shadowIncludingOrder(doc, records) {
  const order = doc[S].sheetOrder;
  const els = new Set(records.map((r) => r.el));
  const list = [];
  if (order !== undefined)
    for (const r of order) if (r.el[S].sheetStamp === r.stamp && els.delete(r.el)) list.push(r.el);
  // (none left: each sheet made since the first shadow tree's is in order)
  if (els.size !== 0) for (const el of [...els].sort(byStamp)) list.push(el);
  return list;
}

export function documentStyleSheets(doc) {
  const ds = doc[S];
  if (!ds.styleSheetList) {
    // Before jsdom 30.1.2 (black box, 20.0.0 to 30.0.1) the sheets are in
    // the order they were created (internal.js sheetCreated), not in tree
    // order: a <style> inserted before another, or one whose text changes
    // (to the same text too), comes last.
    //
    // The sheets are cached until the tree or a style element's text changes
    // (the revisions cascade.js keys its sheet list on too): iterating the
    // list reads its items at every step, as jsdom's does, so rebuilding
    // them each time made a pass over n sheets quadratic.
    const byCreation = ds.window[S].compat.sheetsByCreation;
    const scoped = ds.window[S].compat.treeScopedSheets === true;
    ds.styleSheetList = liveList(ds.window[S].protos.StyleSheetList, () => {
      const rev = ds.treeRev ?? 0;
      const textRev = ds.styleRev ?? 0;
      if (ds.styleSheetsRev === rev && ds.styleSheetsTextRev === textRev) return ds.styleSheets;
      // (by creation too with shadow trees' sheets)
      const styleRev = byCreation || ds.shadowStyleSheets === true ? textRev : 0;
      if (ds.styleElementsRev !== rev || ds.styleElementsStyleRev !== styleRev) {
        let els = styleElementsOf(doc, scoped);
        ds.shadowStyleSheets = els.length !== 0 && els[0].el !== undefined;
        if (byCreation) {
          if (ds.shadowStyleSheets) els = els.map((r) => r.el);
          els.sort(byStamp);
        } else if (ds.shadowStyleSheets) els = shadowIncludingOrder(doc, els);
        ds.styleElements = els;
        ds.styleElementsRev = rev;
        ds.styleElementsStyleRev = styleRev;
      }
      ds.styleSheets = ds.styleElements.map(styleElementSheet).filter(Boolean);
      ds.styleSheetsRev = rev;
      ds.styleSheetsTextRev = textRev;
      return ds.styleSheets;
    });
  }
  return ds.styleSheetList;
}

// A shadow root's styleSheets (jsdom 31, black box 31.0.1): its own tree's
// <style> sheets in tree order, not its nested shadow trees'; kept until
// the tree or a style element's text changes, as the document's.
export function shadowStyleSheets(root) {
  const rs = root[S];
  if (!rs.styleSheetList) {
    // (the root's document when read: its host may move to another one)
    rs.styleSheetList = liveList(rs.doc[S].window[S].protos.StyleSheetList, () => {
      const ds = rs.doc[S];
      const rev = ds.treeRev ?? 0;
      const textRev = ds.styleRev ?? 0;
      if (rs.styleSheetsDoc === ds && rs.styleSheetsRev === rev && rs.styleSheetsTextRev === textRev)
        return rs.styleSheets;
      rs.styleSheets = styleElementsOf(root, true).map(styleElementSheet).filter(Boolean);
      rs.styleSheetsDoc = ds;
      rs.styleSheetsRev = rev;
      rs.styleSheetsTextRev = textRev;
      return rs.styleSheets;
    });
  }
  return rs.styleSheetList;
}

// adoptedStyleSheets (jsdom 31, black box 31.0.1; CSSOM, WebIDL observable
// arrays): a Document's or ShadowRoot's list of constructed sheets, which
// its tree's rules read after its <style> sheets (cascade.js sheetIndex).
// The list is an array behind a proxy, the same one for the node's life:
// an index up to the length takes a constructed sheet of the node's
// document (made by its window), the length only shrinks, only the last
// index can be deleted. A shadow root's empties when its host moves to
// another document (internal.js adoptTree). The cascade reads the array
// (items) itself.
export function adoptedStyleSheets(node, iface) {
  const s = node[S];
  return (s.adopted ??= newAdopted(node, iface)).array;
}
// The setter: an iterable of sheets (all checked first), then each set in
// turn, so that a sheet that cannot be adopted leaves the ones before it.
export function setAdoptedStyleSheets(node, iface, value) {
  const failed = `Failed to set the 'adoptedStyleSheets' property on '${iface}': `;
  if (value === null || (typeof value !== 'object' && typeof value !== 'function'))
    throw new TypeError(`${failed}The provided value is not an iterable object.`);
  // (one lookup of the iterator, by for...of; named for jsdom's message,
  // "tmp is not iterable")
  const tmp = value;
  const list = [];
  for (const sheet of tmp) {
    if (!isSheet(sheet)) throw new TypeError(`${failed}The provided value's element is not of type 'CSSStyleSheet'.`);
    list.push(sheet);
  }
  const s = node[S];
  const { items } = (s.adopted ??= newAdopted(node, iface));
  items.length = 0;
  cssomChanges.rev++;
  for (let i = 0; i < list.length; i++) setAdopted(node, iface, items, i, list[i]);
}
function newAdopted(node, iface) {
  const items = [];
  const array = new Proxy(items, {
    set(target, key, value, receiver) {
      const i = arrayIndex(key);
      if (i >= 0) return setAdopted(node, iface, items, i, value);
      if (key === 'length') return setAdoptedLength(items, value);
      // (an accessor's this is the public array, so its changes go
      // through these traps)
      return Reflect.set(target, key, value, receiver);
    },
    defineProperty(target, key, descriptor) {
      const i = arrayIndex(key);
      if (i >= 0) {
        if (!('value' in descriptor) || descriptor.configurable === false || descriptor.enumerable === false)
          return false;
        if (descriptor.writable === false) return false;
        return setAdopted(node, iface, items, i, descriptor.value);
      }
      if (key === 'length') {
        if ('get' in descriptor || 'set' in descriptor) return false;
        // (length stays writable, not enumerable, not configurable)
        if (descriptor.configurable === true || descriptor.enumerable === true || descriptor.writable === false)
          return false;
        return 'value' in descriptor ? setAdoptedLength(items, descriptor.value) : true;
      }
      return Reflect.defineProperty(target, key, descriptor);
    },
    deleteProperty(target, key) {
      const i = arrayIndex(key);
      if (i < 0) return Reflect.deleteProperty(target, key);
      if (i !== items.length - 1) return false;
      items.length = i;
      cssomChanges.rev++;
      return true;
    },
    // (the list stays extensible)
    preventExtensions() {
      return false;
    },
  });
  return { items, array };
}
// (a property key's array index, or -1)
function arrayIndex(key) {
  if (typeof key !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(key)) return -1;
  const i = Number(key);
  return i < 4294967295 ? i : -1;
}
function setAdopted(node, iface, items, i, sheet) {
  if (i > items.length) return false;
  if (!isSheet(sheet))
    throw new TypeError(
      `Failed to modify the 'adoptedStyleSheets' observable array on '${iface}': The provided value is not of type 'CSSStyleSheet'.`,
    );
  const doc = node[S].type === DOCUMENT_NODE ? node : node[S].doc;
  if (!sheet[S].constructed || sheet[S].constructorDoc !== doc)
    throw domError('Only constructed stylesheets from the same document can be adopted.', 'NotAllowedError');
  // (an own data property: a setter for the index on Array.prototype
  // must not take the write)
  Object.defineProperty(items, i, { value: sheet, writable: true, enumerable: true, configurable: true });
  cssomChanges.rev++;
  return true;
}
function setAdoptedLength(items, value) {
  // (WebIDL's conversion: a BigInt primitive is refused, an object
  // wrapping one converts)
  if (typeof value === 'bigint') throw new TypeError('Value is a BigInt which cannot be converted to a number.');
  const length = Number(value) >>> 0;
  if (length !== Number(value)) throw new RangeError('Invalid array length');
  if (length > items.length) return false;
  if (length < items.length) {
    items.length = length;
    cssomChanges.rev++;
  }
  return true;
}
// (a style sheet of any window: its state has the constructed flag)
const isSheet = (value) => value !== null && typeof value === 'object' && typeof value[S]?.constructed === 'boolean';

// A sheet's owner node, after checking that its <style> element still has
// it (removing the element or changing its text drops the sheet).
function ownerNodeOf(sheet) {
  const s = sheet[S];
  if (s.ownerNode && isStyleElement(s.ownerNode)) styleElementSheet(s.ownerNode);
  return s.ownerNode;
}

// HTMLStyleElement's sheet, and disabled, which is its sheet's disabled
// flag (HTML; false and ignored without a sheet), as in jsdom 30.
export const STYLE_ELEMENT_MEMBERS = {
  get sheet() {
    state(this);
    return styleElementSheet(this);
  },
  get disabled() {
    state(this);
    const sheet = styleElementSheet(this);
    return sheet ? sheet[S].disabled : false;
  },
  set disabled(v) {
    state(this);
    const sheet = styleElementSheet(this);
    if (sheet) {
      sheet[S].disabled = !!v;
      cssomChanges.rev++;
    }
  },
};

// --- interfaces --------------------------------------------------------------------------

const rules = (self) => state(self).rules;
const groupingInterface = (rule) => (ACEMIR_RULES.has(rule[S].protos.CSSRule) ? listOwner28(rule) : 'CSSGroupingRule');

const groupingMembers = {
  get cssRules() {
    state(this);
    return cssRuleList(this);
  },
  insertRule(rule, index = 0) {
    const s = state(this);
    // (jsdom 27.1 to 28 name the rule's own interface)
    required(arguments.length, 1, groupingInterface(this), 'insertRule');
    if (!legacyRules(s.protos)) return insertRule(this, rule, index, s.sheet, this, true);
    // Before jsdom 27.1.0 the new rule, and the rules inside it, belong to
    // a style sheet of their own that holds only it, a new one per call,
    // whether or not this rule is in a sheet (black box 21.1.2 to 27.0.0, #120).
    const sheet = newSheet(s.protos, {});
    const i = insertRule(this, rule, index, sheet, this, true);
    sheet[S].rules = [ruleArray(this)[i]];
    return i;
  },
  deleteRule(index) {
    state(this);
    required(arguments.length, 1, groupingInterface(this), 'deleteRule');
    deleteRule(this, index);
  },
};

// [PutForwards=mediaText] media.
const mediaMember = {
  get media() {
    return state(this).media;
  },
  set media(v) {
    setMediaText(state(this).media, v);
    cssomChanges.rev++;
  },
};

// --- the rule interfaces' shape per jsdom generation (compat.cssomShape) ---------------

// CSSRule's constants beyond the standard's: cssom and rrweb-cssom 0.6
// (jsdom before 24.1.0), rrweb-cssom 0.7 (24.1.0 to 25.x) and 0.8 and
// @acemir/cssom (26.0.0 to 28.x); black box.
const LEGACY_TYPES_20 = { UNKNOWN_RULE: 0, DOCUMENT_RULE: 13, VIEWPORT_RULE: 15, REGION_STYLE_RULE: 16 };
const LEGACY_TYPES_24 = { ...LEGACY_TYPES_20, CONTAINER_RULE: 17, STARTING_STYLE_RULE: 1002 };
const LEGACY_TYPES_26 = { ...LEGACY_TYPES_24, LAYER_BLOCK_RULE: 18 };
const RULE_STATICS = {
  cssom20: { ...RULE_TYPES, ...LEGACY_TYPES_20 },
  cssom24: { ...RULE_TYPES, ...LEGACY_TYPES_24 },
  cssom26: { ...RULE_TYPES, ...LEGACY_TYPES_26 },
  acemir: { ...RULE_TYPES, ...LEGACY_TYPES_26 },
};

// The variant of a rule interface's descriptors (window.js descriptorsOf).
function ruleVariant({ cssomShape }) {
  if (cssomShape === null || cssomShape === 'acemir') return cssomShape;
  return 'cssom';
}

const flagged = (flags) => ({ enumerable: flags.includes('e'), configurable: flags.includes('c') });
const dataMember = (value, flags) => ({ value, writable: flags.includes('w'), ...flagged(flags) });
const accessorMember = (get, set, flags) => ({ get, set, ...flagged(flags) });

function cssTextOf() {
  state(this);
  return ruleText(this);
}
function conditionTextOf() {
  const s = state(this);
  return s.media ? s.media[S].list.join(', ') : supportsConditionText(s);
}
const NO_RULES = Object.freeze([]);
// Anonymous functions, as jsdom's (their name is ''): CSSStyleSheet's
// toString() (each rule's text and a line break) and CSSKeyframesRule's
// @@iterator before jsdom 29. That one (black box 27.4.0, 28.1.0) takes
// this.cssRules when called and returns a plain object with next(),
// without @@iterator, that reads that list's length and item at each step,
// gives { done: true } at its end and goes on if keyframes are added
// later. Called without a this value it takes the global object's.
const [sheetText, keyframesIterator] = [
  function () {
    state(this);
    return rules(this)
      .map((rule) => `${ruleText(rule)}\n`)
      .join('');
  },
  function () {
    const list = (this ?? globalThis).cssRules;
    let index = 0;
    return {
      next() {
        return index < list.length ? { value: list[index++], done: false } : { done: true };
      },
    };
  },
];
// CSSImportRule.prototype.parse (jsdom 27.1.0 to 28): reparses the rule
// from @import text; a plain function named value (callable with new).
function importParse(text) {
  if (text == null) throw new TypeError(`Cannot read properties of ${text} (reading 'charAt')`);
  try {
    state(this);
  } catch {
    return;
  }
  if (isA(this, 'CSSImportRule')) setImportText(this, String(text));
}
Object.defineProperty(importParse, 'name', { value: 'value' });

// jsdom before 27.1.0 (cssom, rrweb-cssom; black box 20.0.3 to 27.0.0):
// parentRule, parentStyleSheet and type are writable data properties of
// each rule interface's prototype (null, and the type), cssRules and
// conditionText too where the rules have their own, and cssText an
// accessor there.
const legacyRule = (type) => ({
  parentRule: dataMember(null, 'ecw'),
  parentStyleSheet: dataMember(null, 'ecw'),
  ...(type === undefined ? {} : { type: dataMember(type, 'ecw') }),
});
const CSSOM_SHAPE = {
  CSSGroupingRule: legacyRule(),
  CSSConditionRule: {
    ...legacyRule(),
    cssRules: dataMember(NO_RULES, 'ecw'),
    conditionText: dataMember('', 'ecw'),
    cssText: dataMember('', 'ecw'),
  },
  CSSMediaRule: {
    ...legacyRule(4),
    cssRules: dataMember(NO_RULES, 'ecw'),
    conditionText: accessorMember(
      conditionTextOf,
      function (v) {
        setMediaText(state(this).media, v);
        cssomChanges.rev++;
      },
      'ec',
    ),
    cssText: accessorMember(cssTextOf, undefined, 'ec'),
  },
  CSSSupportsRule: {
    ...legacyRule(12),
    cssRules: dataMember(NO_RULES, 'ecw'),
    cssText: accessorMember(cssTextOf, undefined, ''),
  },
  CSSContainerRule: {
    ...legacyRule(17),
    cssRules: dataMember(NO_RULES, 'ecw'),
    conditionText: accessorMember(
      conditionTextOf,
      function (v) {
        Object.assign(state(this), containerParts(String(v)));
        cssomChanges.rev++;
      },
      'ec',
    ),
    cssText: accessorMember(cssTextOf, undefined, 'ec'),
  },
  CSSLayerBlockRule: {
    ...legacyRule(18),
    cssRules: dataMember(NO_RULES, 'ecw'),
    cssText: accessorMember(cssTextOf, undefined, 'ec'),
  },
  CSSStyleRule: {
    ...legacyRule(1),
    cssText: accessorMember(
      cssTextOf,
      function (v) {
        state(this);
        setStyleRuleText(this, v);
      },
      '',
    ),
  },
  CSSImportRule: {
    ...legacyRule(3),
    cssText: accessorMember(
      cssTextOf,
      function (v) {
        state(this);
        setImportText(this, String(v));
      },
      '',
    ),
  },
  CSSKeyframesRule: { ...legacyRule(7), cssText: accessorMember(cssTextOf, undefined, '') },
  CSSKeyframeRule: { ...legacyRule(8), cssText: accessorMember(cssTextOf, undefined, '') },
  CSSFontFaceRule: { ...legacyRule(5), cssText: accessorMember(cssTextOf, undefined, '') },
  // Rules jsdom before 27.1.0 does not make (it cannot parse them): data
  // properties too, for their own (makeRule).
  CSSPageRule: legacyRule(),
  CSSMarginRule: legacyRule(),
  CSSNamespaceRule: legacyRule(),
  CSSCounterStyleRule: legacyRule(),
  CSSScopeRule: legacyRule(),
  CSSLayerStatementRule: legacyRule(),
  CSSNestedDeclarations: legacyRule(),
  CSSStyleSheet: { parentStyleSheet: dataMember(null, 'ecw'), toString: dataMember(sheetText, 'ecw') },
};

// jsdom 27.1.0 to 28 (@acemir/cssom; black box 27.1.0 to 28.1.0): type a
// read-only data property and cssText a getter on each rule interface,
// CSSRule's constants on its prototype too, and cssRule ('').
const acemirRule = (type, cssTextFlags = '') => ({
  type: dataMember(type, ''),
  cssText: accessorMember(cssTextOf, undefined, cssTextFlags),
});
const ACEMIR_SHAPE = {
  CSSRule: {
    cssRule: dataMember('', 'ec'),
    ...Object.fromEntries(Object.entries(LEGACY_TYPES_26).map(([k, v]) => [k, dataMember(v, 'e')])),
  },
  CSSStyleRule: acemirRule(1),
  CSSImportRule: { ...acemirRule(3), parse: dataMember(importParse, '') },
  CSSMediaRule: { ...acemirRule(4), conditionText: accessorMember(conditionTextOf, undefined, '') },
  CSSFontFaceRule: acemirRule(5),
  CSSPageRule: acemirRule(6),
  CSSKeyframesRule: { ...acemirRule(7), [Symbol.iterator]: dataMember(keyframesIterator, 'ecw') },
  CSSKeyframeRule: acemirRule(8),
  CSSNamespaceRule: acemirRule(10),
  CSSCounterStyleRule: { ...acemirRule(11), parse: dataMember(counterStyleParse, '') },
  CSSSupportsRule: acemirRule(12),
  CSSContainerRule: acemirRule(17),
  CSSLayerBlockRule: acemirRule(18),
  CSSLayerStatementRule: acemirRule(0),
  CSSScopeRule: acemirRule(0, 'ec'),
  CSSNestedDeclarations: acemirRule(0),
  CSSStyleSheet: { toString: dataMember(sheetText, 'ecw') },
};

// Members jsdom 29's interfaces have that the earlier shapes lack.
const NEWER_MEMBERS = { CSSSupportsRule: ['matches'], CSSKeyframesRule: [Symbol.iterator] };
// Members that are each rule's own in the @acemir/cssom shape (makeRule).
const ACEMIR_OWN = {
  CSSKeyframesRule: ['name', 'cssRules', 'length'],
  CSSKeyframeRule: ['keyText'],
  // (no descriptors either: jsdom 27.1 to 28 read none)
  CSSCounterStyleRule: ['name', ...COUNTER_DESCRIPTORS.map((n) => n.replace(/-([a-z])/g, (_, c) => c.toUpperCase()))],
};

// The descriptors of a rule interface (or CSSStyleSheet) for a shape
// variant, once per module load.
function adjustRule(name, descriptors, variant) {
  for (const key of NEWER_MEMBERS[name] ?? []) delete descriptors[key];
  if (variant === 'acemir') for (const key of ACEMIR_OWN[name] ?? []) delete descriptors[key];
  return Object.assign(descriptors, (variant === 'cssom' ? CSSOM_SHAPE : ACEMIR_SHAPE)[name]);
}

// The text given to a rule's cssText setter, converted as WebIDL's DOMString
// (jsdom 29 to 31).
function ruleTextOf(v) {
  if (typeof v === 'symbol')
    throw new TypeError(
      "Failed to set the 'cssText' property on 'CSSRule': The provided value is a symbol, which cannot be converted to a string.",
    );
  return String(v);
}

// A rule's cssText setter in jsdom 29 and 30 (black box 29.1.1, 30.1.2 and
// 30.1.3, #430): the text converted, then a TypeError naming the rule's
// implementation class, in strict and sloppy code alike; the rule is
// unchanged.
const cssTextSetter30 = Object.getOwnPropertyDescriptor(
  {
    set cssText(v) {
      state(this);
      ruleTextOf(v);
      const name = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(this), 'constructor')?.value?.name;
      throw new TypeError(`Cannot set property cssText of #<${name ?? 'CSSRule'}Impl> which has only a getter`);
    },
  },
  'cssText',
).set;

export const CSSOM_INTERFACES = [
  {
    name: 'CSSRule',
    statics: (compat) => RULE_STATICS[compat.cssomShape] ?? RULE_TYPES,
    compat(proto, compat) {
      if (compat.cssomObjectValues === false) OBJECTS_DROPPED.add(proto);
      if (ruleVariant(compat) === 'cssom') {
        LEGACY_RULES.add(proto);
        LEGACY_JSDOM.set(proto, compat.jsdom);
      } else if (compat.cssomShape === null) OWN_CSSOM.add(proto);
      else ACEMIR_RULES.add(proto);
      if (compat.jsdom >= 31) RULES31.add(proto);
      else if (compat.cssomShape === null)
        Object.defineProperty(proto, 'cssText', {
          ...Object.getOwnPropertyDescriptor(proto, 'cssText'),
          set: cssTextSetter30,
        });
    },
    members: {
      ...Object.fromEntries(Object.entries(RULE_TYPES).map(([k, v]) => [k, { constant: v }])),
      get type() {
        const s = state(this);
        const p = s.protos;
        switch (Object.getPrototypeOf(this)) {
          case p.CSSStyleRule:
            return 1;
          case p.CSSImportRule:
            return 3;
          case p.CSSMediaRule:
            return 4;
          case p.CSSFontFaceRule:
            return 5;
          case p.CSSPageRule:
            return 6;
          case p.CSSKeyframesRule:
            return 7;
          case p.CSSKeyframeRule:
            return 8;
          case p.CSSMarginRule:
            return 9;
          case p.CSSNamespaceRule:
            return 10;
          case p.CSSCounterStyleRule:
            return 11;
          case p.CSSSupportsRule:
            return 12;
          case p.CSSFontFeatureValuesRule:
            return 14;
          default:
            return 0;
        }
      },
      get cssText() {
        state(this);
        return ruleText(this);
      },
      // (does nothing with the text, as the spec says: jsdom 31, which
      // converts it first; 29 and 30 throw, cssTextSetter30)
      set cssText(v) {
        // (not converted before 29: 27.1 to 28's ignores it, black box
        // 27.4.0 and 28.1.0; #449 review)
        if (OWN_CSSOM.has(state(this).protos.CSSRule)) ruleTextOf(v);
      },
      get parentRule() {
        return state(this).parentRule;
      },
      get parentStyleSheet() {
        return state(this).sheet;
      },
    },
  },
  { name: 'CSSGroupingRule', parent: 'CSSRule', members: groupingMembers },
  { name: 'CSSConditionRule', parent: 'CSSGroupingRule', members: { conditionText: { get: conditionTextOf } } },
  // matches from jsdom 29 (compat.mediaRuleMatches): jsdom evaluates no
  // media features, so a list matches when it is empty or has an "all" or
  // "screen" query, as the cascade applies @media rules (cascade.js).
  {
    name: 'CSSMediaRule',
    parent: 'CSSConditionRule',
    members: [
      mediaMember,
      {
        get matches() {
          return mediaMatches(state(this).media, ruleDocument(this));
        },
      },
    ],
    compat(proto, compat) {
      if (!compat.mediaRuleMatches) delete proto.matches;
    },
  },
  // matches from jsdom 29 (NEWER_MEMBERS): the condition evaluated as jsdom
  // does (css.js supportsRuleMatches; selector() is false).
  {
    name: 'CSSSupportsRule',
    parent: 'CSSConditionRule',
    members: {
      get matches() {
        return supportsMatches(this);
      },
    },
  },
  {
    name: 'CSSContainerRule',
    parent: 'CSSConditionRule',
    members: {
      get containerName() {
        return state(this).containerName;
      },
      get containerQuery() {
        return state(this).containerQuery;
      },
      get conditions() {
        return state(this).conditions;
      },
    },
    // (conditions: jsdom 31's)
    compat(proto, compat) {
      if (!(compat.jsdom >= 31)) delete proto.conditions;
    },
  },
  {
    name: 'CSSScopeRule',
    parent: 'CSSGroupingRule',
    members: {
      get start() {
        return state(this).start;
      },
      get end() {
        return state(this).end;
      },
    },
  },
  {
    name: 'CSSCounterStyleRule',
    parent: 'CSSRule',
    members: {
      get name() {
        return state(this).name;
      },
      set name(v) {
        state(this).name = String(v);
      },
      ...Object.fromEntries(
        COUNTER_DESCRIPTORS.map((name) => {
          const key = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          return [
            key,
            {
              get() {
                return state(this).descriptors.get(name) ?? '';
              },
              set(v) {
                const value = String(v).trim();
                if (value) state(this).descriptors.set(name, value);
              },
            },
          ];
        }),
      ),
    },
  },
  {
    name: 'CSSLayerBlockRule',
    parent: 'CSSGroupingRule',
    members: {
      get name() {
        return state(this).name;
      },
    },
  },
  {
    name: 'CSSLayerStatementRule',
    parent: 'CSSRule',
    members: {
      get nameList() {
        return Object.freeze(state(this).nameList.slice());
      },
    },
  },
  // CSS Nesting's declarations after a nested rule, from jsdom 27.2
  // (applyCompat in window.js); made in jsdom 31's profile (nestedBlock31)
  // (style [PutForwards=cssText]).
  {
    name: 'CSSNestedDeclarations',
    parent: 'CSSRule',
    members: {
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  // jsdom 31's newer rules (rules31.js; hidden before, window-features.js
  // LATER_GLOBALS).
  { name: 'CSSStartingStyleRule', parent: 'CSSGroupingRule', members: {} },
  {
    name: 'CSSFontFeatureValuesRule',
    parent: 'CSSRule',
    members: {
      get fontFamily() {
        return serializeFamilies(state(this).data.families);
      },
      // (a valid family list only)
      set fontFamily(v) {
        const names = familyNames(String(v));
        if (names !== null) state(this).data.families = names;
      },
    },
  },
  {
    name: 'CSSFontPaletteValuesRule',
    parent: 'CSSRule',
    members: {
      get name() {
        return state(this).data.name;
      },
      get fontFamily() {
        return serializeFamilies(state(this).data.families);
      },
      get basePalette() {
        return state(this).data.basePalette;
      },
      get overrideColors() {
        return state(this).data.overrideColors;
      },
    },
  },
  {
    name: 'CSSPositionTryRule',
    parent: 'CSSRule',
    members: {
      get name() {
        return state(this).name;
      },
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  {
    name: 'CSSViewTransitionRule',
    parent: 'CSSRule',
    members: {
      get navigation() {
        return state(this).data.navigation;
      },
      // (the same frozen array each time)
      get types() {
        const s = state(this);
        const types = s.data.types;
        return (s.types ??= Object.freeze(types === null || types === 'none' ? [] : types.slice()));
      },
    },
  },
  {
    name: 'CSSPropertyRule',
    parent: 'CSSRule',
    members: {
      get inherits() {
        return state(this).data.inherits;
      },
      get initialValue() {
        return state(this).data.initial;
      },
      // (a rule for a list of names has none)
      get name() {
        const names = state(this).data.names;
        return names.length === 1 ? names[0] : '';
      },
      // (jsdom 31's: the same array each time)
      get names() {
        const s = state(this);
        return (s.names ??= s.data.names.slice());
      },
      get syntax() {
        return state(this).data.syntax.text;
      },
    },
  },
  {
    name: 'CSSStyleRule',
    parent: 'CSSGroupingRule',
    // jsdom before 27.1.0: CSSStyleRule extends CSSRule (no cssRules), and
    // has a static parse(text) that makes a rule (black box 20.0.3 to 27.0.0).
    parentFor: (compat) => (ruleVariant(compat) === 'cssom' ? 'CSSRule' : null),
    staticMethods(window) {
      if (ruleVariant(window[S].compat) !== 'cssom') return {};
      const protos = window[S].protos;
      const parse = [
        function (text) {
          const rule = makeRule(protos, 'CSSStyleRule', null, null, { selectorText: '', rules: [] });
          rule[S].style = declarationBlock(protos.CSSStyleProperties, '', rule);
          setStyleRuleText(rule, text);
          return rule;
        },
      ][0];
      return { parse };
    },
    members: {
      get selectorText() {
        return state(this).selectorText;
      },
      set selectorText(v) {
        const s = state(this);
        // (jsdom 31: a selector it takes, serialized; comments dropped, a
        // U+00A0 kept: #269 part F3a)
        if (RULES31.has(s.protos.CSSRule)) {
          let written = String(v);
          // (a nested rule's relative to its parent: .q is & .q)
          if (s.parentRule !== null && isStyleRule(nestingContext31(s.parentRule))) written = nestedSelector31(written);
          const text = ruleSelector31(written);
          if (text !== null) {
            s.selectorText = text;
            s.matchText = matchText31(written, text);
            cssomChanges.rev++;
          }
          return;
        }
        const t = String(v).trim();
        // (jsdom 27.1 to 28: any text but a blank one, as written;
        // black box 27.4.0, 28.1.0, #380)
        if (ACEMIR_RULES.has(s.protos.CSSRule) ? t !== '' : validSelector(t)) {
          s.selectorText = t;
          // (the text a sheet's rule with comments matched by, jsdom 29 and 30)
          s.matchText = undefined;
          cssomChanges.rev++;
        }
      },
      get style() {
        const s = state(this);
        return legacyRules(s.protos) ? cssomStyle(this) : s.style;
      },
      set style(v) {
        const s = state(this);
        (legacyRules(s.protos) ? cssomStyle(this) : s.style).cssText = v;
      },
    },
  },
  {
    name: 'CSSImportRule',
    parent: 'CSSRule',
    members: [
      {
        get href() {
          return state(this).href;
        },
      },
      mediaMember,
      {
        get styleSheet() {
          state(this);
          return importedSheet(this);
        },
        get layerName() {
          return state(this).layerName;
        },
        get supportsText() {
          return state(this).supportsText;
        },
      },
    ],
  },
  {
    name: 'CSSFontFaceRule',
    parent: 'CSSRule',
    members: {
      get style() {
        return state(this).style;
      },
    },
  },
  {
    name: 'CSSPageRule',
    parent: 'CSSGroupingRule',
    members: {
      get selectorText() {
        return state(this).selectorText;
      },
      set selectorText(v) {
        const s = state(this);
        const selector = pageSelector(v, RULES31.has(s.protos.CSSRule));
        if (selector !== null) s.selectorText = selector;
      },
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  {
    name: 'CSSMarginRule',
    parent: 'CSSRule',
    members: {
      get name() {
        return state(this).name;
      },
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  {
    name: 'CSSKeyframesRule',
    parent: 'CSSRule',
    members: {
      get name() {
        return state(this).name;
      },
      set name(v) {
        state(this).name = String(v);
      },
      get cssRules() {
        state(this);
        return cssRuleList(this);
      },
      get length() {
        return rules(this).length;
      },
      appendRule(text) {
        const s = state(this);
        required(arguments.length, 1, 'CSSKeyframesRule', 'appendRule');
        const record = parseOneRule(String(text), s.protos);
        const rule = record && keyframe(s.protos, record, s.sheet, this);
        if (rule) {
          keyframeRules(this).push(rule);
          keyframesChanged(this);
        }
      },
      deleteRule(select) {
        state(this);
        required(arguments.length, 1, 'CSSKeyframesRule', 'deleteRule');
        const list = keyframeRules(this);
        let i;
        if (ACEMIR_RULES.has(state(this).protos.CSSRule)) i = findKeyframe28(list, select, true);
        else {
          const key = keyText(select);
          i = key === null ? -1 : findKeyframe(list, key);
        }
        if (i < 0) return;
        const [rule] = list.splice(i, 1);
        // (jsdom 27.1 to 28 find plain objects assigned to cssRules too)
        if (rule[S] !== undefined) detach(rule);
        keyframesChanged(this);
      },
      findRule(select) {
        required(arguments.length, 1, 'CSSKeyframesRule', 'findRule');
        if (ACEMIR_RULES.has(state(this).protos.CSSRule)) {
          const list = keyframeRules(this);
          const i = findKeyframe28(list, select, false);
          return i < 0 ? null : list[i];
        }
        const key = keyText(select);
        if (key === null) return null;
        state(this);
        const list = keyframeRules(this);
        const i = findKeyframe(list, key);
        return i < 0 ? null : list[i];
      },
      // Iterable over its keyframes (indexed properties) from jsdom 29;
      // 27.1.0 to 28 have another function (ACEMIR_SHAPE), earlier none.
      [Symbol.iterator]: Array.prototype.values,
    },
  },
  {
    name: 'CSSKeyframeRule',
    parent: 'CSSRule',
    members: {
      get keyText() {
        return state(this).keyText;
      },
      set keyText(v) {
        const s = state(this);
        const key = keyText(v);
        if (key === null) throw domError(`The key '${v}' is invalid and cannot be parsed.`, 'SyntaxError');
        s.keyText = key;
      },
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  {
    name: 'CSSNamespaceRule',
    parent: 'CSSRule',
    members: {
      get namespaceURI() {
        return state(this).namespaceURI;
      },
      get prefix() {
        return state(this).prefix;
      },
    },
  },
  {
    name: 'CSSRuleList',
    members: {
      get length() {
        return state(this).items().length;
      },
      item(index) {
        const s = state(this);
        required(arguments.length, 1, 'CSSRuleList', 'item');
        return s.items()[index >>> 0] ?? null;
      },
      // Over the live indexed properties, as jsdom's (collections.js).
      ...iterate,
    },
  },
  {
    name: 'MediaList',
    // Not iterable before jsdom 29 (black box 20.0.3 to 28.1.0: no @@iterator).
    compat(proto, { jsdom }) {
      if (jsdom < 29) delete proto[Symbol.iterator];
      if (jsdom >= 31) MEDIA31.add(proto);
      else if (jsdom >= 29) MEDIA30.add(proto);
    },
    members: {
      get mediaText() {
        return state(this).list.join(', ');
      },
      set mediaText(v) {
        state(this);
        setMediaText(this, v === null ? '' : v);
        cssomChanges.rev++;
      },
      get length() {
        return state(this).list.length;
      },
      item(index) {
        const s = state(this);
        required(arguments.length, 1, 'MediaList', 'item');
        return s.list[index >>> 0] ?? null;
      },
      // CSSOM: one query, appended unless already in the list.
      appendMedium(medium) {
        const list = state(this).list;
        required(arguments.length, 1, 'MediaList', 'appendMedium');
        const text = String(medium);
        const sources = state(this).sources;
        // (jsdom 31: split as the mediaText setter splits; #369 review)
        // (jsdom 29 and 30: the whole argument one query, a, b is not all;
        // #395 review)
        const queries = MEDIA30.has(Object.getPrototypeOf(this))
          ? [text]
          : splitMedia(sources === null ? text : urlNamesRead(text));
        if ((sources === null ? text.trim() : cssTrim(text)) === '' || queries.length !== 1) return;
        const m =
          sources === null
            ? normalizeMedium(queries[0], MEDIA30.has(Object.getPrototypeOf(this)))
            : serializeMedium31(cssTrim(queries[0]));
        const key = mediumKeyOf(this, sources);
        if (!list.some((q) => key(q) === key(m))) {
          list.push(m);
          sources?.push(cssTrim(queries[0]));
          cssomChanges.rev++;
        }
      },
      // CSSOM: removes every query equal to the one given.
      deleteMedium(medium) {
        const list = state(this).list;
        required(arguments.length, 1, 'MediaList', 'deleteMedium');
        const sources = state(this).sources;
        const proto = Object.getPrototypeOf(this);
        // (before jsdom 29: the first medium written exactly so, and
        // nothing thrown when there is none; 29 and 30: the first that is
        // the same query; 31: every one. Black box 20.0.3 to 31.0.1, #378)
        if (!MEDIA30.has(proto) && !MEDIA31.has(proto)) {
          const i = list.indexOf(String(medium));
          if (i < 0) return;
          list.splice(i, 1);
          cssomChanges.rev++;
          return;
        }
        // (jsdom 31: converted once; an argument of more than one query
        // removes nothing)
        if (sources !== null) medium = String(medium);
        if (sources !== null && splitMedia(urlNamesRead(medium)).length !== 1) return;
        const key = mediumKeyOf(this, sources);
        const m = key(
          sources === null
            ? normalizeMedium(medium, MEDIA30.has(Object.getPrototypeOf(this)))
            : serializeMedium31(cssTrim(medium)),
        );
        let removed = false;
        for (let i = 0; i < list.length; i++)
          if (key(list[i]) === m) {
            list.splice(i, 1);
            sources?.splice(i, 1);
            removed = true;
            if (sources === null) break;
            i--;
          }
        if (!removed) {
          // (jsdom 31 throws for no empty medium)
          if (sources !== null && cssTrim(medium) === '') return;
          throw domError(`Failed to delete '${medium}'.`, 'NotFoundError');
        }
        cssomChanges.rev++;
      },
      toString() {
        return state(this).list.join(', ');
      },
      // Over the live indexed properties, as jsdom 29's (collections.js);
      // earlier jsdom's MediaList is not iterable (compat).
      ...iterate,
    },
  },
  {
    name: 'StyleSheetList',
    members: {
      get length() {
        return state(this).items().length;
      },
      item(index) {
        const s = state(this);
        required(arguments.length, 1, 'StyleSheetList', 'item');
        return s.items()[index >>> 0] ?? null;
      },
      // Over the live indexed properties, as jsdom's (collections.js).
      ...iterate,
    },
  },
  {
    name: 'StyleSheet',
    // jsdom 20 to 26 (black box): style sheets are plain CSSOM objects
    // without ownerNode, href, title or type (tanstack-query's devtools
    // copy a sheet's ownerNode id only when there is one). jsdom 27 to 29
    // give an internal object as ownerNode; warpdom gives the element, as
    // jsdom 30 does (deliberate deviation, PLAN.md).
    compat(proto, { jsdom }) {
      if (jsdom < 27) for (const name of ['ownerNode', 'href', 'title', 'type']) delete proto[name];
    },
    members: [
      {
        get type() {
          state(this);
          return 'text/css';
        },
        get href() {
          return state(this).href;
        },
        get ownerNode() {
          state(this);
          return ownerNodeOf(this);
        },
        get parentStyleSheet() {
          return state(this).parentSheet;
        },
        get title() {
          return state(this).title;
        },
      },
      mediaMember,
      {
        get disabled() {
          return state(this).disabled;
        },
        set disabled(v) {
          state(this).disabled = !!v;
          cssomChanges.rev++;
        },
      },
    ],
  },
  {
    name: 'CSSStyleSheet',
    parent: 'StyleSheet',
    // The media and disabled options apply (jsdom ignores them).
    construct: (w, self, [options] = []) => {
      const protos = w[S].protos;
      const media = options?.media;
      let baseURL = String(fallbackBaseURL(w.document));
      if (options?.baseURL != null) {
        try {
          baseURL = new URL(String(options.baseURL), baseURL).href;
        } catch {
          throw domError(`Invalid base URL '${options.baseURL}'.`, 'NotAllowedError');
        }
      }
      self[S] = newSheet(protos, {
        baseURL,
        constructed: true,
        constructorDoc: w.document,
        disabled: !!options?.disabled,
        media: mediaList(protos, media?.[S]?.list ? media.mediaText : (media ?? '')),
      })[S];
      if (legacyRules(protos)) self.parentStyleSheet = null;
      return self;
    },
    members: {
      get ownerRule() {
        return state(this).ownerRule;
      },
      get cssRules() {
        state(this);
        return cssRuleList(this);
      },
      get rules() {
        state(this);
        return cssRuleList(this);
      },
      insertRule(rule, index = 0) {
        state(this);
        required(arguments.length, 1, 'CSSStyleSheet', 'insertRule');
        return insertRule(this, rule, index, this, null, false);
      },
      deleteRule(index) {
        state(this);
        required(arguments.length, 1, 'CSSStyleSheet', 'deleteRule');
        deleteRule(this, index);
      },
      addRule(selector = 'undefined', style = 'undefined', index = undefined) {
        const s = state(this);
        insertRule(this, `${selector} { ${style} }`, index === undefined ? s.rules.length : index, this, null, false);
        return -1;
      },
      removeRule(index = 0) {
        state(this);
        deleteRule(this, index);
      },
      replaceSync(text) {
        const s = state(this);
        required(arguments.length, 1, 'CSSStyleSheet', 'replaceSync');
        if (!s.constructed)
          throw domError("Can't call replaceSync on non-constructed CSSStyleSheets.", 'NotAllowedError');
        const old = s.rules;
        s.rules = sheetRules(s.protos, String(text), this).filter((r) => !isImport(r));
        // jsdom 27.4.0 and 28.1.0 leave the old rules in the sheet, and in
        // their parent rules (black box, #120); before jsdom 27 there is no
        // replaceSync() (warpdom's keeps them there too).
        if (OWN_CSSOM.has(s.protos.CSSRule)) for (const rule of old) detach(rule, true);
        cssomChanges.rev++;
      },
      replace(text) {
        try {
          const s = state(this);
          required(arguments.length, 1, 'CSSStyleSheet', 'replace');
          if (!s.constructed)
            throw domError("Can't call replace on non-constructed CSSStyleSheets.", 'NotAllowedError');
          this.replaceSync(text);
          return Promise.resolve(this);
        } catch (e) {
          return Promise.reject(e);
        }
      },
    },
  },
  // CSS Mixins 1's @function rules (#269 part G1b; hidden before jsdom 31,
  // window-features.js LATER_GLOBALS).
  {
    name: 'CSSFunctionRule',
    parent: 'CSSGroupingRule',
    members: {
      getParameters() {
        return functionParameters31(state(this).data);
      },
      get name() {
        return state(this).data.name;
      },
      get returnType() {
        return state(this).data.returns.text;
      },
    },
  },
  {
    name: 'CSSFunctionDeclarations',
    parent: 'CSSRule',
    members: {
      get style() {
        return state(this).style;
      },
      set style(v) {
        state(this).style.cssText = v;
      },
    },
  },
  // CSS Pseudo-Elements 4 (CSSOM's pseudo-element object), as jsdom 31
  // has it (black box, 31.0.1): an interface of its own (no EventTarget),
  // with no way to get one (no Element.prototype.pseudo); its global from
  // jsdom 31 (window-features.js LATER_GLOBALS).
  {
    name: 'CSSPseudoElement',
    members: {
      // (no nested pseudo-elements)
      pseudo(type) {
        pseudoState(this);
        required(arguments.length, 1, 'CSSPseudoElement', 'pseudo');
        void type;
        return null;
      },
      get type() {
        return pseudoState(this).pseudo;
      },
      get element() {
        return pseudoState(this).element;
      },
      get parent() {
        return pseudoState(this).element;
      },
      get selectorText() {
        return pseudoState(this).pseudo;
      },
    },
  },
];

// A CSSPseudoElement's state; nothing makes one yet, so any receiver is
// an illegal one (#352 review).
function pseudoState(object) {
  const s = state(object);
  if (s.pseudoElement !== true) throw new TypeError('Illegal invocation');
  return s;
}

// The rule interfaces and CSSStyleSheet take their shape from the profile
// (compat.cssomShape): descriptors per variant, built once per module load.
for (const iface of CSSOM_INTERFACES) {
  const { name } = iface;
  if (!(name in CSSOM_SHAPE || name in ACEMIR_SHAPE)) continue;
  iface.variant = ruleVariant;
  iface.adjust = (descriptors, variant) => adjustRule(name, descriptors, variant);
}
