// Télécharge les polices de Google une fois, pour les ranger dans l'appli : elles marchent sans réseau et rien ne part chez Google.
// À relancer seulement si une police change dans index.html ou lecture.js : node polices.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';
const prends = async u => { const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (!r.ok) throw new Error(u + ' ' + r.status); return r };
for (const [nom, fichier] of [['texte', '../index.html'], ['livres', '../lecture.js']]) {
  const [url] = readFileSync(new URL(fichier, import.meta.url), 'utf8').match(/https:\/\/fonts\.googleapis\.com\/css2[^"']+/);
  const css = await (await prends(url)).text();
  let sortie = '';
  const vus = new Map();
  for (const [, alphabet, bloc] of css.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face \{[^}]+\})/g)) {
    if (!/^latin/.test(alphabet)) continue;
    const src = bloc.match(/url\((https:[^)]+)\)/)[1];
    if (!vus.has(src)) {
      vus.set(src, `${nom}-${vus.size + 1}.woff2`);
      writeFileSync(new URL('polices/' + vus.get(src), import.meta.url), Buffer.from(await (await prends(src)).arrayBuffer()));
    }
    sortie += bloc.replace(src, vus.get(src)) + '\n';
  }
  writeFileSync(new URL(`polices/${nom}.css`, import.meta.url), sortie);
}
