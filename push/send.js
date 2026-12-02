// Primus : envoie les rappels du matin et du soir.
// Lancé par GitHub tous les quarts d'heure (.github/workflows/rappels.yml).
// Secrets GitHub nécessaires : SUPABASE_SERVICE_KEY, VAPID_PRIVATE_KEY.
const webpush = require('web-push');
const URL_ = (process.env.SUPABASE_URL || 'https://bbspgzjaijtcburwbjeo.supabase.co') + '/rest/v1/push_subs';
// Les secrets collés à la main peuvent contenir des espaces, des retours à la ligne ou des guillemets : on les enlève.
const clean = v => String(v || '').replace(/\s+/g, '').replace(/^["']+|["']+$/g, '');
const KEY = clean(process.env.SUPABASE_SERVICE_KEY);
const VAPID_PUBLIC = clean(process.env.VAPID_PUBLIC_KEY);
const VAPID_PRIVATE = clean(process.env.VAPID_PRIVATE_KEY).replace(/=+$/, '');
const H = { apikey: KEY || '', 'Content-Type': 'application/json' };
if ((KEY || '').startsWith('eyJ')) H.Authorization = 'Bearer ' + KEY;

const NOW = process.env.FAKE_NOW ? new Date(process.env.FAKE_NOW) : new Date();
function local(tz) {
  let p;
  try { p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(NOW); }
  catch (e) { return local('Europe/Paris'); }
  const g = t => p.find(x => x.type === t).value;
  return { day: `${g('year')}-${g('month')}-${g('day')}`, min: +g('hour') * 60 + +g('minute') };
}
const toMin = t => (/^\d{2}:\d{2}$/.test(t || '') ? +t.slice(0, 2) * 60 + +t.slice(3) : null);
const prevDay = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
const s_ = n => (n > 1 ? 's' : '');

// Décide quel rappel envoyer (ou aucun). Exporté pour les tests.
function decide(r) {
  const { day: today, min } = local(r.tz || 'Europe/Paris');
  const name = (r.name || '').trim();
  const last = r.day ? String(r.day).slice(0, 10) : null;
  // série encore vivante ? (jour de la dernière note = aujourd'hui ou hier)
  const streak = last === today || last === prevDay(today) ? r.streak || 0 : 0;
  const am = toMin(r.am), pm = toMin(r.pm);
  if (am !== null && min >= am && min < am + 180 && String(r.last_am || '').slice(0, 10) !== today) {
    return { slot: 'am', today, msg: {
      title: name ? `Bonjour ${name} ☀️` : 'Bonjour ☀️',
      body: streak > 0 ? `Série de ${streak} jour${s_(streak)} : garde-la en vie aujourd’hui 🔥` : 'Nouvelle journée : vise 60 pour la valider 💪',
      tag: 'primus-am' } };
  }
  const validated = last === today && (r.score || 0) >= 60;
  if (pm !== null && min >= pm && String(r.last_pm || '').slice(0, 10) !== today && !validated) {
    const fire = streak > 0 ? ` Ta série de ${streak} jour${s_(streak)} est en jeu 🔥` : '';
    const msg = last === today
      ? { title: name ? `${name}, ta journée n’est pas encore validée` : 'Ta journée n’est pas encore validée', body: `Tu es à ${r.score || 0}/100 : encore ${60 - (r.score || 0)} points avant minuit.${fire}` }
      : { title: name ? `${name}, ta journée t’attend` : 'Ta journée t’attend', body: `Ouvre Primus pour la valider avant minuit 💪${fire}` };
    return { slot: 'pm', today, msg: { ...msg, tag: 'primus-pm' } };
  }
  return null;
}
module.exports = { decide };

async function main() {
  if (!KEY || !VAPID_PRIVATE) { console.log('Secrets manquants : rien à faire.'); return; }
  if (!/^[A-Za-z0-9_-]{43}$/.test(VAPID_PRIVATE)) {
    console.error(`Le secret VAPID_PRIVATE_KEY n'a pas le bon format (${VAPID_PRIVATE.length} caractères, il en faut 43, lettres, chiffres, - et _ seulement). Recopie la clé privée depuis la page des clés.`);
    process.exit(1);
  }
  if (!/^(sb_secret_|eyJ)/.test(KEY)) console.error("Attention : SUPABASE_SERVICE_KEY ne ressemble pas à une clé secrète Supabase (sb_secret_… ou eyJ…).");
  webpush.setVapidDetails('https://dariuskargar-ops.github.io/primus/', VAPID_PUBLIC, VAPID_PRIVATE);
  const res = await fetch(URL_ + '?select=*', { headers: H });
  if (!res.ok) { console.error('Lecture Supabase impossible :', res.status, await res.text()); process.exit(1); }
  const rows = await res.json();
  let sent = 0, gone = 0;
  for (const r of rows) {
    const d = decide(r);
    if (!d) continue;
    const q = '?endpoint=eq.' + encodeURIComponent(r.endpoint);
    try {
      await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(d.msg), { TTL: 3 * 3600, urgency: 'normal' });
      await fetch(URL_ + q, { method: 'PATCH', headers: H, body: JSON.stringify({ ['last_' + d.slot]: d.today }) });
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await fetch(URL_ + q, { method: 'DELETE', headers: H }); gone++; }
      else console.error('Envoi raté :', e.statusCode || e.message);
    }
  }
  console.log(`${rows.length} abonné(s), ${sent} rappel(s) envoyé(s), ${gone} abonnement(s) expiré(s) retiré(s).`);
}
if (require.main === module) main();
