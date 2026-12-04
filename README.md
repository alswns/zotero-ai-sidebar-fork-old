# Zotero AI Sidebar

Use a real AI chat website — **ChatGPT, Claude, Gemini, Perplexity, Microsoft Copilot or any custom https site** — in a sidebar next to the Zotero reader. Explain selected text, ask for a paper summary by link, and keep your chat. No API key needed.

English · [한국어](#한국어) · [Chrome bridge](chrome-bridge/README.md) · [Security](SECURITY.md) · [MIT License](LICENSE)

> This is a community fork of [mohui666/zotero-chatgpt-sidebar](https://github.com/mohui666/zotero-chatgpt-sidebar) (MIT, © original authors), extended with multi-site support, English/Korean/Chinese UI and a configurable toggle shortcut. It has a **new add-on ID** (`ai-sidebar@alswns.github.io`) and can be installed alongside the original. Not affiliated with Zotero, OpenAI, Anthropic, Google, Perplexity or Microsoft.

- **Explain selection** also sends the page number, the full sentence containing the selection (drags often stop mid-sentence) plus about ±500 characters of surrounding page text read from the PDF (marked separately, with the selection in `[[ ]]`), the first 3 authors and the paper link. Very short selections (under 8 words, e.g. headings) ask to explain the term or section in the context of the paper. Page and context are best effort; line numbers are not included because they cannot be derived reliably.
- **Insert method** (Settings → AI Sidebar): *Auto* fills the input box and, if that fails, reopens the site with a prompt link (`?q=`); *Input box only* never navigates; *Prompt link* uses the link directly. ChatGPT, Perplexity and Copilot may send a prompt-link message automatically; Claude only pre-fills it. Troubleshooting: Zotero → Help → Debug Output Logging → Enable, repeat the action, then View Output and search for `[aisidebar]`.

## Features

- **Reader-only sidebar** with the real web UI of the site you choose (history, models and sending stay on the site).
- **Choose your AI site** in *Settings → AI Sidebar*: ChatGPT, Claude, Gemini, Perplexity, Copilot, or a custom `https://` URL. Each site remembers its last chat.
- **Explain selection**: puts the selected text in the site's input box. **Summarize paper**: does *not* paste the paper; it sends the title, authors, year and a DOI link (falling back to the item URL, arXiv, PubMed or ISBN link, and finally the abstract if no link exists) and asks the AI to open the link. Both fill the input box; never auto-sends, never overwrites an existing draft (the text is copied instead).
- **Languages**: English, 한국어, 中文. Default follows Zotero's language (Korean for `ko*`, Chinese for `zh*`, otherwise English). Menus, the sidebar and the prompts sent to the AI all follow the choice.
- **Toggle shortcut**: **⌘E** on macOS, **Ctrl+E** on Windows/Linux by default. Record any other combination in *Zotero → Settings → AI Sidebar* (macOS: **Zotero menu → Settings… / ⌘,**; Windows/Linux: **Edit → Settings**), or open it from **Tools → AI Sidebar Settings…**; combinations already used by Zotero or the OS are rejected. Works while a PDF is focused. `⌘/Ctrl+Shift+G` still opens the sidebar.
- **Optional Chrome login bridge** for ChatGPT, Claude and Perplexity (see below).

## Site support notes

| Site | Auto-fill | Chrome login bridge |
| --- | --- | --- |
| ChatGPT | yes (verified by the original project) | yes |
| Claude, Perplexity | best effort (selectors may need updates) | yes |
| Gemini, Copilot | best effort | no — they use shared Google/Microsoft sign-in; sign in inside the sidebar |
| Custom URL | tries a generic text box | no |

When auto-fill cannot find the input box, the material is copied to the clipboard and the status line tells you to paste (`⌘V` / `Ctrl+V`). Sites change their pages often; please report broken selectors.

## Install

1. Download `zotero-ai-sidebar-<version>.xpi` from [Releases](https://github.com/alswns/zotero-ai-sidebar/releases/latest).
2. Zotero → **Tools → Plugins** → gear menu → **Install Plugin From File…**.
3. Open a PDF. Use the **AI** button, `⌘E`/`Ctrl+E`, or Tools → AI Sidebar.

Requires Zotero 10.0.x (verified on macOS, Zotero 10.0.3; Windows/Linux not verified).

## Optional: reuse a Chrome login

Install the `chrome-bridge-<version>.zip` extension (Developer mode → Load unpacked), sign in to the site in that Chrome profile, then click **Connect Chrome** in the sidebar. Only cookies of the selected site's root domain are copied, over `127.0.0.1`, once. Details and permissions: [chrome-bridge/README.md](chrome-bridge/README.md).

## Privacy

No API keys, telemetry or third-party servers. Paper text goes only to the website you chose, and only after you press send. See [SECURITY.md](SECURITY.md).

## Build from source

Needs Python 3.9+, Node.js 22+, OpenSSL. No npm dependencies.

```sh
for t in core compose shortcut i18n bridge bridge-server; do node $t.test.cjs; done
python3 build.py && python3 scripts/verify_public.py
```

Outputs go to `dist/`. Copy `dist/updates.json` to the repo root when publishing.

## 한국어

Zotero 리더 옆 사이드바에서 **ChatGPT, Claude, Gemini, Perplexity, Microsoft Copilot 또는 사용자 지정 https 사이트**를 바로 사용하세요. API 키가 필요 없습니다.

- **언어**: 설정 → AI Sidebar에서 English / 한국어 / 中文 선택 (기본값: Zotero 언어를 따름, `ko*`이면 한국어).
- **사이트 선택**: 같은 설정 화면에서 AI 사이트를 고릅니다. 사용자 지정 URL은 `https://`만 허용됩니다.
- **단축키**: 사이드바 열기/닫기 기본값은 macOS **⌘E**, Windows/Linux **Ctrl+E**. **Zotero → 설정(⌘,) → AI 사이드바**(또는 **도구 → AI 사이드바 설정…**)에서 "기록"을 누르고 원하는 조합을 누르면 변경됩니다. Zotero/시스템에서 이미 쓰는 조합은 거부됩니다. "사용 안 함"으로 끌 수 있습니다.
- 논문 요약은 본문을 붙여넣지 않고 제목·저자·연도와 DOI 링크(없으면 URL, arXiv, PubMed, ISBN 링크, 그것도 없으면 초록)만 넣어 AI가 링크를 열어 요약하도록 합니다. 선택 영역 설명은 선택한 텍스트를 넣습니다. 둘 다 입력창에 내용을 넣기만 하며 자동 전송하지 않습니다. 입력창을 찾지 못하면 클립보드에 복사합니다.
- Chrome 로그인 연결은 ChatGPT, Claude, Perplexity만 지원합니다.

## Credits & license

Original project and Chrome bridge design: [mohui666/zotero-chatgpt-sidebar](https://github.com/mohui666/zotero-chatgpt-sidebar). This fork keeps the MIT [LICENSE](LICENSE) and the original copyright notice.
