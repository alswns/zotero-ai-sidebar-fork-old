const SHORTCUT_PREF = 'extensions.aisidebar.toggleShortcut';
let shortcuts;
// The matcher lives in shortcut.js; load it once so the page and the main window agree on what matches.
function shortcutHelper() {
  if (shortcuts === undefined) {
    try {
      const scope = {};
      Services.scriptloader.loadSubScript(import.meta.url.replace(/[^/]*$/, 'shortcut.js'), scope);
      shortcuts = scope.AIShortcut || null;
    } catch (_) { shortcuts = null; }
  }
  return shortcuts;
}

export class AISidebarComposeChild extends JSWindowActorChild {
  // Keys pressed inside the AI page never reach the Zotero window, so match the toggle shortcut here.
  handleEvent(event) {
    if (event.type !== 'keydown' || event.repeat || !(event.metaKey || event.ctrlKey || event.altKey || /^F\d/.test(event.code))) return;
    const helper = shortcutHelper();
    if (!helper) return;
    const stored = Services.prefs.getStringPref(SHORTCUT_PREF, '\u0000');
    const shortcut = stored === '\u0000' ? helper.defaultFor() : helper.normalize(stored);
    if (!shortcut || helper.fromEvent(event, Services.appinfo.OS === 'Darwin') !== shortcut) return;
    event.preventDefault();
    event.stopPropagation();
    this.sendAsyncMessage('toggle');
  }

  receiveMessage({ name, data }) {
    // The parent supplies the origin and candidate selectors of the site shown in the sidebar.
    if (name !== 'compose' || typeof data?.origin !== 'string' || !data.origin.startsWith('https://')
        || this.document.location.origin !== data.origin || !Array.isArray(data.selectors)
        || typeof data?.text !== 'string' || data.text.length > 20000000) return { ok: false, reason: 'unavailable' };
    const doc = this.document;
    let editor = null;
    for (const selector of data.selectors) {
      try { editor = doc.querySelector(selector); } catch (_) { continue; }
      if (editor) break;
    }
    if (!editor) return { ok: false, reason: 'loading' };
    const isField = editor.tagName === 'TEXTAREA' || editor.tagName === 'INPUT';
    if ((isField ? editor.value : editor.textContent).trim()) return { ok: false, reason: 'draft' };
    editor.focus();
    // Feed the normal editor so the site's own composer state tracks the text.
    if (isField) {
      const proto = Object.getPrototypeOf(editor);
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(editor, data.text);
      editor.dispatchEvent(new editor.ownerGlobal.Event('input', { bubbles: true }));
      return { ok: true };
    }
    // Rich editors take a synthetic paste in a single transaction; insertText is far slower on long text.
    const win = editor.ownerGlobal;
    let handled = false;
    try {
      const clipboardData = new win.DataTransfer();
      clipboardData.setData('text/plain', data.text);
      const accepted = editor.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      // A cancelled paste means the site consumed it itself (for example as an attachment).
      handled = !accepted || (editor.innerText ?? editor.textContent).trim().length > 0;
    } catch (_) {}
    if (!handled) doc.execCommand('insertText', false, data.text);
    return { ok: AISidebarComposeChild.matches(editor.innerText ?? editor.textContent, data.text, handled), reason: 'partial' };
  }
  // Rich editors reformat whitespace, so compare length and both ends instead of the whole text.
  static matches(actual, expected, handled = false) {
    const normalize = text => text.replace(/\s+/gu, ' ').trim();
    const a = normalize(actual), e = normalize(expected);
    if (!a) return handled;
    if (a === e) return true;
    const edge = Math.min(40, e.length);
    return a.length >= e.length * 0.98 && a.length <= e.length * 1.02 + 20
      && a.startsWith(e.slice(0, edge)) && a.endsWith(e.slice(-edge));
  }
}
