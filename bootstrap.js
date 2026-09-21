var chromeHandle;
var AskChatGPT;

function install() {}
function uninstall() {}

async function startup({ id, rootURI, version }, reason) {
  await Zotero.initializationPromise;
  chromeHandle = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup)
    .registerChrome(Services.io.newURI(rootURI + "manifest.json"), [
      ["content", "askchatgpt", rootURI + "content/"]
    ]);

  for (const file of ['core.js', 'bridge-config.js', 'bridge-policy.js', 'chrome-bridge.js', 'sidebar.js'])
    Services.scriptloader.loadSubScriptWithOptions(rootURI + 'content/' + file, { target: this, ignoreCache: true });
  ChromeUtils.registerWindowActor('AskChatGPTCompose', {
    child: { esModuleURI: 'chrome://askchatgpt/content/ComposeChild.sys.mjs?v=' + version },
    matches: ['https://chatgpt.com/*'], allFrames: false
  });

  AskChatGPT = {
    id,
    windows: new Set(),
    sidebars: new Map(),
    listeners: [],
    textCache: new Map(),
    readerSelected(win) {
      return String(win.Zotero_Tabs.selectedType).split('-')[0] === 'reader';
    },
    updateWindow(win) {
      const reading = this.readerSelected(win);
      for (const id of ['askchatgpt-toggle', 'askchatgpt-tools', 'askchatgpt-itemmenu']) {
        const node = win.document.getElementById(id);
        if (node) node.hidden = !reading;
      }
      const sidebar = this.sidebars.get(win);
      if (sidebar) sidebar.syncVisibility();
      else if (reading && Zotero.Prefs.get('extensions.askchatgpt.open', true)) this.show();
    },
    show(reader = null, selection = "") {
      const main = Zotero.getMainWindow();
      if (!this.readerSelected(main)) return null;
      let sidebar = this.sidebars.get(main);
      if (!sidebar) {
        sidebar = new AskGPTSidebar(this, main);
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
      if (!item) return { title: "自由提问", abstract: "", pdf: null };
      let parent = item.parentItemID ? await Zotero.Items.getAsync(item.parentItemID) : item;
      let pdf = item.isPDFAttachment?.() ? item : null;
      if (!pdf && parent.isRegularItem?.()) {
        const attachment = await parent.getBestAttachment();
        if (attachment?.isPDFAttachment()) pdf = attachment;
      }
      return {
        title: parent.getField("title") || item.getField("title") || "未命名文献",
        abstract: parent.getField("abstractNote") || "",
        pdf
      };
    },
    async fullText(pdf) {
      if (!pdf) throw new Error("当前条目没有 PDF 附件。可以改用选文，或直接在网页提问。");
      // Do not persist extracted material or send it until the user acts.
      if (!this.textCache.has(pdf.id)) {
        const result = await Zotero.PDFWorker.getFullText(pdf.id, null);
        if (!result.text?.trim()) throw new Error("这份 PDF 没有可提取的文字。请在 ChatGPT 网页上传原始 PDF。");
        this.textCache.set(pdf.id, {
          text: result.text,
          source: `PDF 全文（已提取 ${result.extractedPages || result.totalPages || "全部"} 页文字；不含图片像素）`
        });
        // Bound memory while preserving the full current document.
        if (this.textCache.size > 3) this.textCache.delete(this.textCache.keys().next().value);
      }
      return this.textCache.get(pdf.id);
    },
    copy(text) {
      Cc["@mozilla.org/widget/clipboardhelper;1"].getService(Ci.nsIClipboardHelper).copyString(text);
    },
    openURL(url) {
      this.show()?.navigate(url);
    },
    addWindow(win) {
      const doc = win.document;
      if (doc.getElementById("askchatgpt-tools")) return;
      for (const [target, nodeID] of [
        ["menu_ToolsPopup", "askchatgpt-tools"],
        ["zotero-itemmenu", "askchatgpt-itemmenu"]
      ]) {
        const parent = doc.getElementById(target);
        if (!parent) continue;
        const node = doc.createXULElement("menuitem");
        node.id = nodeID;
        node.setAttribute("label", "ChatGPT 侧栏");
        node.addEventListener("command", () => this.show());
        parent.appendChild(node);
      }
      const toolbar = doc.getElementById('zotero-tabs-toolbar');
      if (toolbar) {
        const button = doc.createXULElement('toolbarbutton');
        button.id = 'askchatgpt-toggle';
        button.setAttribute('label', 'GPT');
        button.setAttribute('tooltiptext', '展开或收起 ChatGPT 侧栏');
        button.setAttribute('aria-label', 'ChatGPT 侧栏');
        button.style.cssText = 'min-width:36px;margin:0 4px;padding:2px 5px;font-size:11px;';
        button.addEventListener('command', () => {
          const sidebar = this.sidebars.get(win);
          if (sidebar && !sidebar.panel.hidden) sidebar.hide(); else this.show();
        });
        toolbar.prepend(button);
      }
      const keys = doc.getElementById("mainKeyset");
      if (keys) {
        const key = doc.createXULElement("key");
        key.id = "askchatgpt-shortcut";
        key.setAttribute("key", "G");
        key.setAttribute("modifiers", "accel,shift");
        key.setAttribute('oncommand', '');
        key.addEventListener("command", () => this.show());
        keys.appendChild(key);
        doc.getElementById("askchatgpt-tools")?.setAttribute("key", key.id);
      }
      this.updateWindow(win);
    },
    removeWindow(win) {
      if (this.bridge?.timerWin === win) this.bridge.stop();
      this.sidebars.get(win)?.destroy();
      this.sidebars.delete(win);
      for (const id of ["askchatgpt-tools", "askchatgpt-itemmenu", "askchatgpt-shortcut", "askchatgpt-toggle"])
        win.document.getElementById(id)?.remove();
    },
    on(type, handler) {
      Zotero.Reader.registerEventListener(type, handler, this.id);
      this.listeners.push([type, handler]);
    }
  };

  AskChatGPT.tabObserver = Zotero.Notifier.registerObserver({
    notify(event) {
      if (['select', 'load', 'close'].includes(event)) {
        for (const win of Zotero.getMainWindows()) AskChatGPT.updateWindow(win);
      }
    }
  }, ['tab'], 'askchatgpt-reader-visibility');
  for (const win of Zotero.getMainWindows()) AskChatGPT.addWindow(win);
  AskChatGPT.on("renderTextSelectionPopup", ({ reader, doc, params, append }) => {
    if (params.annotation?.text) AskChatGPT.lastSelection = { itemID: reader.itemID, text: params.annotation.text };
    const button = doc.createElement("button");
    button.className = "askchatgpt-injected";
    button.textContent = "Ask ChatGPT";
    button.title = "在侧栏解释选中文字";
    button.style.cssText = "padding:5px 10px;margin:4px;border:1px solid #147d64;border-radius:6px;color:#147d64;background:transparent;cursor:pointer;font-size:12px";
    button.addEventListener("click", () => AskChatGPT.show(reader, params.annotation?.text || ""));
    append(button);
  });
  AskChatGPT.on("renderToolbar", ({ reader, doc, append }) => {
    const button = doc.createElement("button");
    button.className = "askchatgpt-injected";
    button.textContent = "Ask GPT";
    button.title = "ChatGPT 侧栏";
    button.setAttribute("aria-label", "ChatGPT 侧栏");
    button.style.cssText = "padding:3px 8px;margin:0 4px;border:1px solid #8886;border-radius:5px;color:inherit;background:transparent;cursor:pointer;font-size:12px;white-space:nowrap";
    button.addEventListener("click", () => AskChatGPT.show(reader));
    append(button);
  });
  AskChatGPT.on("createViewContextMenu", ({ reader, params, append }) => {
    append({ label: "在 ChatGPT 侧栏提问", onCommand: () => AskChatGPT.show(reader, params.annotation?.text || AskChatGPT.selectedText(reader)) });
  });
  if (reason === 5 || reason === 7) Zotero.Prefs.set('extensions.askchatgpt.open', true, true);
  for (const win of Zotero.getMainWindows()) AskChatGPT.updateWindow(win);
}

function onMainWindowLoad({ window }) { AskChatGPT?.addWindow(window); }
function onMainWindowUnload({ window }) { AskChatGPT?.removeWindow(window); }

function shutdown() {
  if (AskChatGPT) {
    Zotero.Notifier.unregisterObserver(AskChatGPT.tabObserver);
    AskChatGPT.bridge?.stop();
    for (const [type, handler] of AskChatGPT.listeners) Zotero.Reader.unregisterEventListener(type, handler);
    for (const win of [...AskChatGPT.windows]) if (!win.closed) win.close();
    for (const win of Zotero.getMainWindows()) AskChatGPT.removeWindow(win);
    for (const reader of Zotero.Reader._readers || []) {
      try { reader._iframeWindow.document.querySelectorAll(".askchatgpt-injected").forEach(e => e.remove()); } catch (_) {}
    }
    AskChatGPT.textCache.clear();
    AskChatGPT = undefined;
  }
  try { ChromeUtils.unregisterWindowActor('AskChatGPTCompose'); } catch (_) {}
  chromeHandle?.destruct();
  chromeHandle = undefined;
}
