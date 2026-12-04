# Zotero AI Sidebar Bridge (Chrome extension)

**Optional** companion of Zotero AI Sidebar. It hands the sign-in session of **one site you chose in Zotero** (ChatGPT `chatgpt.com`, Claude `claude.ai` or Perplexity `perplexity.ai`) from this Chrome profile to local Zotero. Normal sign-in inside the sidebar does not need it. Gemini and Copilot are not supported because they sign in through shared Google/Microsoft accounts.

## Install and connect

1. Download `chrome-bridge-<version>.zip` from the Release and unzip it somewhere permanent.
2. In the Chrome profile where you are signed in, open `chrome://extensions`, enable Developer mode, **Load unpacked**, and pick the folder containing `manifest.json`.
3. In Zotero, open a PDF, choose the site in *Settings → AI Sidebar*, and click **Connect Chrome** in the sidebar.
4. When the local page says connected, return to Zotero; the sidebar reloads.

If the page opens in another browser, copy its `http://127.0.0.1:<port>/pair` address into this Chrome profile. The link is valid for 5 minutes.

Extension ID: **`gcgjkhakaddooegnckloldjimneijmdl`** (matches `content/bridge-config.js`). It differs from the original project's extension, so both can be installed.

## The `key` in manifest.json

A **public** RSA key that only pins the extension ID. It is not a credential; the private key is not stored or published.

## Permissions and data flow

| Permission | Purpose |
| --- | --- |
| `cookies` | Read cookies of the allowed sites, including HttpOnly sessions |
| `https://*.chatgpt.com/*`, `https://*.claude.ai/*`, `https://*.perplexity.ai/*` | Scope; code only accepts the root domains `chatgpt.com`, `claude.ai`, `perplexity.ai` and only the one Zotero requests |
| `http://127.0.0.1/*` | Hand the session to Zotero's temporary local port |

No passwords, history, other sites' cookies, scheduled sync, page injection or telemetry. Partitioned cookies are skipped. Zotero checks origin, host, a one-time token and expiry, then closes the listener. The trust boundary is your local machine: only use pairing pages you just opened from Zotero. Removing the extension does not sign you out of Zotero's browser; sign out on the site.
