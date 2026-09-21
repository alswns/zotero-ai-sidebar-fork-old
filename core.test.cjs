const assert = require('node:assert/strict');
const core = require('./content/core.js');

const shortPrompt = core.buildPrompt({
  question: '解释这个词', title: 'Example Paper',
  source: '当前选中文字', text: 'articulated assemblies & 中文? # + \n第二行'
});
const shortTransfer = core.transfer(shortPrompt);
assert.equal(shortTransfer.kind, 'link');
assert.equal(new URL(shortTransfer.url).searchParams.get('q'), shortPrompt);
assert.equal(shortTransfer.clipboard, shortPrompt);

const longPrompt = core.buildPrompt({ question: '总结论文', text: '全文 & 中文?\n'.repeat(5000) });
const longTransfer = core.transfer(longPrompt);
assert.equal(longTransfer.kind, 'clipboard');
assert.equal(longTransfer.clipboard, longPrompt);
assert.equal(longTransfer.url, 'https://chatgpt.com/');

assert.throws(() => core.buildPrompt({ question: '  ' }));
assert.equal(core.buildPrompt({ question: '你好', title: '不应包含', text: '' }), '你好');
console.log('PASS: URL preserves Unicode and reserved characters; long documents remain complete; empty questions fail; no-context mode includes no paper.');
