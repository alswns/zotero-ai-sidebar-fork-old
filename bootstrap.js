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
  ChromeUtils.registerWindowActor('AISidebarCompose', {
    child: { esModuleURI: 'chrome://aisidebar/content/ComposeChild.sys.mjs?v=' + version },
    matches: ['https://chatgpt.com/*'], allFrames: false
  });

  AISidebarAddon = {
    id,
    windows: new Set(),
    sidebars: new Map(),
    listeners: [],
    textCache: new Map(),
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
      const button = doc.getElementById('aisidebar-toggle');
      if (button) {
        const tip = text ? this.t('toggleTip', { shortcut: text }) : this.t('toggleTipNoKey');
        button.setAttribute('tooltiptext', tip);
        button.setAttribute('aria-label', this.t('sidebarLabel'));
      }
      const key = doc.getElementById('aisidebar-toggle-key');
      if (key) {
        for (const attr of ['key', 'keycode', 'modifiers']) key.removeAttribute(attr);
        const attrs = AIShortcut.keyAttributes(shortcut);
        if (attrs) for (const [name, value] of Object.entries(attrs)) key.setAttribute(name, value);
        key.setAttribute('disabled', attrs ? 'false' : 'true');
      }
      this.sidebars.get(win)?.applyLocale();
    },
    applyAll() { for (const win of Zotero.getMainWindows()) this.applyWindow(win); },
    readerSelected(win) {
      return String(win.Zotero_Tabs.selectedType).split('-')[0] === 'reader';
    },
    updateWindow(win) {
      const reading = this.readerSelected(win);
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
      return { item, reader, selection };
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
    async describeItem(item) {
      if (!item) return { title: this.t('freeAsk'), abstract: "", pdf: null };
      let parent = item.parentItemID ? await Zotero.Items.getAsync(item.parentItemID) : item;
      let pdf = item.isPDFAttachment?.() ? item : null;
      if (!pdf && parent.isRegularItem?.()) {
        const attachment = await parent.getBestAttachment();
        if (attachment?.isPDFAttachment()) pdf = attachment;
      }
      return {
        title: parent.getField("title") || item.getField("title") || this.t('untitled'),
        abstract: parent.getField("abstractNote") || "",
        pdf
      };
    },
    async fullText(pdf) {
      if (!pdf) throw new Error(this.t('noPdf'));
      // Do not persist extracted material or send it until the user acts.
      if (!this.textCache.has(pdf.id)) {
        const result = await Zotero.PDFWorker.getFullText(pdf.id, null);
        if (!result.text?.trim()) throw new Error(this.t('noText'));
        const pages = result.extractedPages || result.totalPages;
        this.textCache.set(pdf.id, {
          text: result.text,
          // Cached by document; the label is rebuilt per request so it follows the language.
          pages
        });
        // Bound memory while preserving the full current document.
        if (this.textCache.size > 3) this.textCache.delete(this.textCache.keys().next().value);
      }
      const cached = this.textCache.get(pdf.id);
      return { text: cached.text, source: this.t('fullSource', {
        pages: cached.pages ? this.t('pagesCount', { n: cached.pages }) : this.t('allPages') }) };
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
      const toolbar = doc.getElementById('zotero-tabs-toolbar');
      if (toolbar) {
        const button = doc.createXULElement('toolbarbutton');
        button.id = 'aisidebar-toggle';
        button.setAttribute('label', 'AI');
        button.style.cssText = 'min-width:36px;margin:0 4px;padding:2px 5px;font-size:11px;';
        button.addEventListener('command', () => this.toggle(win));
        toolbar.prepend(button);
      }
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
        const toggleKey = doc.createXULElement("key");
        toggleKey.id = "aisidebar-toggle-key";
        toggleKey.setAttribute('oncommand', '');
        toggleKey.addEventListener("command", () => {
          if (this.readerSelected(win)) this.toggle(win);
        });
        keys.appendChild(toggleKey);
      }
      this.applyWindow(win);
      this.updateWindow(win);
    },
    removeWindow(win) {
      if (this.bridge?.timerWin === win) this.bridge.stop();
      this.sidebars.get(win)?.destroy();
      this.sidebars.delete(win);
      for (const id of ["aisidebar-tools", "aisidebar-itemmenu", "aisidebar-shortcut", "aisidebar-toggle-key", "aisidebar-toggle"])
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
      for (const sidebar of AISidebarAddon.sidebars.values()) sidebar.applySite();
      AISidebarAddon.applyAll();
    }, true)),
    Zotero.Prefs.registerObserver(AILocale.PREF, () => { AILocale.refresh(); AISidebarAddon.applyAll(); }, true),
    Zotero.Prefs.registerObserver(AISidebarAddon.shortcutPref, () => AISidebarAddon.applyAll(), true)
  ];
  try {
    AISidebarAddon.prefPane = Zotero.PreferencePanes.register({
      pluginID: id, src: rootURI + 'content/prefs.xhtml', scripts: ['i18n.js', 'sites.js', 'shortcut.js', 'preferences.js'].map(f => rootURI + 'content/' + f),
      label: AILocale.t('prefTitle'), image: rootURI + 'content/icon.svg'
    });
  } catch (_) {}
  for (const win of Zotero.getMainWindows()) AISidebarAddon.addWindow(win);
  AISidebarAddon.on("renderTextSelectionPopup", ({ reader, doc, params, append }) => {
    if (params.annotation?.text) AISidebarAddon.lastSelection = { itemID: reader.itemID, text: params.annotation.text };
    const button = doc.createElement("button");
    button.className = "aisidebar-injected";
    button.textContent = AISidebarAddon.t('popupButton');
    button.title = AISidebarAddon.t('popupTitle');
    button.style.cssText = "padding:5px 10px;margin:4px;border:1px solid #147d64;border-radius:6px;color:#147d64;background:transparent;cursor:pointer;font-size:12px";
    button.addEventListener("click", () => AISidebarAddon.show(reader, params.annotation?.text || ""));
    append(button);
  });
  AISidebarAddon.on("renderToolbar", ({ reader, doc, append }) => {
    const button = doc.createElement("button");
    button.className = "aisidebar-injected";
    button.textContent = AISidebarAddon.t('toolbarButton');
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
    Promise.resolve(AISidebarAddon.prefPane).then(paneID => Zotero.PreferencePanes.unregister?.(paneID)).catch(() => {});
    AISidebarAddon.bridge?.stop();
    for (const [type, handler] of AISidebarAddon.listeners) Zotero.Reader.unregisterEventListener(type, handler);
    for (const win of [...AISidebarAddon.windows]) if (!win.closed) win.close();
    for (const win of Zotero.getMainWindows()) AISidebarAddon.removeWindow(win);
    for (const reader of Zotero.Reader._readers || []) {
      try { reader._iframeWindow.document.querySelectorAll(".aisidebar-injected").forEach(e => e.remove()); } catch (_) {}
    }
    AISidebarAddon.textCache.clear();
    AISidebarAddon = undefined;
  }
  try { ChromeUtils.unregisterWindowActor('AISidebarCompose'); } catch (_) {}
  chromeHandle?.destruct();
  chromeHandle = undefined;
}
