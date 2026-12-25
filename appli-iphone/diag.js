/* Contrôle automatique, seulement dans l'appli d'essai (node preparer.mjs --essai).
   1re ouverture : fait l'inscription toute seule et demande les rappels (ParcoursTests.swift répond « Autoriser »).
   Ouvertures suivantes : vérifie que tout est resté, puis montre les écrans un par un. Résultats dans le journal, lignes « DIAG ». */
(() => {
  document.head.insertAdjacentHTML('beforeend', '<style>#bgfx,#bgfx::before,#bgfx::after{animation:none!important}</style>'); // la machine d'essai dessine lentement
  const dis = t => console.log('DIAG ' + t), pause = ms => new Promise(r => setTimeout(r, ms));
  const visible = e => e.offsetParent && e.getBoundingClientRect().height > 0;
  const touche = async texte => {
    for (let i = 0; i < 40; i++) {
      const b = [...document.querySelectorAll('button')].filter(e => visible(e) && e.innerText.includes(texte)).pop();
      if (b) { b.click(); dis('touche « ' + texte + ' »'); return pause(1200) }
      await pause(500);
    }
    dis('RATE bouton introuvable : ' + texte);
  };
  const controle = async (nom, f) => { let v; try { v = await f() } catch (e) { v = 'erreur ' + (e && e.message || e) } dis((v === true ? 'OK ' : 'RATE ') + nom + (v === true ? '' : ' : ' + v)) };

  const inscription = async () => {
    await pause(3000);
    $('#of').value = 'Essai';
    for (const t of ['Continuer', 'Continuer', 'C’est parti', 'J’accepte', 'C’est mon choix', 'Plus tard', 'Oui, active']) await touche(t);
  };

  const verification = async () => {
    await pause(4000);
    const n = await Capacitor.registerPlugin('LocalNotifications').getPending().then(x => x.notifications, () => []);
    const L = natPlan();
    await controle('données gardées après fermeture', () => st.user.f === 'Essai' && st.pillars.length === 3);
    await controle('rappels programmés', () => n.length > 0 && n.length === L.length && L.every(y => n.some(x => x.title === y.title && x.body === y.body)) || n.length + ' au lieu de ' + L.length + ', activés : ' + NT().on);
    await controle('base d’essai', () => SB_URL.includes('test.supabase.invalid') || SB_URL);
    await controle('chiffrement', async () => {
      const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
      const o = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode('é'));
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, k, o)) === 'é';
    });
    await controle('partage d’un fichier', () => navigator.canShare({ files: [new File(['x'], 'x.ics', { type: 'text/calendar' })] }));
    await controle('lecture à voix haute', () => 'speechSynthesis' in window);
    await controle('trousseau', async () => {
      const i = 'e'.repeat(32), k = btoa('k'.repeat(32));
      await COFFRE.set(i, k);
      const lu = await COFFRE.get(i);
      await COFFRE.del(i);
      return lu === k && await COFFRE.get(i) === null;
    });
    await controle('police Archivo', async () => (await document.fonts.load('800 20px Archivo')).length > 0);
    await controle('livre entier sans réseau', async () => (await fetch('livres/ble.json')).ok);
    await controle('le site répond à l’appli', async () => (await (await fetch(SITE + '?b=' + Date.now(), { cache: 'no-store' })).text()).includes('id="brief"'));
    dis('rappel suivant : ' + (L[0] ? new Date(L[0].at).toString().slice(0, 21) + ' ' + L[0].title : 'aucun'));
    document.querySelectorAll('#sheet.open [data-act=close]').forEach(b => b.click());
    for (const t of ['today', 'sport', 'argent', 'actu', 'lecture', 'amis', 'reglages']) {
      if (t === 'reglages') { const b = [...document.querySelectorAll('button')].find(e => e.getAttribute('aria-label') === 'Réglages'); b && b.click() }
      else if (t === 'lecture') { st.pillars[2] = 'lecture'; tab = t; render() }
      else { tab = t; render() }
      closeSheet(); scrollTo(0, 0);
      await pause(1500);
      dis('ECRAN ' + t);
      await pause(15000);
    }
    dis('FIN');
  };
  (st.onb ? verification : inscription)();
})();
