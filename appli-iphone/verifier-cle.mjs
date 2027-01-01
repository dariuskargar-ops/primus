// Vérifie en quelques secondes les 4 secrets Apple avant de construire l'appli, avec un message clair si l'un d'eux est faux.
// N'affiche jamais les secrets. Lit seulement : ne crée et ne change rien chez Apple.
import { sign } from 'node:crypto';
const { CLE = '', CLE_ID = '', EMETTEUR = '', EQUIPE = '' } = process.env;
const stop = m => { console.log(`::error::${m}`); process.exit(1); };
const cle = CLE.trim(), id = CLE_ID.trim(), em = EMETTEUR.trim(), eq = EQUIPE.trim();
if (CLE_ID !== id || EMETTEUR !== em || EQUIPE !== eq) stop('Il y a un espace ou une ligne vide en trop dans un des secrets APPLE_CLE_ID, APPLE_EMETTEUR_ID ou APPLE_EQUIPE_ID.');
if (!/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----$/.test(cle)) stop('APPLE_CLE_P8 : il faut coller tout le fichier .p8, avec les lignes BEGIN et END.');
if (!/^[A-Z0-9]{10,}$/.test(id)) stop('APPLE_CLE_ID : c’est le code court affiché à côté de la clé.');
if (!/^[0-9a-f-]{36}$/i.test(em)) stop('APPLE_EMETTEUR_ID : c’est le long code avec des tirets, au-dessus de la liste des clés.');
if (!/^[A-Z0-9]{10}$/.test(eq)) stop('APPLE_EQUIPE_ID : c’est le code de 10 caractères de la page Adhésion.');
const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(Date.now() / 1000);
const tete = `${b({ alg: 'ES256', kid: id, typ: 'JWT' })}.${b({ iss: em, iat: t, exp: t + 300, aud: 'appstoreconnect-v1' })}`;
let sig;
try { sig = sign('sha256', Buffer.from(tete), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url'); } catch { stop('APPLE_CLE_P8 : la clé est abîmée. Recolle tout le fichier .p8.'); }
const r = await fetch('https://api.appstoreconnect.apple.com/v1/apps?filter[bundleId]=com.dariuskargar.primus', { headers: { Authorization: `Bearer ${tete}.${sig}` } });
if (r.status === 401) stop('Apple refuse la clé : la clé, son code ou l’Issuer ID ne vont pas ensemble.');
if (r.status === 403) stop('Apple refuse l’accès : clé sans l’accès Admin, ou contrat à accepter sur developer.apple.com/account.');
if (!r.ok) stop(`Apple ne répond pas normalement (${r.status}). Relance dans quelques minutes.`);
if (!(await r.json()).data?.some(a => a.attributes?.bundleId === 'com.dariuskargar.primus')) stop('La clé marche, mais la fiche de l’appli com.dariuskargar.primus n’existe pas encore dans App Store Connect.');
console.log('Clé acceptée par Apple, fiche de l’appli trouvée.');
