export class AskChatGPTComposeChild extends JSWindowActorChild {
  receiveMessage({ name, data }) {
    if (name !== 'compose' || this.document.location.origin !== 'https://chatgpt.com'
        || typeof data?.text !== 'string' || data.text.length > 500000) return { ok: false, reason: 'unavailable' };
    const doc = this.document;
    const editor = doc.querySelector('#prompt-textarea[contenteditable="true"]');
    if (!editor) return { ok: false, reason: 'loading' };
    if (editor.textContent.trim()) return { ok: false, reason: 'draft' };
    editor.focus();
    // Feed the normal editor so ChatGPT's own composer state tracks the text.
    doc.execCommand('insertText', false, data.text);
    // ProseMirror represents line breaks as elements. Read rendered text so the
    // final paragraph is not mistaken for a failed insertion and retried.
    const normalize = text => text.replace(/\s+/gu, ' ').trim();
    const actual = editor.innerText ?? editor.textContent;
    return { ok: normalize(actual) === normalize(data.text), reason: 'partial' };
  }
}
