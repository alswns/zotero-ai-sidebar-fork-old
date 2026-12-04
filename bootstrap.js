var chromeHandle;
var AISidebarAddon;

function install() {}
function uninstall() {}

async function startup({ id, rootURI, version }, reason) {
  await Zotero.initializationPromise;
  chromeHandle = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup)
    .registerChrome(Services.io.newURI(rootURI + "manifest.json"), [
      ["content", "aisidebar", rootURI + "content/"]
    ]);

  for (const file of ['i18n.js', 'sites.js', 'shortcut.js', 'core.js', 'bridge-config.js', 'bridge-policy.js', 'chrome-bridge.js', 'sidebar.js'])
    Services.scriptloader.loadSubScriptWithOptions(rootURI + 'content/' + file, { target: this, ignoreCache: true });
  AILocale.refresh();
  // The actor must cover every supported site, not only ChatGPT, or composing falls back to the clipboard.
  const registerActor = () => {
    try { ChromeUtils.unregisterWindowActor('AISidebarCompose'); } catch (_) {}
    ChromeUtils.registerWindowActor('AISidebarCompose', {
      parent: { esModuleURI: 'chrome://aisidebar/content/ComposeParent.sys.mjs?v=' + version },
      child: { esModuleURI: 'chrome://aisidebar/content/ComposeChild.sys.mjs?v=' + version,
        events: { keydown: { capture: true } } },
      matches: AISites.actorMatches(Zotero.Prefs.get(AISites.CUSTOM_PREF, true)), allFrames: false
    });
  };
  registerActor();
  const toggleObserver = { observe: (win) => { if (win && AISidebarAddon) AISidebarAddon.toggleFromKey(win); } };
  Services.obs.addObserver(toggleObserver, 'aisidebar-toggle-request');

  AISidebarAddon = {
    id,
    windows: new Set(),
    sidebars: new Map(),
    listeners: [],
    readerKeys: new WeakSet(),
    registerActor,
    toggleObserver,
    prefPaneID: 'aisidebar-prefpane',
    t: (key, params) => AILocale.t(key, params),
    currentSite() {
      const site = AISites.resolve(Zotero.Prefs.get(AISites.PREF, true), Zotero.Prefs.get(AISites.CUSTOM_PREF, true));
      AILocale.site = { name: site.name, host: site.hosts[0] || '' };
      return site;
    },
    pasteKey: () => Zotero.isMac ? '⌘V' : 'Ctrl+V',
    shortcutPref: 'extensions.aisidebar.toggleShortcut',
    toggleShortcut() {
      const stored = Zotero.Prefs.get(this.shortcutPref, true);
      if (stored === undefined || stored === null) return AIShortcut.defaultFor();
      return AIShortcut.normalize(stored) || '';
    },
    // Capture-phase matcher shared by the main window, reader iframes and the sidebar page.
    keyHandler(win) {
      return win.aisidebarKeyHandler = event => {
        const shortcut = this.toggleShortcut();
        if (!shortcut || AIShortcut.fromEvent(event, Zotero.isMac) !== shortcut) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) this.toggleFromKey(win);
      };
    },
    toggleFromKey(win) {
      if (!this.readerSelected(win)) {
        const id = this.lastReaderTabID;
        if (id && Zotero.Reader.getByTabID(id)) { win.Zotero_Tabs.select(id); this.show(); }
        else this.notify(this.t('needReader'));
        return;
      }
      this.toggle(win);
    },
    notify(text) {
      const progress = new Zotero.ProgressWindow({ closeOnClick: true });
      progress.changeHeadline(this.t('menu'));
      progress.addDescription(text);
      progress.show();
      progress.startCloseTimer(2500);
    },
    // Key events inside a reader iframe never reach the main window, so listen there as well.
    attachReaderKeys() {
      const main = Zotero.getMainWindow();
      if (!main) return;
      for (const reader of Zotero.Reader._readers || []) {
        const internal = reader._internalReader;
        for (const target of [reader._iframeWindow, internal?._primaryView?._iframeWindow, internal?._secondaryView?._iframeWindow]) {
          try {
            if (!target || this.readerKeys.has(target)) continue;
            this.readerKeys.add(target);
            target.addEventListener('keydown', main.aisidebarKeyHandler, true);
          } catch (_) {}
        }
      }
    },
    // Short label for buttons: custom hostnames are capped so the toolbar stays compact.
    siteLabel() { return AICore.shortName(AILocale.site.name || 'AI'); },
    // Updates buttons already injected into open readers after the site or language changes.
    refreshReaderButtons() {
      for (const reader of Zotero.Reader._readers || []) {
        try {
          reader._iframeWindow.document.querySelectorAll('.aisidebar-toolbar-button').forEach(b => { b.textContent = this.t('toolbarButton', { site: this.siteLabel() }); });
        } catch (_) {}
      }
    },
    openSettings() {
      try { Zotero.Utilities.Internal.openPreferences(this.prefPaneID); }
      catch (error) { Zotero.logError(error); }
    },
    toggle(win) {
      const sidebar = this.sidebars.get(win);
      if (sidebar && !sidebar.panel.hidden) sidebar.hide(); else this.show();
    },
    // Re-applies translated labels and the toggle shortcut without recreating the web view.
    applyWindow(win) {
      const doc = win.document;
      const shortcut = this.toggleShortcut();
      const text = AIShortcut.format(shortcut, Zotero.isMac);
      for (const id of ['aisidebar-tools', 'aisidebar-itemmenu'])
        doc.getElementById(id)?.setAttribute('label', this.t('menu'));
      doc.getElementById('aisidebar-settings')?.setAttribute('label', this.t('settingsMenu'));
      const button = doc.getElementById('aisidebar-toggle');
      if (button) {
        button.setAttribute('label', this.siteLabel());
        const tip = text ? this.t('toggleTip', { shortcut: text }) : this.t('toggleTipNoKey');
        button.setAttribute('tooltiptext', tip);
        button.setAttribute('aria-label', this.t('sidebarLabel'));
      }
      this.sidebars.get(win)?.applyLocale();
    },
    applyAll() { for (const win of Zotero.getMainWindows()) this.applyWindow(win); this.refreshReaderButtons(); },
    readerSelected(win) {
      return String(win.Zotero_Tabs.selectedType).split('-')[0] === 'reader';
    },
    updateWindow(win) {
      const reading = this.readerSelected(win);
      if (reading) {
        this.lastReaderTabID = win.Zotero_Tabs.selectedID;
        this.attachReaderKeys();
        win.setTimeout(() => this.attachReaderKeys(), 1500);
      }
      for (const id of ['aisidebar-toggle', 'aisidebar-tools', 'aisidebar-itemmenu']) {
        const node = win.document.getElementById(id);
        if (node) node.hidden = !reading;
      }
      const sidebar = this.sidebars.get(win);
      if (sidebar) sidebar.syncVisibility();
      else if (reading && Zotero.Prefs.get('extensions.aisidebar.open', true)) this.show();
    },
    show(reader = null, selection = "") {
      const main = Zotero.getMainWindow();
      if (!this.readerSelected(main)) return null;
      let sidebar = this.sidebars.get(main);
      if (!sidebar) {
        sidebar = new AISidebar(this, main);
        this.sidebars.set(main, sidebar);
      }
      sidebar.show();
      if (selection) sidebar.contextPrompt('selection', reader, selection);
      return sidebar;
    },
    context(reader = null, selection = "") {
      const main = Zotero.getMainWindow();
      if (!reader) {
        reader = Zotero.Reader.getByTabID(main.Zotero_Tabs.selectedID);
      }
      if (!selection && reader) selection = this.selectedText(reader)
        || (this.lastSelection?.itemID === reader.itemID ? this.lastSelection.text : '');
      let item = reader ? Zotero.Items.get(reader.itemID) : null;
      if (!item) item = main.ZoteroPane.getSelectedItems()[0] || null;
      let details = { page: '', pageIndex: -1, pageText: '' };
      if (reader) {
        details = this.selectionDetails(reader);
        const last = this.lastSelection;
        // Reading the live selection can fail once the sidebar has focus; fall back to what the popup saw.
        if (last?.itemID === reader.itemID && (!details.page || !details.pageText)
            && (!selection || selection === last.text)) {
          details = { page: details.page || last.page || '',
            pageIndex: details.pageIndex >= 0 ? details.pageIndex : (last.pageIndex ?? -1),
            pageText: details.pageText || last.pageText || '' };
        }
      }
      return { item, reader, selection, ...details };
    },
    selectedText(reader) {
      try {
        const internal = reader._internalReader;
        const state = internal?._state;
        const annotation = state?.primaryViewSelectionPopup?.annotation
          || state?.secondaryViewSelectionPopup?.annotation;
        if (annotation?.text) return annotation.text;
        return internal?._primaryView?._iframeWindow?.getSelection()?.toString() || "";
      } catch (_) { return ""; }
    },
    // Page number and nearby page text for a selection; both are best effort and may be empty.
    selectionDetails(reader, doc = null, annotation = null) {
      const out = { page: '', pageIndex: -1, pageText: '' };
      try {
        const internal = reader?._internalReader;
        const state = internal?._state;
        annotation = annotation || state?.primaryViewSelectionPopup?.annotation || state?.secondaryViewSelectionPopup?.annotation;
        if (Number.isInteger(annotation?.position?.pageIndex)) out.pageIndex = annotation.position.pageIndex;
        if (annotation?.pageLabel) out.page = String(annotation.pageLabel);
        else if (out.pageIndex >= 0) out.page = String(out.pageIndex + 1);
        const selection = (doc || internal?._primaryView?._iframeWindow?.document)?.getSelection?.();
        const node = selection?.anchorNode;
        const element = node?.nodeType === 1 ? node : node?.parentElement;
        const pageEl = element?.closest?.('.page');
        out.pageText = pageEl?.querySelector?.('.textLayer')?.textContent || '';
        if (!out.page && pageEl?.dataset?.pageNumber) out.page = pageEl.dataset.pageNumber;
        if (out.pageIndex < 0 && pageEl?.dataset?.pageNumber) out.pageIndex = Number(pageEl.dataset.pageNumber) - 1;
      } catch (_) {}
      return out;
    },
    // Text of one PDF page, from the first source in which the selection can be located. Each failure is logged.
    async pageContext(context, selection) {
      const log = message => Zotero.debug('[aisidebar] context ' + message);
      const { reader, item, pageIndex } = context;
      const key = `${item?.id}:${pageIndex}`;
      const attempts = [
        ['pdfjs', async () => {
          if (pageIndex < 0) throw new Error('page index unknown');
          const app = reader?._internalReader?._primaryView?._iframeWindow?.wrappedJSObject?.PDFViewerApplication;
          if (!app?.pdfDocument) throw new Error('PDFViewerApplication.pdfDocument unavailable');
          const page = await app.pdfDocument.getPage(pageIndex + 1);
          const content = await page.getTextContent();
          return AICore.pageTextFromItems(content.items);
        }],
        ['pdfworker', async () => {
          if (pageIndex < 0 || !item?.id) throw new Error('page index unknown');
          const result = await Zotero.PDFWorker.getFullText(item.id, pageIndex + 1);
          return String(result?.text || '').split('\f')[pageIndex] || '';
        }],
        ['textlayer', async () => context.pageText || '']
      ];
      this.pageCache = this.pageCache || new Map();
      for (const [name, load] of attempts) {
        try {
          const cacheKey = key + ':' + name;
          let text = this.pageCache.get(cacheKey);
          if (text === undefined) {
            text = await load();
            if (text && name !== 'textlayer') this.pageCache.set(cacheKey, text);
          }
          const result = AICore.contextAround(text, selection);
          if (result) { log(`source=${name} page=${pageIndex + 1} pageChars=${text.length}`); return result; }
          log(`${name} failed: ${text ? 'selection not found in ' + text.length + ' chars' : 'empty text'}`);
        } catch (error) { log(`${name} failed: ${error?.message || error}`); }
      }
      return null;
    },
    async describeItem(item) {
      if (!item) return { title: this.t('freeAsk'), abstract: "", ids: {}, authors: [], year: "" };
      const parent = item.parentItemID ? await Zotero.Items.getAsync(item.parentItemID) : item;
      const field = name => { try { return parent.getField(name) || ""; } catch (_) { return ""; } };
      const extra = field('extra');
      const fromExtra = name => (new RegExp('^' + name + ':\\s*(\\S+)', 'im').exec(extra) || [])[1] || "";
      const authors = (parent.getCreatorsJSON?.() || [])
        .filter(c => !c.creatorType || c.creatorType === 'author')
        .map(c => c.name || [c.firstName, c.lastName].filter(Boolean).join(' '))
        .filter(Boolean);
      return {
        title: field("title") || item.getField("title") || this.t('untitled'),
        abstract: field("abstractNote"),
        authors,
        year: (field('date').match(/\b(1[5-9]\d\d|20\d\d)\b/) || [])[1] || "",
        ids: {
          doi: field('DOI') || fromExtra('DOI'), url: field('url'),
          arxiv: fromExtra('arXiv') || (field('archive') === 'arXiv' ? field('archiveID') : ''),
          pmid: fromExtra('PMID'), isbn: field('ISBN')
        }
      };
    },
    copy(text) {
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(text);
    },
    openURL(url) {
      this.show()?.navigate(url);
    },
    addWindow(win) {
      const doc = win.document;
      if (doc.getElementById("aisidebar-tools")) return;
      for (const [target, nodeID] of [
        ["menu_ToolsPopup", "aisidebar-tools"],
        ["zotero-itemmenu", "aisidebar-itemmenu"]
      ]) {
        const parent = doc.getElementById(target);
        if (!parent) continue;
        const node = doc.createXULElement("menuitem");
        node.id = nodeID;
        node.setAttribute("label", this.t('menu'));
        node.addEventListener("command", () => this.show());
        parent.appendChild(node);
      }
      const tools = doc.getElementById('menu_ToolsPopup');
      if (tools) {
        const settings = doc.createXULElement('menuitem');
        settings.id = 'aisidebar-settings';
        settings.addEventListener('command', () => this.openSettings());
        tools.appendChild(settings);
      }
      const toolbar = doc.getElementById('zotero-tabs-toolbar');
      if (toolbar) {
        const button = doc.createXULElement('toolbarbutton');
        button.id = 'aisidebar-toggle';
        button.setAttribute('label', this.siteLabel());
        button.setAttribute('crop', 'none');
        button.style.cssText = 'flex:none;width:auto;min-width:max-content;margin:0 4px;padding:2px 6px;font-size:11px;white-space:nowrap;';
        button.addEventListener('command', () => this.toggle(win));
        toolbar.prepend(button);
      }
      win.addEventListener('keydown', this.keyHandler(win), true);
      const keys = doc.getElementById("mainKeyset");
      if (keys) {
        const key = doc.createXULElement("key");
        key.id = "aisidebar-shortcut";
        key.setAttribute("key", "G");
        key.setAttribute("modifiers", "accel,shift");
        key.setAttribute('oncommand', '');
        key.addEventListener("command", () => this.show());
        keys.appendChild(key);
        doc.getElementById("aisidebar-tools")?.setAttribute("key", key.id);
      }
      this.applyWindow(win);
      this.updateWindow(win);
    },
    removeWindow(win) {
      if (win.aisidebarKeyHandler) win.removeEventListener('keydown', win.aisidebarKeyHandler, true);
      delete win.aisidebarKeyHandler;
      if (this.bridge?.timerWin === win) this.bridge.stop();
      this.sidebars.get(win)?.destroy();
      this.sidebars.delete(win);
      for (const id of ["aisidebar-tools", "aisidebar-itemmenu", "aisidebar-shortcut", "aisidebar-toggle-key", "aisidebar-toggle", "aisidebar-settings"])
        win.document.getElementById(id)?.remove();
    },
    on(type, handler) {
      Zotero.Reader.registerEventListener(type, handler, this.id);
      this.listeners.push([type, handler]);
    }
  };

  AISidebarAddon.tabObserver = Zotero.Notifier.registerObserver({
    notify(event) {
      if (['select', 'load', 'close'].includes(event)) {
        for (const win of Zotero.getMainWindows()) AISidebarAddon.updateWindow(win);
      }
    }
  }, ['tab'], 'aisidebar-reader-visibility');
  AISidebarAddon.currentSite();
  AISidebarAddon.prefObservers = [
    ...[AISites.PREF, AISites.CUSTOM_PREF].map(name => Zotero.Prefs.registerObserver(name, () => {
      AISidebarAddon.currentSite();
      if (name === AISites.CUSTOM_PREF) AISidebarAddon.registerActor();
      for (const sidebar of AISidebarAddon.sidebars.values()) sidebar.applySite();
      AISidebarAddon.applyAll();
    }, true)),
    Zotero.Prefs.registerObserver(AILocale.PREF, () => { AILocale.refresh(); AISidebarAddon.applyAll(); }, true),
    Zotero.Prefs.registerObserver(AISidebarAddon.shortcutPref, () => AISidebarAddon.applyAll(), true)
  ];
  try {
    AISidebarAddon.prefPane = Zotero.PreferencePanes.register({
      pluginID: id, id: AISidebarAddon.prefPaneID, src: rootURI + 'content/prefs.xhtml', scripts: ['i18n.js', 'sites.js', 'shortcut.js', 'preferences.js'].map(f => rootURI + 'content/' + f),
      label: AILocale.t('prefTitle'), image: rootURI + 'content/icon.svg'
    });
  } catch (error) { Zotero.logError(error); }
  Promise.resolve(AISidebarAddon.prefPane).catch(error => Zotero.logError(error));
  for (const win of Zotero.getMainWindows()) AISidebarAddon.addWindow(win);
  AISidebarAddon.on("renderTextSelectionPopup", ({ reader, doc, params, append }) => {
    if (params.annotation?.text) {
      AISidebarAddon.lastSelection = { itemID: reader.itemID, text: params.annotation.text,
        ...AISidebarAddon.selectionDetails(reader, doc, params.annotation) };
    }
    const button = doc.createElement("button");
    button.className = "aisidebar-injected";
    button.textContent = AISidebarAddon.t('popupButton', { site: AISidebarAddon.siteLabel() });
    button.title = AISidebarAddon.t('popupTitle');
    button.style.cssText = "padding:5px 10px;margin:4px;border:1px solid #147d64;border-radius:6px;color:#147d64;background:transparent;cursor:pointer;font-size:12px";
    button.addEventListener("click", () => AISidebarAddon.show(reader, params.annotation?.text || ""));
    append(button);
  });
  AISidebarAddon.on("renderToolbar", ({ reader, doc, append }) => {
    setTimeout(() => AISidebarAddon.attachReaderKeys(), 500);
    const button = doc.createElement("button");
    button.className = "aisidebar-injected aisidebar-toolbar-button";
    button.textContent = AISidebarAddon.t('toolbarButton', { site: AISidebarAddon.siteLabel() });
    button.title = AISidebarAddon.t('toolbarTitle');
    button.setAttribute("aria-label", AISidebarAddon.t('toolbarTitle'));
    button.style.cssText = "padding:3px 8px;margin:0 4px;border:1px solid #8886;border-radius:5px;color:inherit;background:transparent;cursor:pointer;font-size:12px;white-space:nowrap";
    button.addEventListener("click", () => AISidebarAddon.show(reader));
    append(button);
  });
  AISidebarAddon.on("createViewContextMenu", ({ reader, params, append }) => {
    append({ label: AISidebarAddon.t('contextMenu'), onCommand: () => AISidebarAddon.show(reader, params.annotation?.text || AISidebarAddon.selectedText(reader)) });
  });
  if (reason === 5 || reason === 7) Zotero.Prefs.set('extensions.aisidebar.open', true, true);
  for (const win of Zotero.getMainWindows()) AISidebarAddon.updateWindow(win);
}

function onMainWindowLoad({ window }) { AISidebarAddon?.addWindow(window); }
function onMainWindowUnload({ window }) { AISidebarAddon?.removeWindow(window); }

function shutdown() {
  if (AISidebarAddon) {
    Zotero.Notifier.unregisterObserver(AISidebarAddon.tabObserver);
    for (const observer of AISidebarAddon.prefObservers || []) Zotero.Prefs.unregisterObserver(observer);
    Services.obs.removeObserver(AISidebarAddon.toggleObserver, 'aisidebar-toggle-request');
    Promise.resolve(AISidebarAddon.prefPane).then(paneID => Zotero.PreferencePanes.unregister?.(paneID)).catch(() => {});
    AISidebarAddon.bridge?.stop();
    for (const [type, handler] of AISidebarAddon.listeners) Zotero.Reader.unregisterEventListener(type, handler);
    for (const win of [...AISidebarAddon.windows]) if (!win.closed) win.close();
    for (const win of Zotero.getMainWindows()) AISidebarAddon.removeWindow(win);
    for (const reader of Zotero.Reader._readers || []) {
      try { reader._iframeWindow.document.querySelectorAll(".aisidebar-injected").forEach(e => e.remove()); } catch (_) {}
    }
    AISidebarAddon = undefined;
  }
  try { ChromeUtils.unregisterWindowActor('AISidebarCompose'); } catch (_) {}
  chromeHandle?.destruct();
  chromeHandle = undefined;
}
