const assert = require('node:assert/strict');
const core = require('./content/core.js');

assert.equal(core.indexComplete({ indexed: 12, total: 12 }), true);
assert.equal(core.indexComplete({ indexed: 100, total: 240 }), false, 'partially indexed text must not be used');
assert.equal(core.indexComplete({ indexed: 0, total: 0 }), false);
assert.equal(core.indexComplete(null), false);
assert.equal(core.shortName('Perplexity'), 'Perplexity');
assert.equal(core.shortName('very-long-hostname.example.org'), 'very-long-hostn…');
assert.equal([...core.shortName('very-long-hostname.example.org')].length, 16);

(async () => {
  globalThis.JSWindowActorChild = class {};
  const { AISidebarComposeChild: Child } = await import('./content/ComposeChild.sys.mjs');
  const long = Array.from({ length: 4000 }, (_, i) => `Paragraph ${i} of the paper.`).join('\n\n');

  // Whitespace differences from the rich editor must not count as a partial insert.
  assert.equal(Child.matches(long.replace(/\n\n/g, '\n'), long), true);
  assert.equal(Child.matches(long.slice(0, long.length / 2), long), false);
  assert.equal(Child.matches('', long), false);
  assert.equal(Child.matches('', long, true), true, 'site consumed the paste itself');

  function run({ onPaste, text }) {
    const calls = { paste: 0, insertText: 0 };
    const editor = {
      tagName: 'DIV', innerText: '', textContent: '', focus() {},
      ownerGlobal: {
        DataTransfer: class { setData(type, value) { this.value = value; } },
        ClipboardEvent: class { constructor(type, init) { this.clipboardData = init.clipboardData; } },
      },
      dispatchEvent(event) { calls.paste++; return onPaste(editor, event); },
    };
    const doc = { location: { origin: 'https://x.test' }, querySelector: () => editor,
      execCommand(name, _, value) { calls.insertText++; editor.innerText = value; return true; } };
    const actor = new Child();
    Object.defineProperty(actor, 'document', { value: doc });
    const result = actor.receiveMessage({ name: 'compose', data: { text, origin: 'https://x.test', selectors: ['x'] } });
    return { result, calls };
  }

  let r = run({ text: long, onPaste: (editor, event) => { editor.innerText = event.clipboardData.value; return true; } });
  assert.deepEqual(r.result.ok, true);
  assert.equal(r.calls.insertText, 0, 'paste path must not use slow insertText');

  r = run({ text: long, onPaste: () => true });
  assert.equal(r.calls.insertText, 1, 'falls back when paste inserted nothing');
  assert.equal(r.result.ok, true);

  r = run({ text: long, onPaste: () => false });
  assert.equal(r.calls.insertText, 0, 'a paste cancelled by the site is not repeated');
  assert.equal(r.result.ok, true);

  // Large papers are not rejected any more.
  const big = 'a '.repeat(600000);
  r = run({ text: big, onPaste: (editor, event) => { editor.innerText = event.clipboardData.value; return true; } });
  assert.equal(r.result.ok, true);
  console.log('compose tests passed');
})().catch(error => { console.error(error); process.exit(1); });
