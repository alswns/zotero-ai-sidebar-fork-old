const assert = require('node:assert/strict');
const core = require('./content/core.js');


// Paper summaries hand over identifiers and a link, never the paper text.
{
  assert.equal(core.normalizeDOI('doi:10.1038/nature12373'), '10.1038/nature12373');
  assert.equal(core.normalizeDOI('https://doi.org/10.1038/nature12373'), '10.1038/nature12373');
  assert.equal(core.normalizeDOI('not a doi'), '');
  const base = { question: 'Q', title: 'A Paper', authors: ['Ada Lovelace', 'Alan Turing'], year: '2020', abstract: 'ABSTRACT TEXT', lang: 'ko' };
  let r = core.buildReference({ ...base, ids: { doi: '10.1038/nature12373', url: 'https://example.org/p' } });
  assert.match(r.prompt, /https:\/\/doi\.org\/10\.1038\/nature12373/);
  assert.doesNotMatch(r.prompt, /ABSTRACT TEXT/);
  assert.match(r.prompt, /Ada Lovelace, Alan Turing/);
  assert.equal(r.link.kind, 'doi');
  assert.equal(core.buildReference({ ...base, ids: { url: 'https://example.org/p' } }).link.kind, 'url');
  assert.equal(core.buildReference({ ...base, ids: { url: 'javascript:alert(1)', arxiv: 'arXiv:2101.00001' } }).link.url, 'https://arxiv.org/abs/2101.00001');
  assert.equal(core.buildReference({ ...base, ids: { pmid: '123456' } }).link.kind, 'pmid');
  assert.equal(core.buildReference({ ...base, ids: { isbn: '978-0-306-40615-7' } }).link.kind, 'isbn');
  r = core.buildReference({ ...base, ids: {} });
  assert.equal(r.link, null);
  assert.match(r.prompt, /ABSTRACT TEXT/);
  assert.ok(r.prompt.length < 2000);
}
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
  // A long text missing only its middle must not pass, and a short one must match exactly.
  const norm = long.replace(/\s+/g, ' ').trim();
  const mid = Math.floor(norm.length / 2);
  const hollow = norm.slice(0, mid - 20) + norm.slice(mid + 60);
  assert.equal(Child.matches(hollow, long), false);
  const shortText = '<논문자료>\nthe selected passage about assemblies\n</논문자료>';
  assert.equal(Child.matches('<논문자료>\n\n</논문자료>', shortText), false, 'wrapper without the selection is a failure');
  assert.equal(Child.matches(shortText.replace(/\n/g, '\n\n'), shortText), true);
  assert.equal(Child.matches('', long), false);
  // Autolinking, curly quotes, NBSP and zero-width characters must not fail the check.
  {
    const authors = ["Abby O'Neill", 'Linxi "Jim" Fan', 'Ada Lovelace'];
    const ref = core.buildReference({ question: 'Q?', title: 'Open X-Embodiment', authors: ['Open X.-Embodiment Collaboration', ...authors, 'D', 'E'], year: '2025',
      ids: { doi: '10.48550/arXiv.2310.08864' }, lang: 'ko' });
    assert.match(ref.prompt, /저자: Abby O'Neill, Linxi "Jim" Fan, Ada Lovelace 외/);
    assert.doesNotMatch(ref.prompt, /Collaboration|, D/);
    assert.ok(ref.prompt.indexOf('arxiv.org/abs/2310.08864') < ref.prompt.indexOf('doi.org/10.48550'));
    const edited = ref.prompt.replace(/'/g, '\u2019').replace(/"/g, '\u201D').replace(/\n\n/g, '\n\u00a0\n').replace('Open', 'Op\u200Ben');
    assert.equal(Child.matches(edited, ref.prompt), true);
    assert.equal(Child.matches(edited.replace(/링크: \S+/g, ''), ref.prompt), false);
  }
  assert.equal(core.buildReference({ question: 'Q', authors: ['Only Collab Collaboration'], ids: {}, abstract: 'a' }).prompt.includes('Only Collab Collaboration'), true);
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

  // Ordinary prompts use insertText, not the paste path.
  r = run({ text: 'short selected passage', onPaste: () => { throw new Error('paste must not be used'); } });
  assert.equal(r.calls.insertText, 1);
  assert.equal(r.result.ok, true);

  // Large papers are not rejected any more.
  const big = 'a '.repeat(600000);
  r = run({ text: big, onPaste: (editor, event) => { editor.innerText = event.clipboardData.value; return true; } });
  assert.equal(r.result.ok, true);
  // Diagnostics, ratio-based success and the fallback chain.
  r = run({ text: 'short selected passage', onPaste: () => true });
  assert.equal(r.result.detail.selector, 'x');
  assert.equal(r.result.detail.method, 'insertText');
  assert.equal(r.result.detail.length, r.result.detail.expected);

  const sites = require('./content/sites.js');
  assert.equal(sites.method('bogus'), 'auto');
  assert.equal(sites.method('url'), 'url');
  const chat = sites.resolve('chatgpt');
  assert.equal(sites.promptURL(chat, 'a b'), 'https://chatgpt.com/?q=a%20b');
  assert.equal(sites.promptURL(chat, 'x'.repeat(7000)), null);
  assert.equal(sites.promptURL(sites.resolve('gemini'), 'x'), null);
  assert.equal(sites.resolve('claude').urlSends, false);
  // Selection prompt: page, context, link, short-selection wording, sentence expansion.
  {
    const pageText = 'Intro text. ' + 'word '.repeat(200) + 'Emergent skills evaluation We test transfer. ' + 'tail '.repeat(200);
    const ctx = core.contextAround(pageText, 'Emergent skills evaluation');
    assert.ok(ctx.before.length <= 800 && ctx.before.length > 100 && ctx.after.length > 100 && ctx.after.startsWith('We test transfer'));
    assert.equal(core.contextAround(pageText, 'not on this page'), null);
    assert.equal(core.contextAround('', 'x'), null);

    // A drag that stops mid-sentence is expanded to the full sentence; hyphenation, ligatures and abbreviations are tolerated.
    const page = 'Table 2 shows results. We report Emergent Skills and Gener-\nalization Evaluation (row (4) vs row (7)), which we \ufb01nd encouraging. Fig. 3 shows more. Next.';
    const cut = 'Emergent Skills and Generalization Evaluation (row (4) vs row (7)), which we';
    const e = core.contextAround(page, cut);
    assert.equal(e.sentence, 'We report Emergent Skills and Generalization Evaluation (row (4) vs row (7)), which we find encouraging.');
    assert.equal(e.match, cut);
    assert.equal(e.before, 'Table 2 shows results. We report');
    assert.equal(core.contextAround('See Fig. 3 for e.g. more. Done here. Next one.', 'for e.g. more').sentence, 'See Fig. 3 for e.g. more.');
    assert.ok(core.locate('aaa bbb ccc ' + 'x '.repeat(30) + 'ddd eee fff', 'aaa bbb ccc ' + 'x '.repeat(30).trim() + ' q ddd eee fff') === null);
    assert.equal(core.pageTextFromItems([{ str: 'Hello ' }, { str: 'world', hasEOL: true }, { str: 'next' }]), 'Hello world\nnext');

    const args = { question: 'LONGQ', shortQuestion: 'SHORTQ', title: 'T', authors: ['A', 'B', 'C', 'D'], year: '2025',
      ids: { doi: '10.48550/arXiv.2310.08864' }, page: '7', context: e, lang: 'ko', source: 'src' };
    let r = core.buildSelection({ ...args, text: cut });
    assert.match(r.prompt, /<논문자료>\nWe report Emergent Skills .* find encouraging\.\n<\/논문자료>/, 'full sentence is the main material');
    assert.match(r.prompt, /\[\[Emergent Skills and Generalization Evaluation .*which we\]\]/);
    assert.match(r.prompt, /페이지: 7/);
    assert.match(r.prompt, /저자: A, B, C 외/);
    assert.match(r.prompt, /arxiv\.org\/abs\/2310\.08864/);
    r = core.buildSelection({ ...args, text: 'Emergent skills evaluation', context: ctx });
    assert.ok(r.prompt.startsWith('SHORTQ'));
    r = core.buildSelection({ ...args, text: 'one two three four five six seven eight nine', context: null, page: '', ids: {}, lang: 'en' });
    assert.ok(r.prompt.startsWith('LONGQ'));
    assert.doesNotMatch(r.prompt, /Page:|\[\[|Link:/);
    assert.throws(() => core.buildSelection({ ...args, text: '  ' }));
  }
  console.log('compose tests passed');
})().catch(error => { console.error(error); process.exit(1); });
