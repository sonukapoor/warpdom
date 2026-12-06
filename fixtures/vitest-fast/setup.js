// A setup file runs before each file; its imports load once per worker without isolation.
import { vi } from 'vitest';
import './setup-dep.js';

globalThis.__setupRuns = (globalThis.__setupRuns ?? 0) + 1;
// A member the setup stubs and unstubs, and an import it loads once then
// changes: each later file starts with the import's (#230).
globalThis.__statusAtSetup ??= [];
if (globalThis.__setupRuns > 1) globalThis.__statusAtSetup.push(window.status);
// Likewise a member the setup spies on, sharing a vi.fn() with another (#236 review).
globalThis.__sharedAtSetup ??= [];
if (globalThis.__setupRuns > 1) globalThis.__sharedAtSetup.push(window.resizeBy.fromDep === true);
// Whether members holding a vi.fn() the setup spies on kept their own
// descriptors: resizeTo's, not resizeBy's, and stop's as the last setup
// changed it (#236 review).
const enumerable = (key) => Object.getOwnPropertyDescriptor(window, key).enumerable;
globalThis.__flagsAtSetup ??= [];
if (globalThis.__setupRuns > 1) globalThis.__flagsAtSetup.push([enumerable('resizeTo'), enumerable('stop')]);
// Whether warpdom's reset (run before this file) put back a previous
// file's mocks of the members mocked twice below, or left the spy of one
// (#230), for any file so far (it must not; this file's setup would undo
// some of them again).
const accessors = (key) => Object.values(Object.getOwnPropertyDescriptor(window, key));
const leftMocks = [window.moveTo, window.scrollBy, window.moveBy, ...accessors('pageYOffset'), ...accessors('scrollY')]
  .filter((f) => typeof f === 'function')
  .map((f) => vi.isMockFunction(f));
globalThis.__mocksAtSetup = (globalThis.__mocksAtSetup ?? leftMocks.map(() => false)).map((left, i) => left || leftMocks[i]);
// Whether the reset left a spy of the three sequences below, for each file
// after the first, and kept the setter setup-later-dep.js put on toolbar (#241).
const getterOf = (key) => Object.getOwnPropertyDescriptor(window, key)?.get;
globalThis.__leftoversAtSetup ??= [];
if (globalThis.__setupRuns > 1)
  globalThis.__leftoversAtSetup.push([
    vi.isMockFunction(window.print),
    vi.isMockFunction(getterOf('menubar')),
    vi.isMockFunction(getterOf('toolbar')),
    Object.getOwnPropertyDescriptor(window, 'toolbar').set?.fromDep === true,
    // (#411 review: what modules changed after the mocks ended stays)
    Object.getOwnPropertyDescriptor(window, 'blur').set?.fromLaterDep === true && window.blur.fromDep === true,
    window.focus.fromLaterDep === true,
    getterOf('captureEvents')?.fromLaterDep === true,
  ]);
// A spy of an accessor member's function (behind a getter Vitest puts in
// front of it), and of the member's setter: Vitest 4 and 5's
// restoreAllMocks leaves the getter, so the vi.spyOn after it returns the
// spy; its original is the member before the first spy (#241).
vi.spyOn(window, 'print');
vi.spyOn(window, 'print', 'set');
// Spies on both accessors of toolbar: restoreAllMocks leaves the getter spy,
// and setup-later-dep.js then changes only the setter (#241).
vi.spyOn(window, 'toolbar', 'get');
vi.spyOn(window, 'toolbar', 'set');
// Spies on both accessors of one member, Vitest's restoreAllMocks (4 and
// 5 leave the getter spy), and a spy of the getter again, which returns
// that spy: their original is the member before the first spies (#236 review).
// The getter Vitest leaves in front of a spy, a setter setup-later-dep.js
// then puts on the member, and a stub after it: the stub's original keeps
// that setter (#411 review).
vi.spyOn(window, 'blur');
vi.spyOn(window, 'blur', 'set');
// A spy of a vi.fn() a member holds, ended by restoreAllMocks, then
// restored after setup-later-dep.js replaced the member: the module's
// function stays (#411 review).
const focusMock = vi.spyOn(window, 'focus');
vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1);
vi.spyOn(window, 'scrollY', 'set');
vi.restoreAllMocks();
// A spy of a vi.fn() a member holds, restored after setup-later-dep.js
// made the member an accessor, whose setter then changes: the module's
// getter stays (#411 review).
// (guarded: the reset used to leave captureEvents without a getter)
const captureMock = typeof window.captureEvents === 'function' ? vi.spyOn(window, 'captureEvents') : null;
vi.spyOn(window, 'scrollY', 'get').mockReturnValue(1);
vi.spyOn(window, 'print');
// Spies on both accessors of menubar, restored the getter's first: the
// setter's restore puts the getter spy back (Vitest 4 and 5) (#241).
const menubarGetter = vi.spyOn(window, 'menubar', 'get');
const menubarSetter = vi.spyOn(window, 'menubar', 'set');
menubarGetter.mockRestore();
menubarSetter.mockRestore();
// A spy of a global vi.fn() a module loaded once set returns that vi.fn().
vi.spyOn(window, '__persistentMock');
// The same vi.fn() through a member whose descriptor changes after the first run.
if (globalThis.__setupRuns > 1)
  Object.defineProperty(window, 'stop', { value: window.stop, writable: true, enumerable: true, configurable: true });
vi.spyOn(window, 'stop');
// A stub and a spy undone during the setup, then made again after an import
// loaded once changed the members: their originals are the import's (#201).
vi.stubGlobal('devicePixelRatio', 2);
// Stubs the import then matches: it defines each member with the stub's
// descriptor, value included (#230).
vi.stubGlobal('screenLeft', 500);
vi.stubGlobal('screenTop', 900);
// Not stubbed again after the import changes it.
vi.stubGlobal('status', 'stub');
// A stub and a spy of it, both undone by unstubbing, then a stub after the
// import changes the member: its original is the import's (#236 review).
vi.stubGlobal('moveBy', () => {});
vi.spyOn(window, 'moveBy');
vi.unstubAllGlobals();
vi.spyOn(window, 'screenX', 'get').mockReturnValue(2).mockRestore();
vi.spyOn(window, 'scrollBy').mockRestore();
// Two members holding one vi.fn(): vi.spyOn returns it for both, and its
// mockRestore ends both spies (#236 review).
vi.spyOn(window, 'resizeBy');
vi.spyOn(window, 'resizeTo');
window.resizeBy.mockRestore();
// Spies on both accessors, the getter's restored first, which removes the
// setter spy too; stubbed after the import changes it (#236 review).
const scrollXGetter = vi.spyOn(window, 'scrollX', 'get');
vi.spyOn(window, 'scrollX', 'set');
scrollXGetter.mockRestore();
await import('./setup-later-dep.js');
vi.stubGlobal('blur', () => {});
focusMock.mockRestore();
captureMock?.mockRestore();
Object.defineProperty(window, 'captureEvents', {
  ...Object.getOwnPropertyDescriptor(window, 'captureEvents'),
  set: function () {},
});
vi.stubGlobal('scrollX', 500);
vi.stubGlobal('devicePixelRatio', 500);
// Stubs whose originals are the import's, equal to the earlier stubs (#230).
vi.stubGlobal('screenLeft', 600);
vi.stubGlobal('screenTop', 500);
vi.stubGlobal('moveBy', () => {});
vi.spyOn(window, 'screenX', 'get').mockReturnValue(1);
// A new spy of the function the import's vi.fn() getter returns.
vi.spyOn(window, 'scrollBy');
// A global only later runs add, and a window member each run replaces (a
// matchMedia mock): warpdom's reset, run before this file, must keep both.
if (globalThis.__setupRuns > 1) globalThis.__setupLater = globalThis.__setupRuns;
const matchMedia = () => ({ matches: false });
matchMedia.run = globalThis.__setupRuns;
Object.defineProperty(window, 'matchMedia', { value: matchMedia, writable: true, configurable: true });
// A Vitest stub and an accessor spy each run makes: Vitest's cleanup before
// the next file undoes them, and warpdom's reset must not put them back
// (the next run's stub would then take the stub as the original value).
vi.stubGlobal('innerHeight', 500);
vi.spyOn(window, 'outerHeight', 'get').mockReturnValue(1);
// A stub and a spy of members setup-dep.js changed once: undone, they are 900 (#201).
vi.stubGlobal('outerWidth', 500);
vi.spyOn(window, 'screenY', 'get').mockReturnValue(1);
// A stub, then a spy of it, of a member setup-dep.js changed: undone (the
// spy first), it is setup-dep.js's.
vi.stubGlobal('moveTo', () => {});
vi.spyOn(window, 'moveTo');
// A stub that leaves setup-dep.js's descriptor as it is, a redefinition,
// and a second stub: Vitest keeps the first stub's original, 900 (#230).
vi.stubGlobal('pageXOffset', 900);
Object.defineProperty(window, 'pageXOffset', { value: 800, writable: true, enumerable: true, configurable: true });
vi.stubGlobal('pageXOffset', 500);
// Spies on both accessors of one member: Vitest 4 and 5's restoreAllMocks
// leaves the getter spy; the reset must not leave it, or put the spies
// back, for the next file (#230).
vi.spyOn(window, 'pageYOffset', 'get').mockReturnValue(1);
vi.spyOn(window, 'pageYOffset', 'set');
