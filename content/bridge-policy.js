var AIBridgePolicy = (() => {
  const validDomain = (domain, allowed = ['chatgpt.com']) => allowed.some(d => domain === d || domain === '.' + d);
  function normalizeCookies(input, now = Date.now() / 1000, allowed = ['chatgpt.com']) {
    if (!Array.isArray(input) || !input.length || input.length > 120) throw new Error('Invalid session data');
    const result = [];
    for (const c of input) {
      if (!c || !validDomain(c.domain, allowed) || c.partitionKey) throw new Error('Unexpected cookie scope');
      if (typeof c.name !== 'string' || !c.name || c.name.length > 256 || /[\x00-\x20;=]/.test(c.name)
          || typeof c.value !== 'string' || c.value.length > 16384 || /[\r\n\x00]/.test(c.value)
          || typeof c.path !== 'string' || !c.path.startsWith('/') || c.path.length > 2048
          || /[\r\n\x00]/.test(c.path)
          || typeof c.secure !== 'boolean' || typeof c.httpOnly !== 'boolean'
          || typeof c.session !== 'boolean' || typeof c.hostOnly !== 'boolean') throw new Error('Invalid cookie');
      if (c.hostOnly !== !c.domain.startsWith('.')) throw new Error('Invalid host scope');
      if (!['unspecified', 'no_restriction', 'lax', 'strict'].includes(c.sameSite)) throw new Error('Invalid SameSite');
      const expiry = c.session ? Math.floor(now + 86400 * 30) : Math.floor(c.expirationDate);
      if (!Number.isFinite(expiry)) throw new Error('Invalid expiry');
      if (expiry <= now) continue;
      result.push({ ...c, expiry });
    }
    if (!result.length) throw new Error('Session has expired');
    return result;
  }
  function authorized({ method, host, origin, token, port, expectedToken, expiresAt, now = Date.now(), extensionID }) {
    return method === 'POST' && host === `127.0.0.1:${port}`
      && origin === `chrome-extension://${extensionID}`
      && !!expectedToken && token === `Bearer ${expectedToken}` && now < expiresAt;
  }
  return { normalizeCookies, authorized, validDomain };
})();
if (typeof module !== 'undefined') module.exports = AIBridgePolicy;
