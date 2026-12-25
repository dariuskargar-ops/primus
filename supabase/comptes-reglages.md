# Comptes Primus : réglages à faire dans Supabase

À faire par Darius, une seule fois, dans cet ordre. Les clés se collent directement dans Supabase, jamais dans un message.

1. **Nom de domaine** : l'acheter, puis l'ajouter dans Resend (Domains > Add domain) et recopier chez le vendeur du domaine les lignes que Resend affiche.
2. **Clé Resend** : API Keys > Create, droit « Sending access ».
3. **Supabase > Authentication > Emails > SMTP Settings** : activer « Custom SMTP ».
   - Sender email : `bonjour@LE-DOMAINE` · Sender name : `Primus`
   - Host : `smtp.resend.com` · Port : `465` · Username : `resend` · Password : la clé Resend
4. **Authentication > Emails > Templates** : remplacer deux modèles. L'appli demande un code, pas un lien.
   - *Confirm signup*, sujet `Ton code Primus : {{ .Token }}`
     ```html
     <p>Bienvenue sur Primus !</p><p>Ton code : <strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p><p>Écris-le dans l'appli pour terminer ton compte. Tu n'as rien demandé ? Ignore ce message.</p>
     ```
   - *Reset password*, sujet `Ton code Primus : {{ .Token }}`
     ```html
     <p>Voici ton code pour choisir un nouveau mot de passe :</p><p><strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p><p>Tu n'as rien demandé ? Ignore ce message, ton mot de passe ne change pas.</p>
     ```
5. **Authentication > Sign In / Providers** : « Allow new users to sign up » et « Confirm email » activés, mot de passe de 8 caractères minimum.
   « Confirm email » doit rester activé : sans lui, n'importe qui pourrait ouvrir un compte avec l'adresse de quelqu'un d'autre.
6. **SQL Editor** : coller `supabase/sauvegarde.sql`, puis Run.
