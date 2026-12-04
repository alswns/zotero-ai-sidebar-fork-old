var AISidebar = class {
  static COMPOSE_INTERVAL = 120;
  // Give up quickly once the page is loaded; wait longer only while it is still loading.
  static COMPOSE_SETTLED_MS = 2500;
  static COMPOSE_LOADING_MS = 12000;
  constructor(addon, win) {
    this.addon = addon;
    this.win = win;
    this.requestedOpen = true;
    this.localized = [];
    this.site = addon.currentSite();
    const doc = win.document;
    const xul = (tag, attrs = {}) => {
      const node = doc.createXULElement(tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      return node;
    };
    this.splitter = xul('splitter', { id: 'aisidebar-splitter', resizebefore: 'closest', resizeafter: 'closest' });
    this.splitter.style.cssText = 'width:5px;min-width:5px;border:0;background:color-mix(in srgb,currentColor 12%,transparent);cursor:col-resize;';
    this.panel = xul('vbox', { id: 'aisidebar-sidebar' });
    const width = Zotero.Prefs.get('extensions.aisidebar.width', true) || Math.max(340, Math.min(480, Math.floor(win.innerWidth * 0.43)));
    this.panel.setAttribute('width', width);
    this.panel.style.cssText = 'min-width:320px;max-width:1000px;min-height:0;flex-shrink:0;position:relative;z-index:1;overflow:hidden;background:var(--material-background,#fff);';
    const header = xul('hbox', { align: 'center' });
    header.style.cssText = 'padding:5px 6px;gap:3px;border-bottom:1px solid #8883;';
    const label = xul('label', { flex: '1' });
    this.localized.push(() => label.setAttribute('value', this.site.name));
    label.style.cssText = 'font-weight:600;margin-inline:5px;';
    header.appendChild(label);
    // label/title are literal text, or translation keys when prefixed with "@".
    const button = (parent, label, title, action) => {
      const b = xul('button');
      this.localized.push(() => {
        const text = key => key[0] === '@' ? this.t(key.slice(1)) : key;
        b.setAttribute('label', text(label));
        b.setAttribute('tooltiptext', text(title));
        b.setAttribute('aria-label', text(title));
      });
      b.style.cssText = 'min-width:26px;margin:0;padding:3px 7px;font-size:12px;';
      b.addEventListener('command', action);
      parent.appendChild(b);
      return b;
    };
    this.back = button(header, '←', '@back', () => { if (this.browser.canGoBack) this.browser.goBack(); });
    this.forward = button(header, '→', '@forward', () => { if (this.browser.canGoForward) this.browser.goForward(); });
    button(header, '↻', '@reload', () => this.browser.reload());
    button(header, '+', '@newChat', () => this.navigate(this.site.url));
    button(header, '×', '@collapse', () => this.hide());
    this.panel.appendChild(header);

    const actions = xul('hbox', { align: 'center' });
    actions.style.cssText = 'padding:5px 6px;gap:5px;';
    this.selectionButton = button(actions, '@explain', '@explainTip', () => this.contextPrompt('selection'));
    this.fullButton = button(actions, '@summarize', '@summarizeTip', () => this.contextPrompt('full'));
    this.connectButton = button(actions, '@connect', '@connectTip', () => this.connectChrome());
    this.panel.appendChild(actions);

    this.address = xul('label', { value: this.site.hosts[0] || '', crop: 'end' });
    this.address.style.cssText = 'font-size:10px;opacity:.7;margin:0 12px 5px;';
    this.panel.appendChild(this.address);
    this.browser = xul('browser', { type: 'content', remote: 'true', maychangeremoteness: 'true',
      flex: '1', disableglobalhistory: 'true' });
    this.localized.push(() => this.browser.setAttribute('aria-label', this.t('browserLabel')));
    this.browser.style.cssText = 'min-height:0;min-width:0;';
    this.panel.appendChild(this.browser);
    this.status = doc.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    this.status.setAttribute('role', 'status');
    this.status.style.cssText = 'font:11px/1.5 system-ui;padding:6px 10px;border-top:1px solid #8883;';
    this.panel.appendChild(this.status);
    this.host = doc.getElementById('browser');
    this.layoutStyle = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    this.layoutStyle.textContent = `
      #browser.aisidebar-visible > #appcontent { min-width:0 !important; width:0; flex:1 1 0; overflow:hidden; }
      #browser.aisidebar-visible #tabs-deck { min-width:0 !important; }
      #browser.aisidebar-visible #zotero-context-pane.stacked { right:var(--aisidebar-sidebar-space) !important; }
    `;
    doc.documentElement.appendChild(this.layoutStyle);
    this.host.append(this.splitter, this.panel);
    this.progress = {
      QueryInterface: ChromeUtils.generateQI(['nsIWebProgressListener', 'nsISupportsWeakReference']),
      onLocationChange: (progress, request, uri) => {
        if (!progress.isTopLevel) return;
        this.back.disabled = !this.browser.canGoBack;
        this.forward.disabled = !this.browser.canGoForward;
        this.address.setAttribute('value', uri.scheme === 'https' ? uri.host : this.t('loadingAddress'));
        if (uri.scheme === 'https') {
          const safeURL = AISites.restorableURL(this.site, 'https://' + uri.hostPort + uri.pathQueryRef.split(/[?#]/)[0]);
          if (safeURL) Zotero.Prefs.set('extensions.aisidebar.lastURL.' + this.site.id, safeURL, true);
        }
      },
      onStateChange() {}, onProgressChange() {}, onStatusChange() {}, onSecurityChange() {}, onContentBlockingEvent() {}
    };
    this.browser.addProgressListener(this.progress, Ci.nsIWebProgress.NOTIFY_LOCATION);
    this.resize = new win.ResizeObserver(() => {
      const size = Math.round(this.panel.getBoundingClientRect().width);
      const available = this.host.getBoundingClientRect().width;
      this.panel.style.maxWidth = Math.max(320, Math.min(1000, available - 360)) + 'px';
      if (size >= 320) {
        Zotero.Prefs.set('extensions.aisidebar.width', size, true);
        this.host.style.setProperty('--aisidebar-sidebar-space', (size + 5) + 'px');
      }
    });
    this.resize.observe(this.panel);
    this.resize.observe(this.host);
    this.navigate(this.startURL());
    this.setStatus(this.t('statusInitial'));
    this.statusKey = 'statusInitial';
    this.applyLocale();
  }

  t(key, params = {}) { return AILocale.t(key, { paste: this.addon.pasteKey(), ...params }); }
  applyLocale() {
    for (const apply of this.localized) apply();
    this.connectButton.hidden = !AISites.bridgeDomains(this.site).length;
    if (this.statusKey) this.setStatus(this.statusKey);
  }

  // Accepts a translation key (re-translated on language change) or an already-built message.
  startURL() {
    const saved = Zotero.Prefs.get('extensions.aisidebar.lastURL.' + this.site.id, true);
    return AISites.restorableURL(this.site, saved) || this.site.url;
  }
  // Called when the chosen site changes: switch the web view and refresh site-dependent labels.
  applySite() {
    const site = this.addon.currentSite();
    const changed = site.id !== this.site.id || site.url !== this.site.url;
    this.site = site;
    if (changed) { this.address.setAttribute('value', site.hosts[0] || ''); this.navigate(this.startURL()); }
    this.applyLocale();
  }
  setStatus(keyOrText, params) {
    this.statusKey = AILocale.strings.en[keyOrText] && !params ? keyOrText : null;
    this.status.textContent = this.statusKey ? this.t(keyOrText) : params ? this.t(keyOrText, params) : keyOrText;
  }
  navigate(url) {
    this.browser.loadURI(Services.io.newURI(url), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  }
  show() {
    this.requestedOpen = true;
    Zotero.Prefs.set('extensions.aisidebar.open', true, true);
    this.syncVisibility();
  }
  hide() {
    this.requestedOpen = false;
    Zotero.Prefs.set('extensions.aisidebar.open', false, true);
    this.syncVisibility();
  }
  syncVisibility() {
    const visible = this.requestedOpen && this.addon.readerSelected(this.win);
    this.panel.hidden = !visible;
    this.splitter.hidden = !visible;
    this.host.classList.toggle('aisidebar-visible', visible);
  }
  // Fills the site's input box. Every attempt is logged (Zotero Help > Debug Output Logging) and the last
  // failure reason is shown in the status line, so a failure can be diagnosed from what the user sees.
  async compose(text, doneKey = 'composed') {
    this.show();
    this.setStatus('composing');
    const request = this.request = (this.request || 0) + 1;
    const site = this.site, started = Date.now();
    const method = AISites.method(Zotero.Prefs.get(AISites.METHOD_PREF, true));
    const log = message => Zotero.debug(`[aisidebar] compose ${site.id} ${message} (+${Date.now() - started}ms)`);
    const finish = (reason, detail) => {
      log(`failed: ${reason}`);
      const url = method === 'editor' || detail?.draft ? null : AISites.promptURL(site, text);
      if (url) {
        this.addon.copy(text);
        this.navigate(url);
        this.setStatus(site.urlSends ? 'urlSent' : 'urlFilled');
        log('fell back to prompt URL');
        return;
      }
      this.addon.copy(text);
      this.setStatus(detail?.draft ? 'draft' : 'composeFailed', { reason });
    };
    log(`start method=${method} chars=${text.length}`);
    if (method === 'url') {
      const url = AISites.promptURL(site, text);
      if (url) {
        this.addon.copy(text);
        this.navigate(url);
        this.setStatus(site.urlSends ? 'urlSent' : 'urlFilled');
        log('opened prompt URL');
        return;
      }
      log('prompt URL unavailable, using the input box');
    }
    let reason = 'page not ready', attempts = 0;
    while (true) {
      if (this.destroyed || request !== this.request) return;
      attempts++;
      const loading = !!this.browser.webProgress?.isLoadingDocument;
      try {
        const result = await this.browser.browsingContext.currentWindowGlobal
          .getActor('AISidebarCompose').sendQuery('compose', {
            text, origin: new URL(site.url).origin, selectors: site.composer });
        const d = result?.detail || {};
        const info = d.selector ? `${d.tag} ${d.selector} via ${d.method} ${d.length}/${d.expected}` : '';
        log(`attempt ${attempts} reply=${result?.ok ? 'ok' : result?.reason} ${info} loading=${loading}`);
        if (result?.ok) { this.setStatus(doneKey); return; }
        if (result?.reason === 'unavailable') { reason = 'page actor unavailable (site mismatch)'; break; }
        if (result?.reason === 'draft') { finish('draft', { draft: true }); return; }
        if (result?.reason === 'partial' || result?.reason === 'empty') {
          reason = `${result.reason === 'empty' ? 'editor stayed empty' : 'mismatch'} ${d.length}/${d.expected} (${d.tag}, ${d.selector})`;
          break;
        }
        reason = `input box not found (${d.tried || '?'} selectors)`;
      } catch (error) {
        reason = 'sidebar page not reachable: ' + (error?.message || error);
        log(`attempt ${attempts} threw ${error?.message || error} loading=${loading}`);
      }
      const limit = loading ? AISidebar.COMPOSE_LOADING_MS : AISidebar.COMPOSE_SETTLED_MS;
      if (Date.now() - started > limit) break;
      await new Promise(resolve => this.win.setTimeout(resolve, AISidebar.COMPOSE_INTERVAL));
    }
    finish(reason);
  }
  async contextPrompt(source, reader = null, selection = '') {
    try {
      const context = this.addon.context(reader, selection);
      const metadata = await this.addon.describeItem(context.item);
      if (source === 'selection') {
        const text = (context.selection || '').trim();
        if (!text) { this.setStatus('needSelection'); return; }
        const { prompt, link } = AICore.buildSelection({ ...metadata, lang: AILocale.lang, text,
          question: this.t('selQuestion'), shortQuestion: this.t('selQuestionShort'), source: this.t('selectionSource'),
          page: context.page, context: AICore.contextAround(context.pageText, text) });
        Zotero.debug(`[aisidebar] selection prompt chars=${prompt.length} page=${context.page || '-'} context=${/\[\[/.test(prompt)} link=${link?.kind || '-'}`);
        await this.compose(prompt);
      } else {
        // Hand over identifiers and a link rather than the paper text; instant and nothing large is pasted.
        const { prompt, link } = AICore.buildReference({ ...metadata, lang: AILocale.lang, question: this.t('fullQuestion') });
        await this.compose(prompt, link ? 'composed' : 'composedNoLink');
      }
    } catch (error) { this.setStatus(error.message || this.t('unreadable')); }
  }
  connectChrome() {
    try {
      const domains = AISites.bridgeDomains(this.site);
      if (!domains.length) { this.setStatus('noBridge'); return; }
      this.addon.bridge?.stop();
      this.addon.bridge = new AIChromeBridge(() => {
        for (const sidebar of this.addon.sidebars.values()) {
          sidebar.browser.reload();
          sidebar.setStatus('bridgeConnected');
        }
      }, (key, params) => this.t(key, params));
      const url = this.addon.bridge.start(this.win, domains);
      Zotero.launchURL(url);
      this.setStatus('bridgeOpened');
    } catch (_) { this.setStatus('bridgeFailed'); }
  }
  destroy() {
    this.destroyed = true;
    this.resize.disconnect();
    try { this.browser.removeProgressListener(this.progress); } catch (_) {}
    this.panel.remove();
    this.splitter.remove();
    this.layoutStyle.remove();
    this.host.classList.remove('aisidebar-visible');
    this.host.style.removeProperty('--aisidebar-sidebar-space');
  }
};
