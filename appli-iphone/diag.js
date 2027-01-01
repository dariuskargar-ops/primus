/* Contrôle automatique, seulement dans l'appli d'essai (node preparer.mjs --essai).
   1re ouverture : fait l'inscription toute seule et demande les rappels (ParcoursTests.swift répond « Autoriser »).
   Ouvertures suivantes : vérifie que tout est resté, puis montre les écrans un par un. Résultats dans le journal, lignes « DIAG ». */
(() => {
  localStorage['primus-compte'] ||= JSON.stringify({ pl: Date.now() + 864e5 }); // « Plus tard » à la création du compte : l'essai n'a pas de serveur
  document.head.insertAdjacentHTML('beforeend', '<style>#bgfx,#bgfx::before,#bgfx::after{animation:none!important}</style>'); // la machine d'essai dessine lentement
  const dis = t => console.log('DIAG ' + t), pause = ms => new Promise(r => setTimeout(r, ms));
  const note = t => { dis(t); localStorage.diag = (localStorage.diag || '') + new Date().toISOString().slice(11, 19) + ' ' + t + ' | ' }; // relu à la réouverture : le journal du 1er lancement n'est pas gardé
  // visible = une personne pourrait le toucher : rien n'est posé devant
  const visible = e => {
    if (!e.offsetParent) return false;
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(), d = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.height > 0 && !!d && e.contains(d);
  };
  const controle = async (nom, f) => { let v; try { v = await f() } catch (e) { v = 'erreur ' + (e && e.message || e) } dis((v === true ? 'OK ' : 'RATE ') + nom + (v === true ? '' : ' : ' + v)) };

  // Reprend où on en était si l'iPhone simulé, très lent, recharge la page en route.
  const ETAPES = ['J’accepte', 'C’est mon choix', 'Arrêter la visite', 'Oui, active', 'Plus tard', 'C’est parti', 'Continuer'];
  const inscription = async () => {
    await pause(3000);
    for (let i = 0; i < 150 && !NT().on; i++) {
      const tous = [...document.querySelectorAll('button')].filter(visible);
      const t = ETAPES.find(t => tous.some(b => b.innerText.includes(t)));
      if ($('#of') && !$('#of').value) $('#of').value = 'Essai';
      if (t) { tous.filter(b => b.innerText.includes(t)).pop().click(); note('touche « ' + t + ' »') }
      if (t === 'Oui, active') return;
      await pause(1500);
    }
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
    await controle('compte et sauvegarde chargés', () => !!window.SAUV);
    await controle('police Archivo', async () => (await document.fonts.load('800 20px Archivo')).length > 0);
    await controle('livre entier sans réseau', async () => (await fetch('livres/ble.json')).ok);
    await controle('le site répond à l’appli', async () => (await (await fetch(SITE + '?b=' + Date.now(), { cache: 'no-store' })).text()).includes('id="brief"'));
    dis('rappel suivant : ' + (L[0] ? new Date(L[0].at).toString().slice(0, 21) + ' ' + L[0].title : 'aucun'));
    document.querySelectorAll('#sheet.open [data-act=close]').forEach(b => b.click());
    await controle('aucune fenêtre devant l’accueil', () => [...document.querySelectorAll('nav button')].some(visible));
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
  dis('avant : ' + (localStorage.diag || 'rien'));
  note('ouverture');
  (st.onb && st.cons && NT().on ? verification : inscription)();
})();
