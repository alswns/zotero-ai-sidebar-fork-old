'use strict';

const ALLOWED_DOMAINS = ['chatgpt.com', 'claude.ai', 'perplexity.ai'];

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  let page;
  try { page = new URL(sender.url); } catch (_) { return; }
  if (page.protocol !== 'http:' || page.hostname !== '127.0.0.1' || page.pathname !== '/pair'
      || page.username || page.password || !page.port || message?.type !== 'connect'
      || !/^[0-9a-f]{64}$/.test(message.token)) return;
  // Only these root domains can ever be copied; requests for anything else are ignored.
  const domains = Array.isArray(message.domains) ? [...new Set(message.domains)] : [];
  if (!domains.length || !domains.every(d => ALLOWED_DOMAINS.includes(d))) return;
  (async () => {
    // This extension has no access to passwords or to cookies from other sites.
    const cookies = [];
    for (const domain of domains)
      cookies.push(...(await chrome.cookies.getAll({ domain }))
        .filter(c => (c.domain === domain || c.domain === '.' + domain) && !c.partitionKey));
    if (!cookies.length) throw new Error('Sign in to the site in this Chrome profile first. / 请先在这个 Chrome 配置中登录。');
    const response = await fetch(`${page.origin}/session`, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${message.token}` },
      body: JSON.stringify({ cookies }), signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('The local connection expired; click Connect Chrome in Zotero again. / 本机连接已失效，请回 Zotero 重新发起。');
    reply({ ok: true });
  })().catch(error => reply({ ok: false, error: error.message }));
  return true;
});
