const assert = require('node:assert/strict');
const sc = require('./content/shortcut.js');
const sites = require('./content/sites.js');

assert.equal(sc.normalize('accel+E'), 'accel+E');
assert.equal(sc.normalize('shift+accel+E'), 'accel+shift+E');
for (const bad of ['', 'E', 'shift+E', 'accel+', 'accel+EE', 'foo+E', 'accel+accel+E', 'accel+F13'])
  assert.equal(sc.normalize(bad), null, bad);
assert.equal(sc.normalize('F5'), 'F5');

const ev = (code, mods = {}) => ({ code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
assert.equal(sc.fromEvent(ev('KeyE', { metaKey: true }), true), 'accel+E');
assert.equal(sc.fromEvent(ev('KeyE', { ctrlKey: true }), true), 'control+E');
assert.equal(sc.fromEvent(ev('KeyE', { ctrlKey: true }), false), 'accel+E');
assert.equal(sc.fromEvent(ev('Digit1', { ctrlKey: true, altKey: true }), false), 'accel+alt+1');
assert.equal(sc.fromEvent(ev('ControlLeft', { ctrlKey: true }), false), null);
assert.equal(sc.fromEvent(ev('KeyE'), false), null);

assert.equal(sc.format('accel+shift+E', true), '⇧⌘E'.replace('⇧⌘', '⌘⇧'));
assert.equal(sc.format('accel+shift+E', false), 'Ctrl+Shift+E');
assert.deepEqual(sc.keyAttributes('accel+alt+E'), { modifiers: 'accel,alt', key: 'E' });
assert.deepEqual(sc.keyAttributes('F5'), { modifiers: '', keycode: 'VK_F5' });
assert.equal(sc.isReserved('accel+C'), true);
assert.equal(sc.isReserved('accel+E'), false);

const key = (id, attrs) => ({ id, getAttribute: n => attrs[n] ?? null });
const keys = [key('mine', { key: 'E', modifiers: 'accel' }), key('find', { key: 'f', modifiers: 'accel' }),
  key('gpt', { key: 'G', modifiers: 'accel,shift' })];
assert.equal(sc.findConflict('accel+E', keys, 'mine'), null);
assert.equal(sc.findConflict('accel+E', keys, 'other').id, 'mine');
assert.equal(sc.findConflict('accel+F', keys, 'mine').id, 'find');
assert.equal(sc.findConflict('accel+shift+G', keys, 'mine').id, 'gpt');
assert.equal(sc.findConflict('accel+alt+F', keys, 'mine'), null);

assert.equal(sites.resolve('claude').url, 'https://claude.ai/new');
assert.equal(sites.resolve('nope').id, 'chatgpt');
assert.equal(sites.resolve('custom', 'http://insecure.example').id, 'chatgpt');
assert.equal(sites.resolve('custom', 'https://' + 'user' + ':' + 'secret' + '@x.example/').id, 'chatgpt');
const custom = sites.resolve('custom', 'https://www.example.com/chat');
assert.deepEqual([custom.id, custom.name, custom.hosts], ['custom', 'example.com', ['www.example.com']]);
assert.deepEqual(sites.bridgeDomains(sites.resolve('gemini')), []);
assert.deepEqual(sites.bridgeDomains(sites.resolve('claude')), ['claude.ai']);
const chat = sites.resolve('chatgpt');
assert.equal(sites.restorableURL(chat, 'https://chatgpt.com/c/abc?x=1#y'), 'https://chatgpt.com/c/abc');
assert.equal(sites.restorableURL(chat, 'https://evil.example/c/abc'), null);
assert.equal(sites.restorableURL(chat, 'http://chatgpt.com/'), null);
console.log('PASS: shortcut parsing, recording, conflicts and site resolution.');

// Key-event matching used by the window, reader and sidebar-page handlers.
{
  const ev = (code, mods = {}) => ({ code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
  assert.equal(sc.fromEvent(ev('KeyE', { metaKey: true }), true), sc.defaultFor());
  assert.equal(sc.fromEvent(ev('KeyE', { ctrlKey: true }), false), sc.defaultFor());
  assert.equal(sc.fromEvent(ev('KeyE', { ctrlKey: true }), true), 'control+E', 'Ctrl+E is not the Mac default');
  assert.notEqual(sc.fromEvent(ev('KeyE'), true), sc.defaultFor(), 'bare E never toggles');
  assert.notEqual(sc.fromEvent(ev('KeyE', { metaKey: true, shiftKey: true }), true), sc.defaultFor());
  const matches = sites.actorMatches('https://ai.example.org/chat');
  for (const host of ['chatgpt.com', 'claude.ai', 'gemini.google.com', 'www.perplexity.ai', 'copilot.microsoft.com', 'ai.example.org'])
    assert.ok(matches.includes(`https://${host}/*`), host + ' needs the compose actor');
  assert.ok(!sites.actorMatches('http://insecure.test').some(m => m.includes('insecure.test')));
}
