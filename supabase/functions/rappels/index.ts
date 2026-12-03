// Primus : envoie les rappels du matin et du soir.
// Fonction Supabase (Edge Function) nommée « rappels », lancée toutes les 5 minutes par pg_cron (voir supabase/rappels-cron.sql).
// Secrets Supabase utilisés : PRIMUS_SECRET (clé sb_secret, déjà en place), VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY.
// Elle ne fait qu'envoyer les rappels qui sont dus : l'appeler plus souvent n'envoie rien de plus.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const VAPID_PUBLIC_DEFAUT = "BEM3HjVHa1tCHrXZdvr_lQIsZHq3GAm6PKxoyH1oIeV4ErcCl6L6aRu_j4Z6ZG3KS_9bzNYxdCGgOrRlJF5jsqQ";
const clean = (v: string | undefined) => String(v || "").replace(/\s+/g, "").replace(/^["']+|["']+$/g, "");

type Row = { endpoint: string; p256dh: string; auth: string; name?: string; tz?: string; am?: string; pm?: string;
  day?: string; score?: number; streak?: number; last_am?: string; last_pm?: string };

function local(tz: string, now: Date): { day: string; min: number } {
  let p: Intl.DateTimeFormatPart[];
  try {
    p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  } catch { return local("Europe/Paris", now); }
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, min: +g("hour") * 60 + +g("minute") };
}
const toMin = (t?: string) => (/^\d{2}:\d{2}$/.test(t || "") ? +t!.slice(0, 2) * 60 + +t!.slice(3) : null);
const prevDay = (d: string) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
const s_ = (n: number) => (n > 1 ? "s" : "");

// Même règle qu'avant : le matin dans les 3 h après l'heure choisie, le soir seulement si la journée n'est pas validée.
export function decide(r: Row, now = new Date()) {
  const { day: today, min } = local(r.tz || "Europe/Paris", now);
  const name = (r.name || "").trim();
  const last = r.day ? String(r.day).slice(0, 10) : null;
  const streak = last === today || last === prevDay(today) ? r.streak || 0 : 0;
  const am = toMin(r.am), pm = toMin(r.pm);
  if (am !== null && min >= am && min < am + 180 && String(r.last_am || "").slice(0, 10) !== today) {
    return { slot: "am", today, msg: {
      title: name ? `Bonjour ${name} ☀️` : "Bonjour ☀️",
      body: streak > 0 ? `Série de ${streak} jour${s_(streak)} : garde-la en vie aujourd’hui 🔥` : "Nouvelle journée : vise 60 pour la valider 💪",
      tag: "primus-am" } };
  }
  const validated = last === today && (r.score || 0) >= 60;
  if (pm !== null && min >= pm && String(r.last_pm || "").slice(0, 10) !== today && !validated) {
    const fire = streak > 0 ? ` Ta série de ${streak} jour${s_(streak)} est en jeu 🔥` : "";
    const msg = last === today
      ? { title: name ? `${name}, ta journée n’est pas encore validée` : "Ta journée n’est pas encore validée", body: `Tu es à ${r.score || 0}/100 : encore ${60 - (r.score || 0)} points avant minuit.${fire}` }
      : { title: name ? `${name}, ta journée t’attend` : "Ta journée t’attend", body: `Ouvre Primus pour la valider avant minuit 💪${fire}` };
    return { slot: "pm", today, msg: { ...msg, tag: "primus-pm" } };
  }
  return null;
}

Deno.serve(async () => {
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const priv = clean(Deno.env.get("VAPID_PRIVATE_KEY")).replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(priv)) {
    console.error(`VAPID_PRIVATE_KEY absente ou mal copiée (${priv.length} caractères, il en faut 43).`);
    return out(500, { erreur: "Clé des rappels manquante" });
  }
  const pub = clean(Deno.env.get("VAPID_PUBLIC_KEY")) || VAPID_PUBLIC_DEFAUT;
  webpush.setVapidDetails("https://dariuskargar-ops.github.io/primus/", pub, priv);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("PRIMUS_SECRET") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows, error } = await sb.from("push_subs").select("*");
  if (error) { console.error("Lecture push_subs :", error.message); return out(500, { erreur: error.message }); }
  let sent = 0, gone = 0;
  for (const r of (rows || []) as Row[]) {
    const d = decide(r);
    if (!d) continue;
    try {
      await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(d.msg), { TTL: 3 * 3600, urgency: "normal" });
      await sb.from("push_subs").update({ ["last_" + d.slot]: d.today }).eq("endpoint", r.endpoint);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await sb.from("push_subs").delete().eq("endpoint", r.endpoint); gone++; }
      else console.error("Envoi raté :", code || String(e));
    }
  }
  const res = { abonnes: rows?.length || 0, envoyes: sent, expires: gone };
  console.log(JSON.stringify(res));
  return out(200, res);
});
