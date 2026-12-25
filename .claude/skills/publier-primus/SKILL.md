---
name: publier-primus
description: Checklist pour mettre en ligne une modification de Primus sans perdre les données des testeurs. À suivre à chaque changement de l'appli (index.html, admin.html, sw.js, SQL Supabase).
---

# Publier Primus

Primus est en ligne sur https://dariuskargar-ops.github.io/primus/ (GitHub Pages, branche `main`).
L'adresse ne change jamais. Parle à Darius en français simple, phrases courtes, sans jargon.

## 1. Avant de coder
- Repars du dernier `main` (`git fetch origin main`) : une tâche écrit chaque jour le bloc du brief Actu dans `index.html`.
- Ne touche jamais au bloc entre `<!--BRIEF-START-->` et `<!--BRIEF-END-->`.
- `brief.json` contient la même édition que ce bloc : ne le modifie pas non plus.
- L'appli iPhone (`appli-iphone/`) copie `index.html`. Un nouveau fichier `.js` se déclare dans `appli-iphone/preparer.mjs`. `isNat` = on est dans l'appli.
- Travaille sur une branche, jamais directement sur `main`.

## 2. Données des testeurs : règle absolue
- Ne jamais effacer ni réinitialiser les données (prénom, piliers, progression, avatar, séries). Pas de réinscription forcée.
- La clé de stockage `primus-test-v2` (et sa copie `primus-test-v2-bak`) ne change JAMAIS.
- Un nouveau réglage = un champ ajouté avec une valeur par défaut, ou une migration `st.migN` (N suivant) qui ne fait qu'ajouter ou convertir, une seule fois.
- Jamais envoyés à Supabase : montants Argent, Spiritualité (« pilier privé »), cycle.
- Si les points changent : mettre à jour les textes d'aide (PH) pour qu'ils collent à `pScore()`.

## 3. Cache hors ligne
- Monte la version du cache dans `sw.js` (`const C='primus-vN'` → N+1) à chaque mise en ligne, sinon les téléphones gardent l'ancienne page.

## 4. Tester (Playwright, Chromium déjà installé)
- **Les tests n'écrivent JAMAIS dans la vraie base** (sinon de faux testeurs apparaissent dans l'admin de Darius). `index.html` ne parle à la vraie Supabase que sur `dariuskargar-ops.github.io` ET hors navigateur automatisé (`SB_LIVE`). Partout ailleurs (localhost, `file://`, Playwright) `SB_URL` vaut `https://test.supabase.invalid`. Ne jamais retirer ni contourner ce garde-fou (pas de `navigator.webdriver` maquillé, pas de copie servie sous le vrai nom de domaine).
- Pour tester l'onglet Amis, la photo du plat ou les rappels : simuler les réponses avec `page.route('https://test.supabase.invalid/**', …)`. Jamais d'appel `curl` d'écriture (`primus_ping`, `soc_*`, `primus_sub`, `repas`) vers la vraie base. Lire seulement (ex. `primus_bilan`) est permis.
- Charger une sauvegarde de l'ANCIENNE version dans la nouvelle : tout doit être conservé.
- Faire l'inscription complète en partant de zéro (plusieurs combinaisons de piliers).
- Ouvrir chaque onglet touché, zéro erreur dans la console.
- Capture d'écran format iPhone de ce qui a changé, pour Darius.

## 5. Mettre en ligne
- Pull request vers `main` (lignes d'attribution en tête), Darius en assigné et en relecteur.
- Fusionner seulement avec le feu vert de Darius, sauf s'il l'a déjà donné pour ce changement.
- Si du SQL ou une fonction Supabase change : Darius les colle/déploie lui-même (Claude ne peut pas). Ne fusionne qu'après.
- Vérifier le déploiement : `gh api repos/dariuskargar-ops/primus/pages/builds/latest` doit afficher `built`.

## 6. Après la mise en ligne
- Mettre à jour le guide du testeur (Claude Doc « Primus · Le guide du testeur »), au MÊME lien, jamais un nouveau document.
- Noter dans la mémoire du projet : date, numéro de PR, ce qui a changé.
- Dire à Darius en 2-3 phrases ce qui change pour les testeurs, avec la capture.
