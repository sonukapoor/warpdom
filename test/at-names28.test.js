// At-rule names in jsdom 27.1 to 28 (black box 27.4.0 and 28.1.0; #430):
// read as written, case and all. An at-rule whose name is not one jsdom
// knows (@MEDIA, @Media, @foo, @font-feature-values) is read as a style
// rule when its block has a block in it, the at-rule text its selector
// (comments left out, & before it in a style rule), and is dropped
// otherwise (@FONT-FACE { font-family: a }, @foo { color: red }); so is a
// statement (@LAYER x;, @IMPORT url(a);). insertRule() throws a
// SyntaxError for the ones dropped.
import { parity } from './parity.js';

const sheetOf = (w, css) => {
  const style = w.document.createElement('style');
  style.textContent = css;
  w.document.head.append(style);
  return style.sheet;
};

// (jsdom also logs "Could not parse CSS stylesheet" for each rule it
// drops, which warpdom does not; left out here)
function quiet(scenario) {
  return (w) => {
    const original = console.error;
    console.error = () => {};
    try {
      return scenario(w);
    } finally {
      console.error = original;
    }
  };
}

const SHEETS = [
  '@MEDIA print { .a { color: red } }',
  '@Media print { .a { color: red } }',
  '@SUPPORTS (x:y) { .a {} }',
  '@KEYFRAMES k { from { color: red } }',
  '@-WEBKIT-KEYFRAMES k { from {} }',
  // (any vendor prefix, in any case, before keyframes in lower case)
  '@-WebKit-keyframes k { from { color: red } }',
  '@-WEBKIT-keyframes k { from { color: red } }',
  '@-webkit-KEYFRAMES k { from { color: red } }',
  '@-MOZ-keyframes k { from { color: red } }',
  '@-Ms-keyframes k { from { color: red } }',
  '@-x-keyframes k { from { color: red } }',
  '@Keyframes k { from { color: red } }',
  '@-webkit-media k { from { color: red } }',
  '@LAYER x { .a {} }',
  '@CONTAINER (width > 0) { .a {} }',
  '@SCOPE (.a) { .b {} }',
  '@FONT-FACE { .a {} }',
  '@PAGE { .a {} }',
  '@IMPORT url(a) { .a {} }',
  // (dropped: no block in the block, or a statement)
  '@FONT-FACE { font-family: a }',
  '@PAGE { color: red }',
  '@MEDIA print { color: red }',
  '@LAYER x;',
  '@IMPORT url(a);',
  '@NAMESPACE x url(y);',
  '@COUNTER-STYLE c { system: cyclic }',
  '@CHARSET "x";',
  '@foo;',
  '@foo x;',
  '@foo { color: red }',
  '@foo x{}',
  '@foo { }',
  // (names jsdom does not know, in lower case too)
  '@foo x { .a {} } .b { color: red }',
  '@foo { color: red; .b { top: 0 } }',
  '@foo  x  y { .a {} }',
  '@foo /*c*/ x { .a {} }',
  '@foo (a:b) { .a {} }',
  '@foo x{.a{}}',
  '@foo x { .a {} .b {} }',
  '@foo x { color: red; .a {} }',
  '@foo x { @media print { .a {} } }',
  '@foo x { .a { .b {} } }',
  '@foo x { & {} }',
  '@foo, .b { .a {} }',
  '@foo > .b { .a {} }',
  '@document url(a) { .a {} }',
  '@charset x { .a {} }',
  '@font-feature-values a { @swash { b: 1 } }',
  '@position-try --x { .a {} }',
  '@view-transition x { .a {} }',
  '@font-palette-values --x { .a {} }',
  '@function --x { .a {} }',
  '@viewport x { .a {} }',
  '@margin x { .a {} }',
  '@top-left x { .a {} }',
  '@custom-media x { .a {} }',
  '@nest x { .a {} }',
  // (names jsdom knows, dropped as before)
  '@property --x { .a {} }',
  '@namespace x { .a {} }',
  '@scope x { .a {} }',
  // (nested)
  '.a { @MEDIA print { .b {} } }',
  '.a { @foo x { .b {} } }',
  '.a { @foo x { color: red } }',
  '@media print { @foo x { .b {} } }',
  '@media print { @MEDIA x { .b {} } }',
  '@supports (x:y) { @foo z { .b {} } }',
  '@layer l { @Foo z { .b {} } }',
  // (& from a style rule anywhere above, through group rules, but not
  // through @scope; #443 review)
  '.a { @media screen { @foo x { .b {} } } }',
  '.a { @supports (x:y) { @layer l { @foo x { .b {} } } } }',
  '.a { @media screen { .c { @foo x { .b {} } } } }',
  '.a { @scope (.s) { @foo x { .b {} } } }',
  '.a { @scope (.s) { .c { @foo x { .b {} } } } }',
  '@scope (.s) { @foo x { .b {} } }',
  // (any vendor prefix on keyframes in a style rule too; #443 review)
  '.a { @-x-keyframes k { from {} } @-ms-keyframes k { from {} } @-WebKit-keyframes k { from {} } @-x-KEYFRAMES k {} }',
  '@media print { @-x-keyframes k { from {} } @-ms-keyframes j { to {} } }',
];

for (const jsdom of [27, 28]) {
  parity(
    `an at-rule with a name jsdom does not know (jsdom ${jsdom})`,
    quiet((w) =>
      SHEETS.map((css) => {
        const rules = [...sheetOf(w, css).cssRules];
        return rules.map((r) => [r.constructor.name, r.cssText, r.selectorText ?? null]);
      }),
    ),
    { jsdom },
  );

  parity(
    `insertRule() with an at-rule name jsdom does not know (jsdom ${jsdom})`,
    (w) => {
      const sheet = sheetOf(w, '');
      return [
        '@MEDIA print { .a {} }',
        '@FONT-FACE { font-family: a }',
        '@foo x { .a {} }',
        '@foo { color: red }',
        '@PAGE {}',
        '@LAYER x;',
        '@IMPORT url(a);',
      ].map((text) => {
        try {
          sheet.insertRule(text, sheet.cssRules.length);
          return sheet.cssRules[sheet.cssRules.length - 1].cssText;
        } catch (e) {
          return `${e.name}: ${e.message}`;
        }
      });
    },
    { jsdom },
  );

  // (the name as written in a rule's block too: an upper-case @IMPORT,
  // @NAMESPACE or @COUNTER-STYLE is no name jsdom knows; #443 review)
  parity(
    `insertRule() into a rule with an at-rule name jsdom does not know (jsdom ${jsdom})`,
    (w) =>
      ['.a {}', '@media print {}', '@scope (.s) {}', '@supports (x:y) {}', null].flatMap((host) =>
        [
          '@IMPORT url(a) { .b {} }',
          '@NAMESPACE x { .b {} }',
          '@COUNTER-STYLE x { .b {} }',
          '@import url(a) { .b {} }',
          '@IMPORT url(a);',
          '@Namespace x;',
          '@import url(a);',
        ]
          // (at the top an @import rule in jsdom, not modeled)
          .filter((text) => host !== null || text !== '@import url(a) { .b {} }')
          .map((text) => {
            const sheet = sheetOf(w, host ?? '');
            const target = host === null ? sheet : sheet.cssRules[0];
            try {
              const rule = target.cssRules[target.insertRule(text, 0)];
              return [rule.constructor.name, rule.cssText];
            } catch (e) {
              return `${e.name}: ${e.message}`;
            }
          }),
      ),
    { jsdom },
  );
}
