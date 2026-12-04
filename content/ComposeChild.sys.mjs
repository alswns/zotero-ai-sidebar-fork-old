export class AISidebarComposeChild extends JSWindowActorChild {
  receiveMessage({ name, data }) {
    // The parent supplies the origin and candidate selectors of the site shown in the sidebar.
    if (name !== 'compose' || typeof data?.origin !== 'string' || !data.origin.startsWith('https://')
        || this.document.location.origin !== data.origin || !Array.isArray(data.selectors)
        || typeof data?.text !== 'string' || data.text.length > 500000) return { ok: false, reason: 'unavailable' };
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
    } else {
      doc.execCommand('insertText', false, data.text);
    }
    // Rich editors represent line breaks as elements. Read rendered text so the
    // final paragraph is not mistaken for a failed insertion and retried.
    const normalize = text => text.replace(/\s+/gu, ' ').trim();
    const actual = isField ? editor.value : (editor.innerText ?? editor.textContent);
    return { ok: normalize(actual) === normalize(data.text), reason: 'partial' };
  }
}
