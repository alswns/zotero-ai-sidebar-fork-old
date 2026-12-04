/* Preference pane logic. Runs in the Zotero preferences window after i18n.js, sites.js and shortcut.js. */
(function () {
  const $ = id => document.getElementById('aisidebar-pref-' + id);
  const SHORTCUT_PREF = 'extensions.aisidebar.toggleShortcut';
  let recording = false;

  function currentShortcut() {
    const stored = Zotero.Prefs.get(SHORTCUT_PREF, true);
    if (stored === undefined || stored === null) return AIShortcut.defaultFor();
    return AIShortcut.normalize(stored) || '';
  }

  function message(key, params) { $('message').textContent = key ? AILocale.t(key, params) : ''; }

  function render() {
    AILocale.refresh();
    const t = key => AILocale.t(key);
    document.getElementById('aisidebar-pref-title').textContent = t('prefTitle');
    $('language-label').textContent = t('prefLanguage');
    $('language-help').textContent = t('prefLanguageHelp');
    $('site-label').textContent = t('prefSite');
    $('custom-label').textContent = t('prefCustomURL');
    $('site-help').textContent = t('prefSiteHelp');
    $('method-label').textContent = t('prefMethod');
    $('method-help').textContent = t('prefMethodHelp');
    $('shortcut-label').textContent = t('prefShortcut');
    $('shortcut-help').textContent = t('prefShortcutHelp');
    $('record').setAttribute('label', recording ? t('prefRecording') : t('prefRecord'));
    $('clear').setAttribute('label', t('prefClear'));
    $('reset').setAttribute('label', t('prefReset'));
    $('shortcut').value = AIShortcut.format(currentShortcut(), Zotero.isMac) || t('prefNone');

    const language = $('language');
    language.replaceChildren();
    const add = (select, value, label) => {
      const option = document.createElementNS('http://www.w3.org/1999/xhtml', 'option');
      option.value = value; option.textContent = label; select.appendChild(option);
    };
    add(language, 'auto', t('prefAuto'));
    for (const [code, name] of Object.entries(AILocale.LANGUAGES)) add(language, code, name);
    language.value = Zotero.Prefs.get(AILocale.PREF, true) || 'auto';

    const method = $('method');
    method.replaceChildren();
    add(method, 'auto', t('prefMethodAuto'));
    add(method, 'editor', t('prefMethodEditor'));
    add(method, 'url', t('prefMethodURL'));
    method.value = AISites.method(Zotero.Prefs.get(AISites.METHOD_PREF, true));

    const site = $('site');
    site.replaceChildren();
    for (const [id, info] of Object.entries(AISites.sites)) add(site, id, id === 'custom' ? t('prefSiteCustom') : info.name);
    site.value = AISites.sites[Zotero.Prefs.get(AISites.PREF, true)] ? Zotero.Prefs.get(AISites.PREF, true) : AISites.DEFAULT;
    $('custom').value = Zotero.Prefs.get(AISites.CUSTOM_PREF, true) || '';
    $('custom-row').hidden = site.value !== 'custom';
  }

  function saveShortcut(value) {
    Zotero.Prefs.set(SHORTCUT_PREF, value, true);
    render();
    message(value ? 'prefSaved' : 'prefCleared', { shortcut: AIShortcut.format(value, Zotero.isMac) });
  }

  function finishRecording() { recording = false; render(); }

  function onKeyDown(event) {
    if (!recording) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') { finishRecording(); message(''); return; }
    const shortcut = AIShortcut.fromEvent(event, Zotero.isMac);
    if (!shortcut) {
      // Modifier-only presses keep recording; a complete but unsupported combination is rejected.
      if (!['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) { finishRecording(); message('prefInvalid'); }
      return;
    }
    finishRecording();
    if (!AIShortcut.parse(shortcut)) { message('prefInvalid'); return; }
    let conflict = AIShortcut.isReserved(shortcut) ? { id: 'system' } : null;
    if (!conflict) {
      try {
        const keys = Zotero.getMainWindow().document.querySelectorAll('key');
        conflict = AIShortcut.findConflict(shortcut, keys, 'aisidebar-toggle-key');
      } catch (_) {}
    }
    if (conflict) { message('prefConflict', { name: conflict.id || conflict.getAttribute?.('command') || '?' }); return; }
    saveShortcut(shortcut);
  }

  function init() {
    if (!$('record')) { setTimeout(init, 50); return; }
    if ($('record').dataset.ready) return;
    $('record').dataset.ready = '1';
    render();
    window.addEventListener('keydown', onKeyDown, true);
    $('record').addEventListener('command', () => { recording = !recording; message(''); render(); });
    $('shortcut').addEventListener('click', () => { if (!recording) { recording = true; message(''); render(); } });
    $('clear').addEventListener('command', () => saveShortcut(''));
    $('reset').addEventListener('command', () => saveShortcut(AIShortcut.defaultFor()));
    $('language').addEventListener('change', () => {
      Zotero.Prefs.set(AILocale.PREF, $('language').value, true);
      message(''); render();
    });
    $('site').addEventListener('change', () => {
      Zotero.Prefs.set(AISites.PREF, $('site').value, true);
      message(''); render();
    });
    $('method').addEventListener('change', () => { Zotero.Prefs.set(AISites.METHOD_PREF, $('method').value, true); message(''); });
    $('custom').addEventListener('change', () => {
      const text = $('custom').value.trim();
      if (text && !AISites.parseURL(text)) { message('prefCustomInvalid'); return; }
      Zotero.Prefs.set(AISites.CUSTOM_PREF, text, true);
      message('');
    });
  }
  init();
})();
