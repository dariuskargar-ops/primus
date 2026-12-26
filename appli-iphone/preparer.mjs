// Copie Primus dans l'appli iPhone (dossier www). La source reste index.html à la racine : on ne modifie jamais www à la main.
//   node preparer.mjs          appli d'essai, qui n'écrit PAS dans la vraie base
//   node preparer.mjs --essai  la même, avec le bandeau de contrôle lu par le test automatique
//   node preparer.mjs --reel    appli à installer pour de vrai (TestFlight, App Store)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const ici = new URL('.', import.meta.url), site = new URL('../', ici), www = new URL('www/', ici);
const reel = process.argv.includes('--reel');
const essai = process.argv.includes('--essai');
const remplace = (texte, avant, apres) => {
  if (texte.split(avant).length !== 2) throw new Error(`Attendu une seule fois : ${avant}`);
  return texte.replace(avant, () => apres);
};

rmSync(www, { recursive: true, force: true });
mkdirSync(www);
// Fichiers du site dont l'appli a besoin. admin.html et sw.js n'y vont jamais.
for (const f of ['livres', 'icon-180.png', 'gardiens.js', 'three.module.min.js', 'RoomEnvironment.js', 'gardien-onyx.png', 'gardien-nacre.png', 'gardien-prisme.png']) cpSync(new URL(f, site), new URL(f, www), { recursive: true });
if (existsSync(new URL('sauvegarde.js', site))) cpSync(new URL('sauvegarde.js', site), new URL('sauvegarde.js', www)); // sauvegarde en ligne
cpSync(new URL('polices', ici), new URL('polices', www), { recursive: true });
cpSync(new URL('natif.js', ici), new URL('natif.js', www));
cpSync(new URL('node_modules/@capacitor/core/dist/capacitor.js', ici), new URL('capacitor.js', www));

let page = readFileSync(new URL('index.html', site), 'utf8');
page = remplace(page, '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n', '');
page = page.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^>]+>/, '<link href="polices/texte.css" rel="stylesheet">');
page = page.replace(/<link rel="(apple-touch-icon|icon|manifest)"[^>]*>/g, '');
page = remplace(page, '</title>', `</title>\n<script>window.PRIMUS_REEL=${reel}</script><script src="capacitor.js"></script><script src="natif.js"></script>`);
// Règles Apple. 5.1.1 : le compte est proposé, pas imposé. 3.1.1 et 2.5.19 : les codes personnels (créateur, Premium offert) ne sont pas dans l'appli, même cachés.
page = remplace(page, 'const COMPTE_OBLIGE=true;', 'const COMPTE_OBLIGE=false;');
page = page.replace(/^case 'own(Tap|Ok)':.*\n/gm, '').replace(/(OWN_H=')[^']*'/, "$1'").replace(/(VIP_H=\[)[^\]]*\]/, '$1]');
if (/case 'own(Tap|Ok)'|OWN_H='\w|VIP_H=\['/.test(page)) throw new Error('Un code personnel est resté dans la page');
if (essai) page = remplace(page, 'window.__primusOK=true;', readFileSync(new URL('diag.js', ici), 'utf8') + 'window.__primusOK=true;');
if (page.includes('fonts.googleapis.com')) throw new Error('index.html appelle encore Google Fonts');
// Un nouveau fichier .js chargé par la page doit être ajouté à la liste ci-dessus, sinon il manquerait dans l'appli.
for (const [, f] of page.matchAll(/<script[^>]* src="([^"?]+)/g)) if (!existsSync(new URL(f, www))) throw new Error(`Fichier absent de l'appli : ${f}`);
writeFileSync(new URL('index.html', www), page);

const lecture = readFileSync(new URL('lecture.js', site), 'utf8');
writeFileSync(new URL('lecture.js', www), lecture.replace(/https:\/\/fonts\.googleapis\.com\/css2[^']+/, 'polices/livres.css'));
console.log(`Primus copié dans l'appli (${reel ? 'VRAIE base' : 'essai, sans la vraie base'})`);
