var AIChromeBridge = class {
  constructor(onConnected, t = key => key) { this.onConnected = onConnected; this.t = t; }

  start(win, domains = ['chatgpt.com']) {
    this.stop();
    this.domains = domains;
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
      if (!window.chrome?.runtime?.sendMessage) { s.textContent=${JSON.stringify(this.t('bridgeNoExt'))}; }
      else { chrome.runtime.sendMessage('${AIBridgeConfig.extensionID}', {type:'connect',token:'${this.token}',domains:${JSON.stringify(this.domains)}}, result => {
        const error=chrome.runtime.lastError;
        s.textContent=error ? ${JSON.stringify(this.t('bridgeNoExtFound'))} : result?.ok ? ${JSON.stringify(this.t('bridgeDone'))} : result?.error || ${JSON.stringify(this.t('bridgeIncomplete'))};
      }); }`;
    const html = `<!doctype html><meta charset="utf-8"><title>${this.t('bridgeTitle')}</title>
      <style>body{font:17px system-ui;max-width:650px;margin:12vh auto;padding:28px;background:#f5f7f6;color:#172c26}h1{font-size:26px}p{line-height:1.7}.card{padding:30px;background:white;border-radius:18px}</style>
      <div class="card"><h1>${this.t('bridgeTitle')}</h1><p id="status">${this.t('bridgeStatus')}</p><p>${this.t('bridgeNote')}</p></div><script>${script}</script>`;
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'", false);
    this.respond(response, 200, 'text/html', unescape(encodeURIComponent(html)));
  }

  receive(request, response) {
    const header = name => request.hasHeader(name) ? request.getHeader(name) : '';
    const trustedOrigin = `chrome-extension://${AIBridgeConfig.extensionID}`;
    if (header('Origin') === trustedOrigin && header('Host') === `127.0.0.1:${this.port}`) {
      response.setHeader('Access-Control-Allow-Origin', trustedOrigin, false);
      response.setHeader('Vary', 'Origin', false);
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'POST', false);
        response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type', false);
        this.respond(response, 200, 'text/plain', ''); return;
      }
    }
    if (!AIBridgePolicy.authorized({ method: request.method, host: header('Host'),
      origin: header('Origin'), token: header('Authorization'), port: this.port,
      expectedToken: this.token, expiresAt: this.expiresAt, extensionID: AIBridgeConfig.extensionID })) {
      this.respond(response, 403, 'text/plain', 'Connection rejected'); return;
    }
    try {
      if (!header('Content-Type').startsWith('application/json') || Number(header('Content-Length')) > 131072) throw new Error();
      const input = Cc['@mozilla.org/binaryinputstream;1'].createInstance(Ci.nsIBinaryInputStream);
      input.setInputStream(request.bodyInputStream);
      const length = input.available();
      if (!length || length > 131072) throw new Error();
      const body = JSON.parse(decodeURIComponent(escape(input.readBytes(length))));
      const cookies = AIBridgePolicy.normalizeCookies(body.cookies, Date.now() / 1000, this.domains);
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
