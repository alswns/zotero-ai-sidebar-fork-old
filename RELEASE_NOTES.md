# v1.2.7 — Reliable page context for selections

- Page text now comes from the reader's pdf.js (`getPage().getTextContent()`), then `Zotero.PDFWorker` for that page, then the DOM text layer. The source that worked (or why each failed) is logged as `[aisidebar] context …`.
- The selection is located tolerantly (whitespace, line-end hyphenation, ligatures, selections spanning columns), expanded to its full sentence, and the sentence becomes the main material. Surrounding text (±500 chars) is a separate block with the selection marked `[[ ]]`.

# v1.2.6 — Selection prompt with page and context

- "Explain selection" now includes the page number, about ±500 characters of surrounding page text (a separate labeled block), the first 3 authors and the paper link (arXiv first when available). Selections under 8 words ask to explain the term or section in the context of the paper. Page/context are best effort; line numbers are omitted.

# v1.2.5 — Diagnostics and robust insertion

- Every compose attempt is logged as `[aisidebar] compose …` (site, reply, matched selector, tag, inserted/expected length, ms). The status line shows the failure reason.
- Gives up after about 2.5 s once the page is loaded (12 s while it is still loading) instead of up to 15 s.
- Insertion tries insertText, then paste, then direct set; success only needs about half the text to be present. The clipboard is used only if the editor stayed empty.
- New "Insert method" preference (auto / input box only / prompt link) with `?q=` prompt-link fallback for ChatGPT, Claude, Perplexity and Copilot.
- More input-box selectors.

# v1.2.4 — Summarize paper insertion fix

- **Root cause:** v1.2.3 required short text to match exactly after insertion. AI editors autolink URLs, curl quotes (O'Neill, "Jim") and rewrite whitespace, so the check failed and the prompt went to the clipboard instead. The check now folds NFC, quotes, dashes, NBSP/zero-width characters and whitespace, then compares start/middle/end snippets (length ±3%). Nothing is ever inserted twice.
- Prompts list at most the first 3 authors followed by "et al." / "외" / "等" (collaboration names are skipped).
- arXiv DOIs (10.48550/arXiv.*) also add an https://arxiv.org/abs/ link, listed first.

# v1.2.3 — Link-based paper summary, selection fix

- **Summarize paper** no longer extracts or pastes the PDF text. It asks the AI to summarize from the title, authors, year and an https://doi.org/ link (else item URL, arXiv, PubMed, ISBN; with none of these, the abstract and a notice).
- **Fix:** "Explain selection" could place only the wrapper and label in the input box. Short text is inserted with `insertText` again (the synthetic paste is used only above 20,000 characters), and the insertion check now requires an exact match for short text and checks interior snippets for long text. An empty selection shows the "select text first" message.

Files: `zotero-ai-sidebar-1.2.3.xpi` (Zotero), `chrome-bridge-1.2.3.zip` (optional), `SHA256SUMS`.

# v1.2.2 — Top-right button no longer truncated

- The toolbar button now sizes to its label (no "Ch…" cropping); long custom hostnames are shortened to 16 characters. The reader toolbar and selection popup buttons use the same short name.

Files: `zotero-ai-sidebar-1.2.2.xpi` (Zotero), `chrome-bridge-1.2.2.zip` (optional), `SHA256SUMS`.

# v1.2.1 — Faster selection explanation and paper summary

- Long text is inserted with a single synthetic paste instead of `insertText`, which stalled rich editors on whole papers. Falls back to `insertText` only if nothing was inserted.
- The composer is polled every 120 ms (was 500 ms); an unusable page now falls back to the clipboard immediately instead of retrying for 15 s.
- The insertion check no longer reports a false "partial" when the editor only reformats whitespace.
- The 500,000 character cap was raised to 20,000,000 so long papers are no longer rejected; nothing is truncated.
- Full text comes from Zotero's index when every page is indexed, otherwise from the PDF worker; it is prefetched in the background while the sidebar is open and concurrent requests share one extraction.
- **Fix:** the page-side composer was registered for chatgpt.com only, so Claude, Gemini, Perplexity, Copilot and custom sites always waited ~15 s and fell back to the clipboard. It now covers every selected site.
- **Fix:** the toggle shortcut (⌘E / Ctrl+E) now uses capture-phase key handlers on the main window, reader frames and the AI page itself instead of a XUL key; on a non-reader tab it jumps back to the last reader or shows a notice. The preferences text spells out "click Record first, then press the keys".
- The top-right button, reader toolbar button and selection popup now show the selected site's name.
- Settings are now reachable from **Tools → AI Sidebar Settings…** (also Zotero → Settings → AI Sidebar). Registration errors are logged.
Files: `zotero-ai-sidebar-1.2.1.xpi` (Zotero), `chrome-bridge-1.2.1.zip` (optional), `SHA256SUMS`.

# v1.2.0 — Zotero AI Sidebar

Fork of mohui666/zotero-chatgpt-sidebar (MIT) with a new add-on ID.

- Multiple AI sites: ChatGPT, Claude, Gemini, Perplexity, Copilot, custom https URL.
- English / 한국어 / 中文 UI and prompts; default follows Zotero's language.
- Toggle shortcut (default ⌘E / Ctrl+E), recordable in preferences with conflict detection.
- Chrome bridge generalized to ChatGPT, Claude and Perplexity (new extension ID).

Files: `zotero-ai-sidebar-1.2.0.xpi` (Zotero), `chrome-bridge-1.2.0.zip` (optional), `SHA256SUMS`.
