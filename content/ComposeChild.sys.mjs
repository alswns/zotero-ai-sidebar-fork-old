const PASTE_MIN = 20000;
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
    // insertText is reliable for ordinary prompts; only very long text goes through one synthetic paste,
    // because insertText is far slower there.
    const win = editor.ownerGlobal;
    let handled = false;
    if (data.text.length >= PASTE_MIN) {
      try {
        const clipboardData = new win.DataTransfer();
        clipboardData.setData('text/plain', data.text);
        const accepted = editor.dispatchEvent(new win.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
        // A cancelled paste means the site consumed it itself (for example as an attachment).
        handled = !accepted || (editor.innerText ?? editor.textContent).trim().length > 0;
      } catch (_) {}
    }
    if (!handled) doc.execCommand('insertText', false, data.text);
    return { ok: AISidebarComposeChild.matches(editor.innerText ?? editor.textContent, data.text, handled), reason: 'partial' };
  }
  // Rich editors autolink URLs, curl quotes and rewrite whitespace, so compare a folded form.
  static fold(text) {
    return String(text).normalize('NFC')
      .replace(/[\u200B-\u200D\uFEFF]/gu, '')
      .replace(/[\u2018\u2019\u201A\u2032]/gu, "'")
      .replace(/[\u201C\u201D\u201E\u2033]/gu, '"')
      .replace(/[\u2010-\u2015\u2212]/gu, '-')
      .replace(/\u2026/gu, '...')
      .replace(/\s+/gu, ' ').trim();
  }
  static matches(actual, expected, handled = false) {
    const a = AISidebarComposeChild.fold(actual), e = AISidebarComposeChild.fold(expected);
    if (!a) return handled;
    if (a === e) return true;
    if (a.length < e.length * 0.97 || a.length > e.length * 1.03 + 20) return false;
    const edge = Math.min(40, e.length);
    if (!a.startsWith(e.slice(0, edge)) || !a.endsWith(e.slice(-edge))) return false;
    return [0.25, 0.5, 0.75].every(at => {
      const start = Math.floor(e.length * at);
      return a.includes(e.slice(start, start + Math.min(40, e.length - start)));
    });
  }
}
