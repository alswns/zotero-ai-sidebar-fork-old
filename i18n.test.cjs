const assert = require('node:assert/strict');
const i18n = require('./content/i18n.js');
const core = require('./content/core.js');

assert.equal(i18n.resolve('auto', 'ko-KR'), 'ko');
assert.equal(i18n.resolve('auto', 'en-US'), 'en');
assert.equal(i18n.resolve('auto', 'fr'), 'en');
assert.equal(i18n.resolve('auto', 'zh-CN'), 'zh');
assert.equal(i18n.resolve('ko', 'en-US'), 'ko');
const keys = Object.keys(i18n.strings.en);
for (const lang of Object.keys(i18n.LANGUAGES)) {
  assert.deepEqual(Object.keys(i18n.strings[lang]).sort(), [...keys].sort(), lang + ' keys');
  i18n.setLanguage(lang);
  for (const key of keys) assert.equal(/%(?:site|host)%/.test(i18n.t(key)), false, key);
}
i18n.setLanguage('ko');
i18n.site = { name: 'Claude', host: 'claude.ai' };
assert.match(i18n.t('prefSaved', { shortcut: '⌘E' }), /⌘E/);
assert.match(i18n.t('bridgeNote'), /claude\.ai/);
assert.equal(i18n.t('missing-key'), 'missing-key');
for (const lang of Object.keys(i18n.LANGUAGES)) {
  assert.ok(core.prompts[lang], lang);
  assert.throws(() => core.buildPrompt({ question: ' ', lang }), new RegExp(core.prompts[lang].empty));
  assert.match(core.buildPrompt({ question: 'q', text: 'body', lang }), new RegExp(core.prompts[lang].open));
}
console.log('PASS: locale resolution, complete translations, placeholders and localized prompts.');
