'use strict';

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  let page;
  try { page = new URL(sender.url); } catch (_) { return; }
  if (page.protocol !== 'http:' || page.hostname !== '127.0.0.1' || page.pathname !== '/pair'
      || page.username || page.password || !page.port || message?.type !== 'connect'
      || !/^[0-9a-f]{64}$/.test(message.token)) return;
  (async () => {
    // This extension has no access to passwords or to cookies from other sites.
    const cookies = (await chrome.cookies.getAll({ domain: 'chatgpt.com' }))
      .filter(c => (c.domain === 'chatgpt.com' || c.domain === '.chatgpt.com') && !c.partitionKey);
    if (!cookies.length) throw new Error('请先在这个 Chrome 配置中登录 ChatGPT。');
    const response = await fetch(`${page.origin}/session`, {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${message.token}` },
      body: JSON.stringify({ cookies }), signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('本机连接已失效，请回 Zotero 重新点击“接入 Chrome”。');
    reply({ ok: true });
  })().catch(error => reply({ ok: false, error: error.message }));
  return true;
});
