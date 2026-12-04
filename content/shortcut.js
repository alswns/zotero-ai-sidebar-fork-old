/* Pure keyboard-shortcut helpers. Shortcuts are stored as "accel+shift+E"; "accel" is Cmd on macOS and Ctrl elsewhere. */
var AIShortcut = {
  ORDER: ['accel', 'control', 'alt', 'shift', 'meta'],
  // Combinations owned by the OS or text editing; never assignable.
  RESERVED: ['accel+C', 'accel+V', 'accel+X', 'accel+A', 'accel+Z', 'accel+Q', 'accel+W', 'accel+H', 'accel+M'],
  isReserved(text) { return this.RESERVED.includes(this.normalize(text)); },
  defaultFor() { return 'accel+E'; },
  parse(text) {
    const parts = String(text || '').split('+').filter(Boolean);
    const key = parts.pop();
    if (!key || !/^([A-Z0-9]|F([1-9]|1[0-2]))$/.test(key)) return null;
    const modifiers = parts.filter((m, i) => this.ORDER.includes(m) && parts.indexOf(m) === i);
    if (modifiers.length !== parts.length) return null;
    if (!modifiers.some(m => m !== 'shift') && !/^F\d/.test(key)) return null;
    modifiers.sort((a, b) => this.ORDER.indexOf(a) - this.ORDER.indexOf(b));
    return { modifiers, key };
  },
  normalize(text) {
    const parsed = this.parse(text);
    return parsed ? [...parsed.modifiers, parsed.key].join('+') : null;
  },
  // Returns a shortcut string, or null while only modifiers (or an unsupported key) are pressed.
  fromEvent(e, isMac) {
    const match = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-2])))$/.exec(e.code || '');
    if (!match) return null;
    const modifiers = [];
    if (isMac ? e.metaKey : e.ctrlKey) modifiers.push('accel');
    if (isMac && e.ctrlKey) modifiers.push('control');
    if (e.altKey) modifiers.push('alt');
    if (e.shiftKey) modifiers.push('shift');
    if (!isMac && e.metaKey) modifiers.push('meta');
    return this.normalize([...modifiers, match[1] || match[2] || match[3]].join('+'));
  },
  format(text, isMac) {
    const parsed = this.parse(text);
    if (!parsed) return '';
    const names = isMac
      ? { accel: '⌘', control: '⌃', alt: '⌥', shift: '⇧', meta: '⌘' }
      : { accel: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Win' };
    const mods = parsed.modifiers.map(m => names[m]);
    return isMac ? mods.join('') + parsed.key : [...mods, parsed.key].join('+');
  },
  // Attributes for a XUL <key> element.
  keyAttributes(text) {
    const parsed = this.parse(text);
    if (!parsed) return null;
    const attrs = { modifiers: parsed.modifiers.join(',') };
    if (/^F\d/.test(parsed.key)) attrs.keycode = 'VK_' + parsed.key; else attrs.key = parsed.key;
    return attrs;
  },
  // Compares a shortcut against existing XUL <key> elements; returns the conflicting element or null.
  findConflict(text, keys, ignoreID) {
    const want = this.keyAttributes(text);
    if (!want) return null;
    const norm = s => String(s || '').toLowerCase().split(/[\s,]+/).filter(Boolean).sort().join(',');
    for (const k of keys) {
      if (k.id === ignoreID || k.getAttribute('disabled') === 'true') continue;
      const sameKey = want.key
        ? (k.getAttribute('key') || '').toUpperCase() === want.key
        : k.getAttribute('keycode') === want.keycode;
      if (!sameKey) continue;
      const mods = norm(k.getAttribute('modifiers')).replace(/\bcontrol\b/, 'ctrl');
      if (mods === norm(want.modifiers).replace(/\bcontrol\b/, 'ctrl')) return k;
    }
    return null;
  }
};
if (typeof module !== 'undefined') module.exports = AIShortcut;
