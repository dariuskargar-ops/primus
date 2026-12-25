# Comptes Primus par e-mail : le pas-à-pas

À faire par Darius, une seule fois, dans cet ordre, sur ordinateur. Remplacer `MON-DOMAINE.fr` par le vrai nom.
Ne jamais envoyer une clé ou un mot de passe dans un message.

## 1. Acheter le nom de domaine (OVHcloud)
Chercher le nom, prendre le `.fr` seul. Pas d'hébergement, pas d'e-mail Pro ou Exchange, pas d'autre extension.
Relevé le 2 octobre 2026 : 5,99 € TTC la première année, puis 9,35 € TTC par an.

## 2. Ouvrir Resend et y ajouter le domaine
1. Créer un compte gratuit sur resend.com.
2. Domains > Add Domain : `MON-DOMAINE.fr`, région **Ireland (eu-west-1)**.
3. Laisser la réception d'e-mails désactivée. Garder la page ouverte : elle affiche des lignes à recopier.

## 3. Recopier ces lignes chez OVHcloud
Espace client > Noms de domaine > `MON-DOMAINE.fr` > Zone DNS > Ajouter une entrée. Une entrée par ligne affichée par Resend :

| Type | Sous-domaine | Valeur |
|---|---|---|
| MX | `send` | celle de Resend, priorité 10, avec un point à la fin |
| TXT | `send` | celle qui commence par `v=spf1` |
| TXT | `resend._domainkey` | celle qui commence par `p=` |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

- Dans « Sous-domaine », écrire seulement `send`, jamais `send.MON-DOMAINE.fr`.
- Ne pas toucher aux lignes déjà là.
- Dans Resend, cliquer sur Verify. Ça peut prendre de quelques minutes à quelques heures. Attendre « Verified ».

## 4. Relier Resend à Supabase
1. Resend > Settings > Integrations > **Connect to Supabase**, se connecter, choisir le projet Primus.
2. Choisir le domaine, cliquer sur **Add API Key** : Resend crée la clé tout seul, rien à copier.
3. Sender name : `Primus`, puis **Configure SMTP Integration**.
4. Supabase > Authentication > Rate Limits : e-mails par heure à `100` (25 à 30 par défaut). Resend gratuit s'arrête à 100 e-mails par jour.

Si ça bloque, à la main dans Supabase > Authentication > Email > SMTP Settings : host `smtp.resend.com`, port `465`, username `resend`, password = une clé créée dans Resend > API Keys (droit « Sending access »), sender `bonjour@MON-DOMAINE.fr`, nom `Primus`.

## 5. Mettre les textes des e-mails
Supabase > Authentication > Email > Templates. L'appli demande un code, pas un lien : remplacer tout le texte des deux modèles.

**Confirm signup**, sujet : `Ton code Primus : {{ .Token }}`
```html
<p>Bienvenue sur Primus !</p><p>Ton code : <strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p><p>Écris-le dans l'appli pour terminer ton compte. Tu n'as rien demandé ? Ignore ce message.</p>
```
**Reset password**, sujet : `Ton code Primus : {{ .Token }}`
```html
<p>Voici ton code pour choisir un nouveau mot de passe :</p><p><strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p><p>Tu n'as rien demandé ? Ignore ce message, ton mot de passe ne change pas.</p>
```

## 6. Ouvrir les comptes
Supabase > Authentication > Sign In / Providers :
- « Allow new users to sign up » : activé.
- Email > « Confirm email » : activé, et il doit le rester. Sans lui, n'importe qui pourrait ouvrir un compte avec l'adresse de quelqu'un d'autre.
- Mot de passe : 8 caractères minimum.

## 7. Coller le SQL
SQL Editor > New query > coller tout `supabase/sauvegarde.sql` > Run. Réponse attendue : « Success ».

Ensuite, Claude met l'appli en ligne après le feu vert de Darius, et Darius crée le premier vrai compte sur son iPhone.
