/* Pont entre Primus (index.html) et l'iPhone. Chargé avant l'appli, seulement dans l'appli iPhone.
   index.html se sert de window.NATIF ; sans lui, il se comporte comme sur le site. */
(() => {
  const plugin = n => window.Capacitor.registerPlugin(n);
  const Rappels = plugin('LocalNotifications'), Vibre = plugin('Haptics'), Lieu = plugin('Geolocation'), Barre = plugin('SystemBars');
  let file = Promise.resolve();

  window.NATIF = {
    // « true » seulement dans l'appli que l'on installe pour de vrai (voir preparer.mjs) : un essai n'écrit jamais dans la vraie base
    live: window.PRIMUS_REEL === true,

    async ask() { return (await Rappels.requestPermissions()).display === 'granted' },

    // Remplace tous les rappels programmés par cette liste. Répond false si l'iPhone n'autorise plus les notifications.
    plan(liste) {
      const suite = async () => {
        const { notifications } = await Rappels.getPending();
        if (notifications.length) await Rappels.cancel({ notifications: notifications.map(n => ({ id: n.id })) });
        if (!liste.length) return true;
        if ((await Rappels.checkPermissions()).display !== 'granted') return false;
        await Rappels.schedule({ notifications: liste.map((n, i) => ({ id: i + 1, title: n.title, body: n.body, threadIdentifier: n.tag, schedule: { at: new Date(n.at) } })) });
        return true;
      };
      return file = file.catch(() => {}).then(suite); // l'une après l'autre : deux mises à jour ne se mélangent pas
    },
  };

  // Clé des sujets verrouillés (sauvegarde.js), dans le trousseau iCloud : un nouvel iPhone du même compte Apple la retrouve.
  // sync : copiée par iCloud ; access 0 : lisible dès que l'iPhone est déverrouillé (une option « cet iPhone seulement » empêcherait la copie).
  const Coffre = plugin('SecureStorage'), entree = i => ({ prefixedKey: 'primus-cle-' + i, sync: true });
  window.COFFRE = {
    async get(i) { return (await Coffre.internalGetItem(entree(i))).data ?? null },
    async set(i, k) { await Coffre.internalSetItem({ ...entree(i), data: k, access: 0 }) },
    async del(i) { await Coffre.internalRemoveItem(entree(i)) },
  };

  // Safari sur iPhone ne sait pas vibrer : les vibrations déjà prévues dans l'appli passent par l'iPhone
  Object.defineProperty(navigator, 'vibrate', { value: v => {
    if (Array.isArray(v) && v.length > 1) Vibre.notification({ type: 'SUCCESS' }).catch(() => {});
    else Vibre.impact({ style: (Array.isArray(v) ? v[0] : v) > 30 ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
    return true;
  } });

  // « Me localiser » (horaires de prière) : la question d'autorisation s'affiche au nom de Primus
  Object.defineProperty(navigator, 'geolocation', { value: {
    getCurrentPosition(ok, ko, options) { Lieu.getCurrentPosition(options).then(ok, e => ko && ko({ code: 1, message: String(e && e.message) })) },
  } });

  // Heure et batterie lisibles en haut de l'écran, en thème clair comme en thème sombre
  const barre = () => Barre.setStyle({ style: document.documentElement.classList.contains('light') ? 'LIGHT' : 'DARK' }).catch(() => {});
  new MutationObserver(barre).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  barre();
})();
