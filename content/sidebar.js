var AskGPTSidebar = class {
  constructor(addon, win) {
    this.addon = addon;
    this.win = win;
    this.requestedOpen = true;
    const doc = win.document;
    const xul = (tag, attrs = {}) => {
      const node = doc.createXULElement(tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      return node;
    };
    this.splitter = xul('splitter', { id: 'askchatgpt-splitter', resizebefore: 'closest', resizeafter: 'closest' });
    this.splitter.style.cssText = 'width:5px;min-width:5px;border:0;background:color-mix(in srgb,currentColor 12%,transparent);cursor:col-resize;';
    this.panel = xul('vbox', { id: 'askchatgpt-sidebar' });
    const width = Zotero.Prefs.get('extensions.askchatgpt.width', true) || Math.max(340, Math.min(480, Math.floor(win.innerWidth * 0.43)));
    this.panel.setAttribute('width', width);
    this.panel.style.cssText = 'min-width:320px;max-width:1000px;min-height:0;flex-shrink:0;position:relative;z-index:1;overflow:hidden;background:var(--material-background,#fff);';
    const header = xul('hbox', { align: 'center' });
    header.style.cssText = 'padding:5px 6px;gap:3px;border-bottom:1px solid #8883;';
    const label = xul('label', { value: 'ChatGPT', flex: '1' });
    label.style.cssText = 'font-weight:600;margin-inline:5px;';
    header.appendChild(label);
    const button = (parent, label, title, action) => {
      const b = xul('button', { label, tooltiptext: title, 'aria-label': title });
      b.style.cssText = 'min-width:26px;margin:0;padding:3px 7px;font-size:12px;';
      b.addEventListener('command', action);
      parent.appendChild(b);
      return b;
    };
    this.back = button(header, '←', '返回上一页', () => { if (this.browser.canGoBack) this.browser.goBack(); });
    this.forward = button(header, '→', '前进', () => { if (this.browser.canGoForward) this.browser.goForward(); });
    button(header, '↻', '刷新 ChatGPT', () => this.browser.reload());
    button(header, '+', '新聊天', () => this.navigate('https://chatgpt.com/'));
    button(header, '×', '收起 ChatGPT 侧栏，保留当前聊天', () => this.hide());
    this.panel.appendChild(header);

    const actions = xul('hbox', { align: 'center' });
    actions.style.cssText = 'padding:5px 6px;gap:5px;';
    this.selectionButton = button(actions, '解释选文', '把当前选文放入 ChatGPT 输入框', () => this.contextPrompt('selection'));
    this.fullButton = button(actions, '总结全文', '把当前论文全文放入 ChatGPT 输入框', () => this.contextPrompt('full'));
    button(actions, '接入 Chrome', '复用 Chrome 中已有的 ChatGPT 登录', () => this.connectChrome());
    this.panel.appendChild(actions);

    this.address = xul('label', { value: 'chatgpt.com', crop: 'end' });
    this.address.style.cssText = 'font-size:10px;opacity:.7;margin:0 12px 5px;';
    this.panel.appendChild(this.address);
    this.browser = xul('browser', { type: 'content', remote: 'true', maychangeremoteness: 'true',
      flex: '1', disableglobalhistory: 'true', 'aria-label': 'ChatGPT 网页' });
    this.browser.style.cssText = 'min-height:0;min-width:0;';
    this.panel.appendChild(this.browser);
    this.status = doc.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    this.status.setAttribute('role', 'status');
    this.status.style.cssText = 'font:11px/1.5 system-ui;padding:6px 10px;border-top:1px solid #8883;';
    this.panel.appendChild(this.status);
    this.host = doc.getElementById('browser');
    this.layoutStyle = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style');
    this.layoutStyle.textContent = `
      #browser.askchatgpt-visible > #appcontent { min-width:0 !important; width:0; flex:1 1 0; overflow:hidden; }
      #browser.askchatgpt-visible #tabs-deck { min-width:0 !important; }
      #browser.askchatgpt-visible #zotero-context-pane.stacked { right:var(--askchatgpt-sidebar-space) !important; }
    `;
    doc.documentElement.appendChild(this.layoutStyle);
    this.host.append(this.splitter, this.panel);
    this.progress = {
      QueryInterface: ChromeUtils.generateQI(['nsIWebProgressListener', 'nsISupportsWeakReference']),
      onLocationChange: (progress, request, uri) => {
        if (!progress.isTopLevel) return;
        this.back.disabled = !this.browser.canGoBack;
        this.forward.disabled = !this.browser.canGoForward;
        this.address.setAttribute('value', uri.scheme === 'https' ? uri.host : '正在加载…');
        if (uri.scheme === 'https' && uri.host === 'chatgpt.com') {
          const safeURL = 'https://chatgpt.com' + uri.pathQueryRef.split(/[?#]/)[0];
          if (/^https:\/\/chatgpt\.com\/(?:c\/[a-zA-Z0-9-]+)?$/.test(safeURL))
            Zotero.Prefs.set('extensions.askchatgpt.lastURL', safeURL, true);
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
        Zotero.Prefs.set('extensions.askchatgpt.width', size, true);
        this.host.style.setProperty('--askchatgpt-sidebar-space', (size + 5) + 'px');
      }
    });
    this.resize.observe(this.panel);
    this.resize.observe(this.host);
    const saved = Zotero.Prefs.get('extensions.askchatgpt.lastURL', true);
    this.navigate(/^https:\/\/chatgpt\.com\/(?:c\/[a-zA-Z0-9-]+)?$/.test(saved || '') ? saved : 'https://chatgpt.com/');
    this.setStatus('直接在上方网页聊天。已有 Chrome 登录可点“接入 Chrome”。');
  }

  setStatus(text) { this.status.textContent = text; }
  navigate(url) {
    this.browser.loadURI(Services.io.newURI(url), { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  }
  show() {
    this.requestedOpen = true;
    Zotero.Prefs.set('extensions.askchatgpt.open', true, true);
    this.syncVisibility();
  }
  hide() {
    this.requestedOpen = false;
    Zotero.Prefs.set('extensions.askchatgpt.open', false, true);
    this.syncVisibility();
  }
  syncVisibility() {
    const visible = this.requestedOpen && this.addon.readerSelected(this.win);
    this.panel.hidden = !visible;
    this.splitter.hidden = !visible;
    this.host.classList.toggle('askchatgpt-visible', visible);
  }
  async compose(text) {
    this.show();
    this.setStatus('正在把材料放入网页输入框…');
    const request = this.request = (this.request || 0) + 1;
    for (let attempt = 0; attempt < 30; attempt++) {
      if (this.destroyed || request !== this.request) return;
      try {
        const result = await this.browser.browsingContext.currentWindowGlobal
          .getActor('AskChatGPTCompose').sendQuery('compose', { text });
        if (result?.ok) { this.setStatus('材料已放入网页，直接点击 ChatGPT 的发送按钮。'); return; }
        if (result?.reason === 'draft') {
          this.addon.copy(text);
          this.setStatus('网页中已有草稿，已保留。新材料已复制，可按 ⌘V 插入需要的位置。'); return;
        }
        if (result?.reason === 'partial') {
          this.addon.copy(text);
          this.setStatus('网页输入的完整性未能确认，完整材料已复制。请检查输入框，必要时全选后按 ⌘V。'); return;
        }
      } catch (_) {}
      await new Promise(resolve => this.win.setTimeout(resolve, 500));
    }
    this.addon.copy(text);
    this.setStatus('材料已复制。网页加载完成后在输入框按 ⌘V；未登录时先点“接入 Chrome”。');
  }
  async contextPrompt(source, reader = null, selection = '') {
    try {
      const context = this.addon.context(reader, selection);
      const metadata = await this.addon.describeItem(context.item);
      let material;
      if (source === 'selection') {
        if (!context.selection) { this.setStatus('先在论文中选一段文字，再点“解释选文”。'); return; }
        material = { text: context.selection, source: '当前选中文字' };
      } else {
        this.setStatus('正在提取当前论文全文…');
        material = await this.addon.fullText(metadata.pdf);
      }
      await this.compose(AskGPTCore.buildPrompt({ title: metadata.title, ...material,
        question: source === 'selection' ? '请用通俗中文解释这段文字和关键术语，并给出一个直观例子。'
          : '请用中文总结这篇论文的研究问题、核心方法、主要结果与局限。' }));
    } catch (error) { this.setStatus(error.message || '无法读取当前文献。'); }
  }
  connectChrome() {
    try {
      this.addon.bridge?.stop();
      this.addon.bridge = new AskGPTChromeBridge(() => {
        for (const sidebar of this.addon.sidebars.values()) {
          sidebar.browser.reload();
          sidebar.setStatus('已接入 Chrome 的 ChatGPT 会话，正在刷新网页。');
        }
      });
      const url = this.addon.bridge.start(this.win);
      Zotero.launchURL(url);
      this.setStatus('已打开 Chrome 本机连接页。连接成功后侧栏会自动刷新。');
    } catch (_) { this.setStatus('本机连接未能启动，请重新打开侧栏再试。'); }
  }
  destroy() {
    this.destroyed = true;
    this.resize.disconnect();
    try { this.browser.removeProgressListener(this.progress); } catch (_) {}
    this.panel.remove();
    this.splitter.remove();
    this.layoutStyle.remove();
    this.host.classList.remove('askchatgpt-visible');
    this.host.style.removeProperty('--askchatgpt-sidebar-space');
  }
};
