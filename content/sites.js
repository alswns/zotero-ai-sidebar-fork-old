/* Supported AI sites. Pure data and URL helpers shared by the plugin and tests. */
var AISites = {
  PREF: 'extensions.aisidebar.site',
  CUSTOM_PREF: 'extensions.aisidebar.customURL',
  DEFAULT: 'chatgpt',
  // `bridge` lists cookie domains the optional Chrome extension may copy. It is omitted where the
  // site signs in through a shared identity provider (Google, Microsoft), whose cookies are too broad to share.
  // `composer` selectors are tried in order to find the prompt box; if none match, the text is copied instead.
  sites: {
    chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/', hosts: ['chatgpt.com'], bridge: ['chatgpt.com'],
      composer: ['#prompt-textarea[contenteditable="true"]', 'textarea#prompt-textarea'] },
    claude: { name: 'Claude', url: 'https://claude.ai/new', hosts: ['claude.ai'], bridge: ['claude.ai'],
      composer: ['div.ProseMirror[contenteditable="true"]', '[contenteditable="true"][role="textbox"]'] },
    gemini: { name: 'Gemini', url: 'https://gemini.google.com/app', hosts: ['gemini.google.com'], bridge: null,
      composer: ['rich-textarea .ql-editor[contenteditable="true"]', '.ql-editor[contenteditable="true"]'] },
    perplexity: { name: 'Perplexity', url: 'https://www.perplexity.ai/', hosts: ['www.perplexity.ai', 'perplexity.ai'], bridge: ['perplexity.ai'],
      composer: ['#ask-input', 'div[contenteditable="true"][role="textbox"]', 'textarea'] },
    copilot: { name: 'Copilot', url: 'https://copilot.microsoft.com/', hosts: ['copilot.microsoft.com'], bridge: null,
      composer: ['textarea#userInput', 'textarea', '[contenteditable="true"]'] },
    custom: { name: 'Custom', url: '', hosts: [], bridge: null,
      composer: ['textarea', '[contenteditable="true"][role="textbox"]', '[contenteditable="true"]'] }
  },
  // Only plain https URLs without credentials are accepted.
  parseURL(text) {
    try {
      const url = new URL(String(text || '').trim());
      return url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.') ? url : null;
    } catch (_) { return null; }
  },
  // Resolves a site id (and custom URL) to a concrete site; unknown ids fall back to the default.
  resolve(id, customURL) {
    const base = this.sites[id] ? id : this.DEFAULT;
    const site = { id: base, ...this.sites[base] };
    if (base === 'custom') {
      const url = this.parseURL(customURL);
      if (!url) return { id: this.DEFAULT, ...this.sites[this.DEFAULT] };
      Object.assign(site, { name: url.hostname.replace(/^www\./, ''), url: url.href, hosts: [url.hostname] });
    }
    return site;
  },
  ownsHost(site, host) { return site.hosts.includes(host); },
  // Chat addresses worth restoring after a restart: same host, no query string or fragment.
  restorableURL(site, text) {
    const url = this.parseURL(text);
    if (!url || !this.ownsHost(site, url.hostname) || url.port || url.pathname.length > 200) return null;
    return url.origin + url.pathname;
  },
  // Match patterns for the actor: every built-in site plus the custom host, if valid.
  actorMatches(customURL) {
    const hosts = new Set(Object.values(this.sites).flatMap(site => site.hosts));
    const custom = this.parseURL(customURL);
    if (custom) hosts.add(custom.hostname);
    return [...hosts].map(host => `https://${host}/*`);
  },
  bridgeDomains(site) { return site.bridge || []; }
};
if (typeof module !== 'undefined') module.exports = AISites;
