// Primus : estimation des calories d'un repas à partir d'une photo.
// Fonction Supabase (Edge Function) nommée « repas ».
// Secret à ajouter dans Supabase (Edge Functions > Secrets) : ANTHROPIC_API_KEY.
// La photo n'est jamais enregistrée : elle sert à l'analyse puis elle est oubliée.
import Anthropic from "npm:@anthropic-ai/sdk";
import { z } from "npm:zod";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk/helpers/zod";
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGINS = ["https://dariuskargar-ops.github.io"];
const MAX_B64 = 2_000_000; // ~1,5 Mo d'image

const Item = z.object({
  nom: z.string(),
  grammes: z.number(),
  kcal: z.number(),
  proteines: z.number(),
  glucides: z.number(),
  lipides: z.number(),
});
const Resultat = z.object({
  est_un_repas: z.boolean(),
  plat: z.string(),
  aliments: z.array(Item),
  confiance: z.enum(["faible", "moyenne", "bonne"]),
  remarque: z.string(),
});

const CONSIGNE = `Tu es nutritionniste. On te donne la photo d'un repas.
Identifie chaque aliment visible et estime sa quantité en grammes (en t'aidant de la taille de l'assiette, des couverts, des mains),
puis ses calories et ses macronutriments (protéines, glucides, lipides en grammes) avec les valeurs nutritionnelles moyennes de la table CIQUAL.
Pense à l'huile, au beurre et aux sauces probables, sans les exagérer.
« plat » : un nom court en français (ex. « Pâtes bolognaise »).
« confiance » : faible si la photo est floue, si les quantités sont difficiles à voir ou si des ingrédients sont cachés.
« remarque » : une phrase courte et utile en français (ex. ce qui rend l'estimation incertaine). Pas de conseil médical.
Si la photo ne montre pas de nourriture, mets est_un_repas à false, une liste vide et explique-le dans remarque.`;

// Clé serveur fournie automatiquement par Supabase (ancien ou nouveau format).
function cleServeur(): string {
  const v = Deno.env.get("PRIMUS_SECRET") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
  if (v) return v;
  try { const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return String(Object.values(all)[0] || ""); } catch { return ""; }
}

function cors(origin: string | null) {
  const o = origin && ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": o,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = { ...cors(origin), "Content-Type": "application/json" };
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return out(405, { erreur: "Méthode refusée" });
  if (!origin || !ORIGINS.includes(origin)) return out(403, { erreur: "Origine refusée" });

  let body: { dev?: string; image?: string; type?: string };
  try { body = await req.json(); } catch { return out(400, { erreur: "Requête illisible" }); }
  const dev = String(body.dev || "").slice(0, 40);
  const image = String(body.image || "");
  const type = body.type === "image/png" ? "image/png" : "image/jpeg";
  if (!/^[a-z0-9]{6,40}$/i.test(dev)) return out(400, { erreur: "Appareil inconnu" });
  if (!image || image.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(image)) return out(400, { erreur: "Photo trop lourde ou illisible" });

  // Limites : 2 photos par jour et par téléphone, plafond total par jour pour toute l'appli.
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, cleServeur());
  const { data: ok, error } = await sb.rpc("primus_scan_take", { dev });
  if (error) { console.error("RPC primus_scan_take :", error.message, error.code, error.hint); }
  if (error) return out(500, { erreur: "Service indisponible, réessaie plus tard", detail: error.message });
  if (ok === "dev") return out(429, { erreur: "Tu as déjà utilisé tes 2 photos aujourd'hui. Reviens demain !" });
  if (ok === "all") return out(429, { erreur: "Trop de photos aujourd'hui sur Primus. Réessaie demain." });

  const restituer = () => sb.rpc("primus_scan_give", { dev });
  try {
    const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
    const r = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium", format: zodOutputFormat(Resultat) },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: type, data: image } },
          { type: "text", text: CONSIGNE },
        ],
      }],
    });
    if (r.stop_reason === "refusal" || !r.parsed_output) {
      await restituer();
      return out(422, { erreur: "Je n'ai pas réussi à analyser cette photo. Essaie avec une autre." });
    }
    const p = r.parsed_output;
    if (!p.est_un_repas) await restituer(); // une photo sans nourriture ne compte pas
    return out(200, p);
  } catch (e) {
    console.error("Analyse :", String(e));
    await restituer();
    return out(502, { erreur: "L'analyse n'a pas marché. Réessaie dans un moment." });
  }
});
