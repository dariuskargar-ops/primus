/* Bandeau de contrôle, seulement dans l'appli d'essai (node preparer.mjs --essai). Lu par ios/App/Essais/ParcoursTests.swift. */
(() => {
  const d = {}, el = document.createElement('p');
  el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;margin:0;font:7px/1.2 monospace;background:#fff;color:#000;pointer-events:none';
  document.body.append(el);
  const montre = () => { const t = 'DIAG ' + Object.entries(d).map(x => x.join('=')).join(' '); if (t !== el.textContent) el.textContent = t };
  const test = (nom, f) => Promise.resolve().then(f).then(v => { d[nom] = v === true ? 'oui' : v || 'non' }, e => { d[nom] = 'erreur:' + (e && e.message || e) }).then(montre);
  test('securise', () => window.isSecureContext);
  test('chiffrement', async () => {
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12)), o = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('é'));
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, o)) === 'é';
  });
  test('partage', () => !!navigator.share);
  test('fichier', () => navigator.canShare({ files: [new File(['x'], 'x.ics', { type: 'text/calendar' })] }));
  test('voix', () => 'speechSynthesis' in window);
  test('ecran', () => 'wakeLock' in navigator);
  test('police', async () => (await document.fonts.load('800 20px Archivo')).length > 0);
  test('livre', async () => (await fetch('livres/ble.json')).ok);
  test('base', () => SB_URL.includes('test.supabase.invalid') ? 'essai' : 'VRAIE');
  test('brief', async () => (await (await fetch(SITE + '?b=' + Date.now(), { cache: 'no-store' })).text()).includes('id="brief"')); // le site répond à l'appli
  setInterval(async () => {
    d.prenom = st.user.f;
    d.edition = BRIEF && BRIEF.date;
    try {
      const { notifications: n } = await Capacitor.registerPlugin('LocalNotifications').getPending();
      const L = natPlan(), prevu = L.length;
      d.nombre = n.length + '/' + prevu;
      d.rappels = n.length && n.length === prevu && n.every(x => L.some(y => y.title === x.title && y.body === x.body)) ? 'ok' : 'non';
    } catch (e) { d.rappels = 'erreur:' + e.message }
    montre();
  }, 2000);
})();
