# Primus pour iPhone

L'appli iPhone affiche le même Primus que le site. La source reste `index.html` à la racine : `preparer.mjs` la copie dans l'appli, avec les livres et les polices.
Techniquement : Capacitor 8, Xcode 26, iOS 15 minimum, iPhone seulement, en portrait. Identifiant Apple : `com.dariuskargar.primus` (plus modifiable après le premier envoi).

## Ce qui change dans l'appli
- `natif.js` relie Primus à l'iPhone : rappels, vibrations, localisation, couleur de l'heure en haut. Dans `index.html`, `isNat` dit si on est dans l'appli.
- Les rappels sont programmés sur le téléphone (`natPlan`), sans serveur. Les notifs des amis demandent les notifications Apple : pas encore faites.
- Le brief vient de `brief.json` sur le site.
- Un nouveau fichier `.js` chargé par `index.html` doit être ajouté à la liste de `preparer.mjs`.

## Construire
Node 24 et Xcode 26. (Capacitor 9 demande Xcode 27, dont les machines GitHub manquent en décembre 2026.)

    npm ci
    node preparer.mjs            # essai : n'écrit pas dans la vraie base (--reel pour la vraie appli)
    npx cap sync ios
    open ios/App/App.xcodeproj

À chaque changement, GitHub joue l'appli sur un iPhone simulé (`iphone-essai.yml`) et garde les captures d'écran.

## Envoyer sur TestFlight
Workflow `iphone-testflight.yml`, à lancer à la main. Secrets GitHub à créer avant :
`APPLE_CLE_P8`, `APPLE_CLE_ID`, `APPLE_EMETTEUR_ID` (App Store Connect > Utilisateurs et accès > Intégrations, clé avec l'accès Admin) et `APPLE_EQUIPE_ID` (page Adhésion du compte développeur).
Le premier pas de l’envoi (`verifier-cle.mjs`) contrôle ces secrets en quelques secondes et dit en français lequel est faux.

Polices Archivo, Inter et Literata : licence SIL Open Font 1.1.
