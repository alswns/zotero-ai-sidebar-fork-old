var AskGPTChromeBridge = class {
  constructor(onConnected) { this.onConnected = onConnected; }

  start(win) {
    this.stop();
    const { HttpServer } = ChromeUtils.importESModule('chrome://remote/content/server/httpd.sys.mjs');
    this.server = new HttpServer();
    this.token = Array.from(win.crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    this.expiresAt = Date.now() + 300000;
    this.server.registerPathHandler('/pair', (request, response) => this.pairPage(request, response));
    this.server.registerPathHandler('/session', (request, response) => this.receive(request, response));
    this.server._start(-1, '127.0.0.1');
    this.port = this.server.identity.primaryPort;
    // httpd.js initially registers localhost even when bound to 127.0.0.1.
    this.server.identity.setPrimary('http', '127.0.0.1', this.port);
    this.timerWin = win;
    this.timer = win.setTimeout(() => this.stop(), 300000);
    return `http://127.0.0.1:${this.port}/pair`;
  }

  respond(response, code, type, text) {
    response.setStatusLine('1.1', code, code === 200 ? 'OK' : 'Rejected');
    response.setHeader('Content-Type', `${type}; charset=utf-8`, false);
    response.setHeader('Cache-Control', 'no-store', false);
    response.setHeader('X-Content-Type-Options', 'nosniff', false);
    response.setHeader('X-Frame-Options', 'DENY', false);
    response.write(text);
  }

  pairPage(request, response) {
    if (request.method !== 'GET' || request.getHeader('Host') !== `127.0.0.1:${this.port}` || !this.token) {
      this.respond(response, 403, 'text/plain', 'Connection expired'); return;
    }
    // The nonce is delivered only on this loopback page, never in URLs or logs.
    const script = `const s=document.getElementById('status');
      if (!window.chrome?.runtime?.sendMessage) { s.textContent='请先安装“Zotero ChatGPT 本机连接”扩展，再刷新此页。'; }
      else { chrome.runtime.sendMessage('${AskGPTBridgeConfig.extensionID}', {type:'connect',token:'${this.token}'}, result => {
        const error=chrome.runtime.lastError;
        s.textContent=error ? '未找到本机连接扩展，请安装后刷新。' : result?.ok ? '已连接。回到 Zotero 侧栏即可继续使用；这个页面可以关闭。' : result?.error || '连接未完成，请从 Zotero 重试。';
      }); }`;
    const html = `<!doctype html><meta charset="utf-8"><title>连接 Zotero 与 Chrome</title>
      <style>body{font:17px system-ui;max-width:650px;margin:12vh auto;padding:28px;background:#f5f7f6;color:#172c26}h1{font-size:26px}p{line-height:1.7}.card{padding:30px;background:white;border-radius:18px}</style>
      <div class="card"><h1>连接 Zotero 与 Chrome</h1><p id="status">正在将这个 Chrome 中的 ChatGPT 登录会话连接到本机 Zotero…</p><p>仅处理 chatgpt.com，会话直接交给本机 Zotero。不会读取密码，也不会传到第三方服务器。</p></div><script>${script}</script>`;
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'", false);
    this.respond(response, 200, 'text/html', unescape(encodeURIComponent(html)));
  }

  receive(request, response) {
    const header = name => request.hasHeader(name) ? request.getHeader(name) : '';
    const trustedOrigin = `chrome-extension://${AskGPTBridgeConfig.extensionID}`;
    if (header('Origin') === trustedOrigin && header('Host') === `127.0.0.1:${this.port}`) {
      response.setHeader('Access-Control-Allow-Origin', trustedOrigin, false);
      response.setHeader('Vary', 'Origin', false);
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'POST', false);
        response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type', false);
        this.respond(response, 200, 'text/plain', ''); return;
      }
    }
    if (!AskGPTBridgePolicy.authorized({ method: request.method, host: header('Host'),
      origin: header('Origin'), token: header('Authorization'), port: this.port,
      expectedToken: this.token, expiresAt: this.expiresAt, extensionID: AskGPTBridgeConfig.extensionID })) {
      this.respond(response, 403, 'text/plain', 'Connection rejected'); return;
    }
    try {
      if (!header('Content-Type').startsWith('application/json') || Number(header('Content-Length')) > 131072) throw new Error();
      const input = Cc['@mozilla.org/binaryinputstream;1'].createInstance(Ci.nsIBinaryInputStream);
      input.setInputStream(request.bodyInputStream);
      const length = input.available();
      if (!length || length > 131072) throw new Error();
      const body = JSON.parse(decodeURIComponent(escape(input.readBytes(length))));
      const cookies = AskGPTBridgePolicy.normalizeCookies(body.cookies);
      const sameSite = { unspecified: Ci.nsICookie.SAMESITE_UNSET, no_restriction: Ci.nsICookie.SAMESITE_NONE,
        lax: Ci.nsICookie.SAMESITE_LAX, strict: Ci.nsICookie.SAMESITE_STRICT };
      for (const c of cookies) {
        Services.cookies.add(c.domain, c.path, c.name, c.value, c.secure, c.httpOnly,
          c.session, c.expiry, {}, sameSite[c.sameSite] ?? Ci.nsICookie.SAMESITE_LAX, Ci.nsICookie.SCHEME_HTTPS, false);
      }
      this.token = null;
      this.respond(response, 200, 'application/json', '{"ok":true}');
      try { this.onConnected(); } catch (_) {}
      this.timerWin.setTimeout(() => this.stop(), 1500);
    } catch (_) {
      // Never log request data, cookie names/values, or errors that could contain them.
      this.respond(response, 400, 'text/plain', 'Session transfer failed');
    }
  }

  stop() {
    if (this.timer) this.timerWin.clearTimeout(this.timer);
    this.timer = null;
    this.token = null;
    if (this.server) { try { this.server.stop(() => {}); } catch (_) {} this.server = null; }
  }
};
